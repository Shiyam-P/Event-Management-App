import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, forbidden } from '../../lib/errors';
import { maskEmail, maskPhone } from '../../lib/mask';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, requireRole } from '../../middleware/auth';
import { pageMeta, paginate, paginationSchema } from '../../lib/pagination';
import { loadEventForUser, loadRequestForUser } from '../../services/access';
import { notify } from '../../services/notify';
import { audit } from '../../services/audit';
import { recomputeEventStatus } from '../../services/eventStatus';
import {
  autoAssignCoordinator,
  customerQuotationFilter,
  decorateQuotation,
  quotationPublicSelect,
  staffQuotationFilter,
} from './events.service';

const router = Router();
router.use(authenticate);

const attachment = z.string().trim().max(500).refine((v) => /^(https?:\/\/|\/uploads\/)/.test(v), 'Invalid attachment');

const serviceSchema = z.object({
  categoryId: z.string().min(1, 'Choose a service category'),
  requirements: z.string().trim().min(10, 'Describe your requirements (at least 10 characters)').max(4000),
  budgetAllocation: z.coerce.number().positive().max(1_000_000_000).optional().nullable(),
  guestCount: z.coerce.number().int().positive('Guest count must be greater than 0').optional().nullable(),
  preferredVendorId: z.string().optional().nullable(),
  attachments: z.array(attachment).max(5).default([]),
});

const eventBase = z.object({
  title: z.string().trim().min(1, 'Event title is required').max(140),
  eventType: z.string().trim().min(1, 'Event type is required').max(60),
  description: z.string().trim().max(4000).optional().nullable(),
  startAt: z.coerce.date({ errorMap: () => ({ message: 'Choose a valid event date and time' }) }),
  endAt: z.coerce.date().optional().nullable(),
  timezone: z.string().trim().max(60).default('Asia/Kolkata'),
  venueName: z.string().trim().max(160).optional().nullable(),
  address: z.string().trim().min(5, 'Address is required').max(300),
  city: z.string().trim().min(2, 'City is required').max(80),
  guestCount: z.coerce.number().int().positive('Guest count must be greater than 0').max(100_000),
  budget: z.coerce.number().positive('Expected budget must be greater than 0').max(10_000_000_000),
});

const futureDate = (d: { startAt: Date }) => d.startAt.getTime() > Date.now();
const endAfterStart = (d: { startAt: Date; endAt?: Date | null }) => !d.endAt || d.endAt > d.startAt;

const createSchema = eventBase
  .extend({ services: z.array(serviceSchema).max(10).default([]), submit: z.boolean().default(false) })
  .refine(futureDate, { path: ['startAt'], message: 'Event date must be in the future' })
  .refine(endAfterStart, { path: ['endAt'], message: 'End time must be after the start time' })
  .refine((d) => !d.submit || d.services.length > 0, { path: ['services'], message: 'Select at least one service to submit requirements' })
  .refine((d) => new Set(d.services.map((s) => s.categoryId)).size === d.services.length, {
    path: ['services'],
    message: 'Each service category can only be added once per event',
  });

async function assertCategories(ids: string[]) {
  if (!ids.length) return;
  const count = await prisma.category.count({ where: { id: { in: ids }, isActive: true } });
  if (count !== new Set(ids).size) throw badRequest('One or more service categories are invalid');
}

async function submitEvent(eventId: string) {
  await prisma.event.update({ where: { id: eventId }, data: { status: 'PLANNING', submittedAt: new Date() } });
  await autoAssignCoordinator(eventId);
}

// ─────────────── List ───────────────
const listSchema = paginationSchema.extend({
  status: z.enum(['DRAFT', 'PLANNING', 'PARTIALLY_CONFIRMED', 'CONFIRMED', 'COMPLETED', 'CANCELLED']).optional(),
  q: z.string().trim().max(100).optional(),
  unassigned: z.enum(['true', 'false']).optional(),
});

router.get('/events', async (req, res) => {
  const me = currentUser(req);
  const f = parse(listSchema, req.query);
  const where: Prisma.EventWhereInput = {};
  if (me.role === 'CUSTOMER') where.customerId = me.id;
  else if (me.role === 'COORDINATOR') where.coordinatorId = me.id;
  else if (me.role !== 'ADMIN') throw forbidden();
  if (f.status) where.status = f.status;
  if (f.unassigned === 'true') {
    where.coordinatorId = null;
    where.status = { not: 'DRAFT' };
  }
  if (f.q) {
    where.OR = [
      { title: { contains: f.q, mode: 'insensitive' } },
      { city: { contains: f.q, mode: 'insensitive' } },
      { eventType: { contains: f.q, mode: 'insensitive' } },
    ];
  }

  const [total, events] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({
      where,
      orderBy: [{ startAt: 'asc' }],
      ...paginate(f.page, f.limit),
      include: {
        customer: { select: { id: true, fullName: true } },
        coordinator: { select: { id: true, fullName: true } },
        requests: {
          select: {
            id: true,
            status: true,
            category: { select: { name: true, icon: true } },
            bookings: { where: { status: { not: 'CANCELLED' } }, select: { status: true }, take: 1 },
          },
        },
      },
    }),
  ]);
  res.json({ events, meta: pageMeta(total, f.page, f.limit) });
});

// ─────────────── Create ───────────────
router.post('/events', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  const { services, submit, ...data } = parse(createSchema, req.body);
  await assertCategories(services.map((s) => s.categoryId));

  const event = await prisma.event.create({
    data: {
      ...data,
      customerId: me.id,
      requests: { create: services.map((s) => ({ ...s, preferredVendorId: s.preferredVendorId || null })) },
    },
  });
  if (submit) await submitEvent(event.id);
  res.status(201).json({ event: await prisma.event.findUnique({ where: { id: event.id } }) });
});

// ─────────────── Detail (workspace) ───────────────
router.get('/events/:id', async (req, res) => {
  const me = currentUser(req);
  const base = await loadEventForUser(String(req.params.id), me);
  const isCustomer = me.role === 'CUSTOMER';

  const event = await prisma.event.findUniqueOrThrow({
    where: { id: base.id },
    include: {
      customer: { select: { id: true, fullName: true, email: true, phone: true } },
      coordinator: { select: { id: true, fullName: true, email: true, avatarUrl: true } },
      requests: {
        orderBy: { createdAt: 'asc' },
        include: {
          category: { select: { id: true, name: true, slug: true, icon: true } },
          preferredVendor: { select: { id: true, businessName: true, slug: true } },
          invitations: isCustomer
            ? false
            : {
                select: {
                  id: true,
                  status: true,
                  createdAt: true,
                  vendor: { select: { id: true, businessName: true, slug: true } },
                },
              },
          quotations: {
            where: isCustomer ? customerQuotationFilter() : staffQuotationFilter(),
            orderBy: [{ createdAt: 'desc' }],
            select: quotationPublicSelect,
          },
          bookings: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              reference: true,
              status: true,
              totalAmount: true,
              amountPaid: true,
              refundStatus: true,
              vendor: { select: { businessName: true, slug: true } },
            },
          },
        },
      },
    },
  });

  const conversation = await prisma.conversation.findFirst({
    where: { type: 'EVENT', eventId: event.id, participants: { some: { userId: me.id } } },
    select: { id: true },
  });

  const reveal = isCustomer;
  res.json({
    event: {
      ...event,
      customer: {
        ...event.customer,
        email: reveal ? event.customer.email : maskEmail(event.customer.email),
        phone: reveal ? event.customer.phone : maskPhone(event.customer.phone),
      },
      requests: event.requests.map((r) => ({
        ...r,
        quotations: r.quotations.map(decorateQuotation),
        activeBooking: r.bookings.find((b) => b.status !== 'CANCELLED') ?? null,
      })),
      conversationId: conversation?.id ?? null,
    },
  });
});

// ─────────────── Update / submit / delete / cancel ───────────────
router.patch('/events/:id', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  const event = await loadEventForUser(String(req.params.id), me);
  if (['CANCELLED', 'COMPLETED'].includes(event.status)) throw conflict('This event can no longer be edited');
  const data = parse(eventBase.partial(), req.body);

  if (data.startAt) {
    if (data.startAt.getTime() <= Date.now()) throw badRequest('Event date must be in the future', { fields: { startAt: 'Event date must be in the future' } });
    const active = await prisma.booking.count({ where: { eventId: event.id, status: { not: 'CANCELLED' } } });
    if (active && data.startAt.getTime() !== event.startAt.getTime()) {
      throw conflict('The date cannot be changed while service bookings exist. Contact your coordinator.');
    }
  }
  const updated = await prisma.event.update({ where: { id: event.id }, data });
  if (event.coordinatorId) {
    await notify({
      userId: event.coordinatorId,
      type: 'EVENT_UPDATE',
      title: 'Event details updated',
      body: `The customer updated "${updated.title}".`,
      link: `/coordinator/events/${event.id}`,
    });
  }
  res.json({ event: updated });
});

router.post('/events/:id/submit', requireRole('CUSTOMER'), async (req, res) => {
  const event = await loadEventForUser(String(req.params.id), currentUser(req));
  if (event.status !== 'DRAFT') throw conflict('Requirements have already been submitted');
  if (event.startAt.getTime() <= Date.now()) throw badRequest('Event date must be in the future. Update the date before submitting.');
  const services = await prisma.serviceRequest.count({ where: { eventId: event.id, status: { not: 'CANCELLED' } } });
  if (!services) throw badRequest('Add at least one service request before submitting');
  await submitEvent(event.id);
  res.json({ event: await prisma.event.findUnique({ where: { id: event.id } }) });
});

router.delete('/events/:id', requireRole('CUSTOMER'), async (req, res) => {
  const event = await loadEventForUser(String(req.params.id), currentUser(req));
  if (event.status !== 'DRAFT') throw conflict('Only draft events can be deleted. Cancel the event instead.');
  await prisma.event.delete({ where: { id: event.id } });
  res.json({ ok: true });
});

router.post('/events/:id/cancel', requireRole('CUSTOMER', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const event = await loadEventForUser(String(req.params.id), me);
  if (['CANCELLED', 'COMPLETED'].includes(event.status)) throw conflict('This event cannot be cancelled');
  const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Please give a reason').max(500) }), req.body);

  const outcomes = await prisma.$transaction(async (tx) => {
    const bookings = await tx.booking.findMany({
      where: { eventId: event.id, status: { in: ['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'] } },
      include: { vendor: { select: { userId: true, businessName: true } } },
    });
    const results = [];
    for (const b of bookings) {
      const paid = Number(b.amountPaid) > 0;
      await tx.booking.update({
        where: { id: b.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: `Event cancelled: ${reason}`,
          cancelledById: me.id,
          refundStatus: paid ? 'REQUESTED' : 'NOT_ELIGIBLE',
        },
      });
      await tx.payment.updateMany({ where: { bookingId: b.id, status: { in: ['PROCESSING', 'PENDING'] } }, data: { status: 'FAILED', failureReason: 'Booking cancelled' } });
      results.push({ bookingId: b.id, reference: b.reference, vendor: b.vendor.businessName, refundStatus: paid ? 'REQUESTED' : 'NOT_ELIGIBLE' });
      await notify(
        {
          userId: b.vendor.userId,
          type: 'BOOKING_CANCELLED',
          title: 'Booking cancelled',
          body: `Booking ${b.reference} was cancelled because the event "${event.title}" was cancelled.`,
          link: `/vendor/bookings/${b.id}`,
        },
        tx,
      );
    }
    await tx.quotation.updateMany({
      where: { serviceRequest: { eventId: event.id }, status: { in: ['DRAFT', 'SUBMITTED', 'SHARED'] } },
      data: { status: 'NOT_SELECTED' },
    });
    await tx.serviceRequest.updateMany({ where: { eventId: event.id, status: { not: 'CANCELLED' } }, data: { status: 'CANCELLED' } });
    await tx.event.update({ where: { id: event.id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason } });
    if (event.coordinatorId) {
      await notify(
        { userId: event.coordinatorId, type: 'EVENT_UPDATE', title: 'Event cancelled', body: `"${event.title}" was cancelled.`, link: `/coordinator/events/${event.id}` },
        tx,
      );
    }
    if (me.role === 'ADMIN') {
      await notify(
        { userId: event.customerId, type: 'EVENT_UPDATE', title: 'Event cancelled', body: `"${event.title}" was cancelled by EventHub support.`, link: `/customer/events/${event.id}` },
        tx,
      );
    }
    return results;
  });
  if (me.role === 'ADMIN') await audit(req, 'event.cancelled', 'Event', event.id, { reason });
  res.json({ ok: true, outcomes });
});

// ─────────────── Service requests ───────────────
router.post('/events/:id/requests', requireRole('CUSTOMER', 'COORDINATOR'), async (req, res) => {
  const me = currentUser(req);
  const event = await loadEventForUser(String(req.params.id), me);
  if (['CANCELLED', 'COMPLETED'].includes(event.status)) throw conflict('Services cannot be added to this event');
  const data = parse(serviceSchema, req.body);
  await assertCategories([data.categoryId]);
  const duplicate = await prisma.serviceRequest.findFirst({
    where: { eventId: event.id, categoryId: data.categoryId, status: { notIn: ['CANCELLED', 'CLOSED'] } },
  });
  if (duplicate) throw conflict('This event already has an open request for this service category');

  const request = await prisma.serviceRequest.create({
    data: { ...data, preferredVendorId: data.preferredVendorId || null, eventId: event.id },
    include: { category: true },
  });
  await recomputeEventStatus(event.id);

  const notifyId = me.role === 'CUSTOMER' ? event.coordinatorId : event.customerId;
  if (notifyId) {
    await notify({
      userId: notifyId,
      type: 'EVENT_UPDATE',
      title: 'Service request added',
      body: `${request.category.name} was added to "${event.title}".`,
      link: me.role === 'CUSTOMER' ? `/coordinator/events/${event.id}` : `/customer/events/${event.id}`,
    });
  }
  res.status(201).json({ request });
});

router.patch('/requests/:id', requireRole('CUSTOMER', 'COORDINATOR'), async (req, res) => {
  const request = await loadRequestForUser(String(req.params.id), currentUser(req));
  if (!['REQUESTED', 'ASSIGNED', 'QUOTED'].includes(request.status)) throw conflict('This service request can no longer be edited');
  const data = parse(serviceSchema.omit({ categoryId: true }).partial(), req.body);
  const updated = await prisma.serviceRequest.update({ where: { id: request.id }, data });
  res.json({ request: updated });
});

router.post('/requests/:id/cancel', requireRole('CUSTOMER'), async (req, res) => {
  const request = await loadRequestForUser(String(req.params.id), currentUser(req));
  if (['CANCELLED', 'CLOSED'].includes(request.status)) throw conflict('This service request is already closed');
  const activeBooking = await prisma.booking.count({ where: { serviceRequestId: request.id, status: { not: 'CANCELLED' } } });
  if (activeBooking) throw conflict('Cancel the service booking for this request first');
  await prisma.$transaction([
    prisma.quotation.updateMany({ where: { serviceRequestId: request.id, status: { in: ['DRAFT', 'SUBMITTED', 'SHARED'] } }, data: { status: 'NOT_SELECTED' } }),
    prisma.serviceRequest.update({ where: { id: request.id }, data: { status: 'CANCELLED' } }),
  ]);
  await recomputeEventStatus(request.eventId);
  res.json({ ok: true });
});

export default router;
