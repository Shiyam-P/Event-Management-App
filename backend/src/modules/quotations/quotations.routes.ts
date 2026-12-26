import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma, Tx } from '../../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { round2 } from '../../lib/mask';
import { randomReference } from '../../lib/security';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, currentVendorId, requireRole } from '../../middleware/auth';
import { loadRequestForUser } from '../../services/access';
import { notify } from '../../services/notify';
import { priceBreakdown } from '../../services/settings';
import { recomputeEventStatus } from '../../services/eventStatus';
import { isVendorUnavailable } from '../vendor/vendor.service';
import { customerQuotationFilter, decorateQuotation, quotationPublicSelect, staffQuotationFilter } from '../events/events.service';

const router = Router();
router.use(authenticate);

const OPEN_REQUEST = ['REQUESTED', 'ASSIGNED', 'QUOTED'] as const;
const LIVE_QUOTE = ['SUBMITTED', 'SHARED'] as const;

// ═════════════════════ Vendor: invitations ═════════════════════
const requestBriefSelect = {
  id: true,
  status: true,
  requirements: true,
  budgetAllocation: true,
  guestCount: true,
  attachments: true,
  category: { select: { id: true, name: true, slug: true } },
  event: {
    select: {
      id: true,
      title: true,
      eventType: true,
      startAt: true,
      endAt: true,
      city: true,
      venueName: true,
      guestCount: true,
      status: true,
      coordinator: { select: { id: true, fullName: true } },
    },
  },
} satisfies Prisma.ServiceRequestSelect;

router.get('/vendor/invitations', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const { status } = parse(z.object({ status: z.enum(['PENDING', 'QUOTED', 'DECLINED']).optional() }), req.query);
  const invitations = await prisma.invitation.findMany({
    where: { vendorId, status },
    orderBy: { createdAt: 'desc' },
    include: {
      serviceRequest: { select: requestBriefSelect },
      quotations: { where: { status: { not: 'SUPERSEDED' } }, select: { id: true, status: true, amount: true, version: true, validUntil: true } },
    },
  });
  res.json({ invitations });
});

router.get('/vendor/invitations/:id', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const invitation = await prisma.invitation.findFirst({
    where: { id: String(req.params.id), vendorId },
    include: {
      serviceRequest: { select: requestBriefSelect },
      quotations: { orderBy: { version: 'desc' }, select: { ...quotationPublicSelect, invitationId: true } },
    },
  });
  if (!invitation) throw notFound('Invitation');
  const [packages, conversation, unavailable] = await Promise.all([
    prisma.servicePackage.findMany({
      where: { vendorId, isActive: true, deletedAt: null, categoryId: invitation.serviceRequest.category.id },
      select: { id: true, name: true, price: true, pricingBasis: true, inclusions: true, exclusions: true, maxGuests: true },
    }),
    prisma.conversation.findFirst({
      where: { type: 'SERVICE_REQUEST', serviceRequestId: invitation.serviceRequestId, participants: { some: { userId: currentUser(req).id } } },
      select: { id: true },
    }),
    isVendorUnavailable(vendorId, invitation.serviceRequest.event.startAt),
  ]);
  res.json({
    invitation: { ...invitation, quotations: invitation.quotations.map(decorateQuotation) },
    packages,
    conversationId: conversation?.id ?? null,
    availability: unavailable ?? 'AVAILABLE',
  });
});

router.post('/vendor/invitations/:id/decline', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const invitation = await prisma.invitation.findFirst({
    where: { id: String(req.params.id), vendorId },
    include: { serviceRequest: { include: { event: true, category: true } } },
  });
  if (!invitation) throw notFound('Invitation');
  if (invitation.status !== 'PENDING') throw conflict('Only pending invitations can be declined');
  await prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'DECLINED', respondedAt: new Date() } });
  const coordinatorId = invitation.serviceRequest.event.coordinatorId;
  if (coordinatorId) {
    await notify({
      userId: coordinatorId,
      type: 'INVITATION_RECEIVED',
      title: 'Vendor declined invitation',
      body: `A vendor declined the ${invitation.serviceRequest.category.name} request for "${invitation.serviceRequest.event.title}".`,
      link: `/coordinator/events/${invitation.serviceRequest.eventId}`,
    });
  }
  res.json({ ok: true });
});

// ═════════════════════ Vendor: quotations ═════════════════════
const itemSchema = z.object({
  description: z.string().trim().min(1, 'Item description is required').max(200),
  quantity: z.coerce.number().positive('Quantity must be greater than 0').max(100000),
  unitPrice: z.coerce.number().min(0, 'Unit price cannot be negative').max(100_000_000),
});

const quoteBody = z.object({
  packageId: z.string().optional().nullable(),
  scope: z.string().trim().min(10, 'Describe the scope (at least 10 characters)').max(4000),
  items: z.array(itemSchema).min(1, 'Add at least one line item').max(40),
  guestCapacity: z.coerce.number().int().positive().optional().nullable(),
  inclusions: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  exclusions: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
  validUntil: z.coerce.date({ errorMap: () => ({ message: 'Choose a valid expiry date' }) }),
  advancePercent: z.coerce.number().int().min(10, 'Advance must be at least 10%').max(100),
  paymentSchedule: z.string().trim().max(1000).optional().nullable(),
  cancellationTerms: z.string().trim().max(2000).optional().nullable(),
  availabilityConfirmed: z.boolean().default(true),
  notes: z.string().trim().max(2000).optional().nullable(),
});

const validFuture = (d: { validUntil: Date }) => d.validUntil.getTime() > Date.now();
const createQuoteSchema = quoteBody
  .extend({ invitationId: z.string().min(1), submit: z.boolean().default(false) })
  .refine(validFuture, { path: ['validUntil'], message: 'Validity must be in the future' });

const sumItems = (items: z.infer<typeof itemSchema>[]) => round2(items.reduce((s, i) => s + i.quantity * i.unitPrice, 0));

async function assertApprovedVendor(vendorId: string) {
  const v = await prisma.vendorProfile.findUniqueOrThrow({ where: { id: vendorId }, select: { verificationStatus: true } });
  if (v.verificationStatus !== 'APPROVED') throw forbidden('Your vendor profile must be approved before submitting quotations');
}

async function assertQuotable(serviceRequestId: string, tx: Tx = prisma) {
  const sr = await tx.serviceRequest.findUniqueOrThrow({ where: { id: serviceRequestId }, include: { event: true, category: true } });
  if (!OPEN_REQUEST.includes(sr.status as (typeof OPEN_REQUEST)[number]) || sr.event.status === 'CANCELLED') {
    throw conflict('This service request is no longer accepting quotations');
  }
  return sr;
}

async function assertOwnPackage(vendorId: string, packageId?: string | null) {
  if (!packageId) return;
  const ok = await prisma.servicePackage.count({ where: { id: packageId, vendorId, deletedAt: null } });
  if (!ok) throw badRequest('Selected package was not found');
}

async function onSubmitted(quotationId: string, revised: boolean, tx: Tx) {
  const q = await tx.quotation.findUniqueOrThrow({
    where: { id: quotationId },
    include: { vendor: { select: { businessName: true } }, serviceRequest: { include: { event: true, category: true } } },
  });
  const sr = q.serviceRequest;
  if (sr.status === 'REQUESTED' || sr.status === 'ASSIGNED') {
    await tx.serviceRequest.update({ where: { id: sr.id }, data: { status: 'QUOTED' } });
  }
  if (q.invitationId) await tx.invitation.update({ where: { id: q.invitationId }, data: { status: 'QUOTED', respondedAt: new Date() } });

  const recipients: { userId: string; link: string }[] = [];
  if (sr.event.coordinatorId) recipients.push({ userId: sr.event.coordinatorId, link: `/coordinator/events/${sr.eventId}` });
  if (revised && q.status === 'SHARED') recipients.push({ userId: sr.event.customerId, link: `/customer/requests/${sr.id}/quotations` });
  await notify(
    recipients.map((r) => ({
      userId: r.userId,
      type: revised ? ('QUOTATION_REVISED' as const) : ('QUOTATION_RECEIVED' as const),
      title: revised ? 'Quotation revised' : 'Quotation received',
      body: `${q.vendor.businessName} ${revised ? 'revised' : 'submitted'} a quotation for ${sr.category.name} — "${sr.event.title}".`,
      link: r.link,
    })),
    tx,
  );
}

router.get('/vendor/quotations', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const { status } = parse(
    z.object({ status: z.enum(['DRAFT', 'SUBMITTED', 'SHARED', 'ACCEPTED', 'NOT_SELECTED', 'WITHDRAWN', 'SUPERSEDED']).optional() }),
    req.query,
  );
  const quotations = await prisma.quotation.findMany({
    where: { vendorId, status },
    orderBy: { updatedAt: 'desc' },
    take: 200,
    select: {
      ...quotationPublicSelect,
      invitationId: true,
      serviceRequest: { select: { id: true, category: { select: { name: true } }, event: { select: { id: true, title: true, startAt: true, city: true } } } },
      booking: { select: { id: true, reference: true } },
    },
  });
  res.json({ quotations: quotations.map(decorateQuotation) });
});

router.post('/vendor/quotations', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const { invitationId, submit, ...data } = parse(createQuoteSchema, req.body);
  await assertApprovedVendor(vendorId);
  await assertOwnPackage(vendorId, data.packageId);

  const invitation = await prisma.invitation.findFirst({ where: { id: invitationId, vendorId } });
  if (!invitation) throw notFound('Invitation');
  if (invitation.status === 'DECLINED') throw conflict('You declined this invitation');
  const sr = await assertQuotable(invitation.serviceRequestId);
  const existing = await prisma.quotation.findFirst({
    where: { invitationId, status: { in: ['DRAFT', 'SUBMITTED', 'SHARED'] } },
  });
  if (existing) throw conflict('You already have an active quotation for this request. Edit or revise it instead.');
  if (submit && data.availabilityConfirmed && (await isVendorUnavailable(vendorId, sr.event.startAt))) {
    throw conflict('You are marked unavailable on the event date. Update your availability or uncheck "availability confirmed".');
  }

  const quotation = await prisma.$transaction(async (tx) => {
    const q = await tx.quotation.create({
      data: {
        ...data,
        packageId: data.packageId || null,
        items: data.items,
        amount: sumItems(data.items),
        reference: randomReference('QT', 8),
        vendorId,
        invitationId,
        serviceRequestId: sr.id,
        status: submit ? 'SUBMITTED' : 'DRAFT',
        submittedAt: submit ? new Date() : null,
      },
    });
    if (submit) await onSubmitted(q.id, false, tx);
    return q;
  });
  res.status(201).json({ quotation });
});

async function loadOwnQuotation(vendorId: string, id: string) {
  const q = await prisma.quotation.findFirst({ where: { id, vendorId } });
  if (!q) throw notFound('Quotation');
  return q;
}

router.patch('/vendor/quotations/:id', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  const q = await loadOwnQuotation(vendorId, String(req.params.id));
  if (q.status !== 'DRAFT') throw conflict('Only drafts can be edited. Submit a revision instead.');
  const data = parse(quoteBody.partial(), req.body);
  await assertOwnPackage(vendorId, data.packageId);
  const quotation = await prisma.quotation.update({
    where: { id: q.id },
    data: { ...data, ...(data.items ? { items: data.items, amount: sumItems(data.items) } : {}) },
  });
  res.json({ quotation });
});

router.delete('/vendor/quotations/:id', requireRole('VENDOR'), async (req, res) => {
  const q = await loadOwnQuotation(currentVendorId(req), String(req.params.id));
  if (q.status !== 'DRAFT') throw conflict('Only drafts can be deleted. Withdraw submitted quotations instead.');
  await prisma.quotation.delete({ where: { id: q.id } });
  res.json({ ok: true });
});

router.post('/vendor/quotations/:id/submit', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  await assertApprovedVendor(vendorId);
  const q = await loadOwnQuotation(vendorId, String(req.params.id));
  if (q.status !== 'DRAFT') throw conflict('This quotation has already been submitted');
  if (q.validUntil.getTime() <= Date.now()) throw badRequest('Validity date has passed. Update the draft first.');
  const sr = await assertQuotable(q.serviceRequestId);
  if (q.availabilityConfirmed && (await isVendorUnavailable(vendorId, sr.event.startAt))) {
    throw conflict('You are marked unavailable on the event date.');
  }
  const quotation = await prisma.$transaction(async (tx) => {
    const updated = await tx.quotation.update({ where: { id: q.id }, data: { status: 'SUBMITTED', submittedAt: new Date() } });
    await onSubmitted(q.id, false, tx);
    return updated;
  });
  res.json({ quotation });
});

router.post('/vendor/quotations/:id/revise', requireRole('VENDOR'), async (req, res) => {
  const vendorId = currentVendorId(req);
  await assertApprovedVendor(vendorId);
  const q = await loadOwnQuotation(vendorId, String(req.params.id));
  if (!LIVE_QUOTE.includes(q.status as (typeof LIVE_QUOTE)[number])) throw conflict('Only submitted quotations can be revised');
  const data = parse(quoteBody.refine(validFuture, { path: ['validUntil'], message: 'Validity must be in the future' }), req.body);
  await assertOwnPackage(vendorId, data.packageId);
  await assertQuotable(q.serviceRequestId);

  const quotation = await prisma.$transaction(async (tx) => {
    // Guard against concurrent revisions of the same version.
    const { count } = await tx.quotation.updateMany({ where: { id: q.id, status: q.status }, data: { status: 'SUPERSEDED' } });
    if (!count) throw conflict('This quotation was changed by another action. Refresh and try again.');
    const next = await tx.quotation.create({
      data: {
        ...data,
        packageId: data.packageId || null,
        items: data.items,
        amount: sumItems(data.items),
        reference: q.reference.replace(/-V\d+$/, '') + `-V${q.version + 1}`,
        version: q.version + 1,
        previousId: q.id,
        vendorId,
        invitationId: q.invitationId,
        serviceRequestId: q.serviceRequestId,
        // A revision of an offer already presented to the customer stays visible to them.
        status: q.status,
        submittedAt: new Date(),
        sharedAt: q.status === 'SHARED' ? new Date() : null,
      },
    });
    await onSubmitted(next.id, true, tx);
    return next;
  });
  res.status(201).json({ quotation });
});

router.post('/vendor/quotations/:id/withdraw', requireRole('VENDOR'), async (req, res) => {
  const q = await loadOwnQuotation(currentVendorId(req), String(req.params.id));
  if (!LIVE_QUOTE.includes(q.status as (typeof LIVE_QUOTE)[number])) throw conflict('Only submitted quotations can be withdrawn');
  await prisma.$transaction(async (tx) => {
    await tx.quotation.update({ where: { id: q.id }, data: { status: 'WITHDRAWN' } });
    const remaining = await tx.quotation.count({ where: { serviceRequestId: q.serviceRequestId, status: { in: ['SUBMITTED', 'SHARED'] } } });
    if (!remaining) {
      await tx.serviceRequest.updateMany({ where: { id: q.serviceRequestId, status: 'QUOTED' }, data: { status: 'ASSIGNED' } });
    }
    const sr = await tx.serviceRequest.findUniqueOrThrow({ where: { id: q.serviceRequestId }, include: { event: true, category: true } });
    if (sr.event.coordinatorId) {
      await notify(
        { userId: sr.event.coordinatorId, type: 'QUOTATION_REVISED', title: 'Quotation withdrawn', body: `A vendor withdrew their ${sr.category.name} quotation for "${sr.event.title}".`, link: `/coordinator/events/${sr.eventId}` },
        tx,
      );
    }
  });
  res.json({ ok: true });
});

// ═════════════════════ Comparison (customer / coordinator / admin) ═════════════════════
router.get('/requests/:id/quotations', requireRole('CUSTOMER', 'COORDINATOR', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const request = await loadRequestForUser(String(req.params.id), me);
  const isCustomer = me.role === 'CUSTOMER';
  const [quotations, booking] = await Promise.all([
    prisma.quotation.findMany({
      where: { serviceRequestId: request.id, ...(isCustomer ? customerQuotationFilter() : staffQuotationFilter()) },
      orderBy: [{ amount: 'asc' }],
      select: quotationPublicSelect,
    }),
    prisma.booking.findFirst({
      where: { serviceRequestId: request.id, status: { not: 'CANCELLED' } },
      select: { id: true, reference: true, status: true, quotationId: true },
    }),
  ]);
  const { event, category, ...rest } = request;
  res.json({
    request: { ...rest, category: { id: category.id, name: category.name, slug: category.slug } },
    event: { id: event.id, title: event.title, startAt: event.startAt, city: event.city, venueName: event.venueName, guestCount: event.guestCount, status: event.status },
    quotations: quotations.map(decorateQuotation),
    booking,
  });
});

router.post('/quotations/:id/share', requireRole('COORDINATOR', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const q = await prisma.quotation.findUnique({ where: { id: String(req.params.id) }, include: { vendor: true } });
  if (!q) throw notFound('Quotation');
  const request = await loadRequestForUser(q.serviceRequestId, me);
  if (q.status !== 'SUBMITTED') throw conflict('Only newly submitted quotations can be shared');
  if (q.validUntil.getTime() < Date.now()) throw conflict('This quotation has expired. Ask the vendor for an updated offer.');
  await prisma.quotation.update({ where: { id: q.id }, data: { status: 'SHARED', sharedAt: new Date() } });
  await notify({
    userId: request.event.customerId,
    type: 'QUOTATION_RECEIVED',
    title: 'New quotation to review',
    body: `${q.vendor.businessName} sent a ${request.category.name} quotation for "${request.event.title}".`,
    link: `/customer/requests/${request.id}/quotations`,
  });
  res.json({ ok: true });
});

router.post('/quotations/:id/request-update', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  const q = await prisma.quotation.findUnique({ where: { id: String(req.params.id) }, include: { vendor: true } });
  if (!q) throw notFound('Quotation');
  const request = await loadRequestForUser(q.serviceRequestId, me);
  const targets = [request.event.coordinatorId, q.vendor.userId].filter(Boolean) as string[];
  await notify(
    targets.map((userId) => ({
      userId,
      type: 'QUOTATION_REVISED' as const,
      title: 'Updated quotation requested',
      body: `The customer requested an updated ${request.category.name} quotation (${q.reference}) for "${request.event.title}".`,
      link: userId === q.vendor.userId ? `/vendor/invitations/${q.invitationId ?? ''}` : `/coordinator/events/${request.eventId}`,
    })),
  );
  res.json({ ok: true });
});

router.post('/quotations/:id/accept', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  const q = await prisma.quotation.findUnique({
    where: { id: String(req.params.id) },
    include: { vendor: { select: { id: true, userId: true, businessName: true } }, booking: true },
  });
  if (!q) throw notFound('Quotation');
  const request = await loadRequestForUser(q.serviceRequestId, me);

  // Idempotent: accepting the same offer twice returns the existing booking.
  if (q.status === 'ACCEPTED' && q.booking) return res.json({ booking: q.booking, alreadyAccepted: true });

  if (q.status !== 'SHARED') throw conflict('This quotation is not available for acceptance', 'QUOTATION_UNAVAILABLE');
  if (q.validUntil.getTime() < Date.now()) throw conflict('This quotation has expired. Request an updated quotation.', 'QUOTATION_EXPIRED');
  if (request.event.status === 'CANCELLED') throw conflict('This event has been cancelled');
  if (request.event.startAt.getTime() < Date.now()) throw conflict('The event date has passed');
  if (await isVendorUnavailable(q.vendorId, request.event.startAt)) {
    throw conflict('This vendor is no longer available on your event date. Review alternatives with your Coordinator.', 'VENDOR_UNAVAILABLE');
  }

  const breakdown = await priceBreakdown(Number(q.amount), q.advancePercent);
  const booking = await prisma.$transaction(async (tx) => {
    // Atomic guard: only one offer can ever be accepted per service request.
    const { count } = await tx.serviceRequest.updateMany({
      where: { id: request.id, status: { in: [...OPEN_REQUEST] } },
      data: { status: 'ACCEPTED' },
    });
    if (!count) throw conflict('An offer has already been accepted for this service request', 'ALREADY_ACCEPTED');

    await tx.quotation.update({ where: { id: q.id }, data: { status: 'ACCEPTED' } });
    await tx.quotation.updateMany({
      where: { serviceRequestId: request.id, id: { not: q.id }, status: { in: ['DRAFT', 'SUBMITTED', 'SHARED'] } },
      data: { status: 'NOT_SELECTED' },
    });
    const created = await tx.booking.create({
      data: {
        reference: randomReference('EH'),
        eventId: request.eventId,
        serviceRequestId: request.id,
        quotationId: q.id,
        customerId: me.id,
        vendorId: q.vendorId,
        serviceDate: request.event.startAt,
        servicePrice: breakdown.servicePrice,
        platformFee: breakdown.platformFee,
        taxAmount: breakdown.taxAmount,
        totalAmount: breakdown.totalAmount,
        advanceAmount: breakdown.advanceAmount,
      },
    });
    await notify(
      [
        {
          userId: q.vendor.userId,
          type: 'QUOTATION_ACCEPTED',
          title: 'Quotation accepted',
          body: `Your ${request.category.name} quotation for "${request.event.title}" was accepted. Booking ${created.reference} awaits payment.`,
          link: `/vendor/bookings/${created.id}`,
        },
        ...(request.event.coordinatorId
          ? [
              {
                userId: request.event.coordinatorId,
                type: 'BOOKING_CREATED' as const,
                title: 'Service booking created',
                body: `Customer accepted ${q.vendor.businessName} for ${request.category.name} — "${request.event.title}".`,
                link: `/coordinator/events/${request.eventId}`,
              },
            ]
          : []),
      ],
      tx,
    );
    return created;
  });
  await recomputeEventStatus(request.eventId);
  res.status(201).json({ booking });
});

export default router;
