import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict } from '../../lib/errors';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, requireRole } from '../../middleware/auth';
import { loadRequestForUser } from '../../services/access';
import { notify } from '../../services/notify';
import { ensureConversation } from '../../services/conversations';
import { isVendorUnavailable } from '../vendor/vendor.service';

const router = Router();
router.use(authenticate, requireRole('COORDINATOR', 'ADMIN'));

router.get('/dashboard', async (req, res) => {
  const me = currentUser(req);
  const scope: Prisma.EventWhereInput = me.role === 'ADMIN' ? {} : { coordinatorId: me.id };
  const active: Prisma.EventWhereInput = { ...scope, status: { in: ['PLANNING', 'PARTIALLY_CONFIRMED', 'CONFIRMED'] } };
  const soon = new Date(Date.now() + 3 * 86_400_000);

  const [assignedEvents, awaitingReview, unansweredInvitations, quotationsToShare, expiringQuotations, paymentPending, openIssues, upcoming] =
    await Promise.all([
      prisma.event.count({ where: active }),
      prisma.serviceRequest.count({ where: { status: 'REQUESTED', event: active } }),
      prisma.invitation.count({ where: { status: 'PENDING', serviceRequest: { status: { in: ['ASSIGNED', 'QUOTED'] }, event: active } } }),
      prisma.quotation.count({ where: { status: 'SUBMITTED', serviceRequest: { event: active } } }),
      prisma.quotation.count({
        where: { status: { in: ['SUBMITTED', 'SHARED'] }, validUntil: { gte: new Date(), lte: soon }, serviceRequest: { event: active } },
      }),
      prisma.booking.count({ where: { status: 'PAYMENT_PENDING', event: active } }),
      prisma.report.count({ where: { kind: 'ISSUE', status: { in: ['OPEN', 'UNDER_REVIEW'] }, reporterId: me.id } }),
      prisma.event.findMany({
        where: active,
        orderBy: { startAt: 'asc' },
        take: 6,
        select: {
          id: true,
          title: true,
          startAt: true,
          city: true,
          guestCount: true,
          status: true,
          customer: { select: { fullName: true } },
          requests: { select: { status: true, category: { select: { name: true } } } },
        },
      }),
    ]);

  res.json({
    kpis: { assignedEvents, awaitingReview, unansweredInvitations, quotationsToShare, expiringQuotations, paymentPending, openIssues },
    upcoming,
  });
});

const matchSchema = z.object({
  q: z.string().trim().max(100).optional(),
  city: z.string().trim().max(80).optional(),
  onlyAvailable: z.enum(['true', 'false']).default('false'),
});

router.get('/requests/:id/matches', async (req, res) => {
  const me = currentUser(req);
  const request = await loadRequestForUser(String(req.params.id), me);
  const f = parse(matchSchema, req.query);

  const where: Prisma.VendorProfileWhereInput = {
    verificationStatus: 'APPROVED',
    user: { status: 'ACTIVE' },
    categories: { some: { id: request.categoryId } },
  };
  const and: Prisma.VendorProfileWhereInput[] = [];
  if (f.q) and.push({ businessName: { contains: f.q, mode: 'insensitive' } });
  if (f.city) {
    and.push({ OR: [{ city: { contains: f.city, mode: 'insensitive' } }, { serviceAreas: { has: f.city } }] });
  }
  if (and.length) where.AND = and;

  const [vendors, invitations] = await Promise.all([
    prisma.vendorProfile.findMany({
      where,
      take: 50,
      orderBy: [{ ratingAvg: 'desc' }],
      select: {
        id: true,
        slug: true,
        businessName: true,
        city: true,
        serviceAreas: true,
        maxGuestCapacity: true,
        startingPrice: true,
        startingPriceBasis: true,
        ratingAvg: true,
        ratingCount: true,
        coverImageUrl: true,
      },
    }),
    prisma.invitation.findMany({ where: { serviceRequestId: request.id }, select: { vendorId: true, status: true } }),
  ]);
  const invited = new Map(invitations.map((i) => [i.vendorId, i.status]));
  const guests = request.guestCount ?? request.event.guestCount;

  const annotated = await Promise.all(
    vendors.map(async (v) => {
      const unavailable = await isVendorUnavailable(v.id, request.event.startAt);
      return {
        ...v,
        availability: unavailable ?? 'AVAILABLE',
        capacityFits: !v.maxGuestCapacity || v.maxGuestCapacity >= guests,
        invitationStatus: invited.get(v.id) ?? null,
        preferred: request.preferredVendorId === v.id,
        servesCity:
          (v.city ?? '').toLowerCase() === request.event.city.toLowerCase() ||
          v.serviceAreas.some((a) => a.toLowerCase() === request.event.city.toLowerCase()),
      };
    }),
  );

  const result = annotated
    .filter((v) => f.onlyAvailable === 'false' || v.availability === 'AVAILABLE')
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || Number(b.servesCity) - Number(a.servesCity));
  res.json({ vendors: result, guests });
});

router.post('/requests/:id/invitations', async (req, res) => {
  const me = currentUser(req);
  const request = await loadRequestForUser(String(req.params.id), me);
  if (!['REQUESTED', 'ASSIGNED', 'QUOTED'].includes(request.status)) throw conflict('This service request is closed for invitations');
  if (request.event.status === 'CANCELLED') throw conflict('This event has been cancelled');
  const data = parse(
    z.object({
      vendorIds: z.array(z.string().min(1)).min(1, 'Select at least one vendor').max(10),
      message: z.string().trim().max(1000).optional(),
    }),
    req.body,
  );

  const vendors = await prisma.vendorProfile.findMany({
    where: { id: { in: data.vendorIds }, verificationStatus: 'APPROVED', categories: { some: { id: request.categoryId } } },
    select: { id: true, userId: true, businessName: true },
  });
  if (vendors.length !== data.vendorIds.length) throw badRequest('Only approved vendors offering this category can be invited');

  const coordinatorId = request.event.coordinatorId ?? me.id;
  const created = await prisma.$transaction(async (tx) => {
    const existing = await tx.invitation.findMany({ where: { serviceRequestId: request.id }, select: { vendorId: true } });
    const skip = new Set(existing.map((e) => e.vendorId));
    const fresh = vendors.filter((v) => !skip.has(v.id));
    for (const v of fresh) {
      await tx.invitation.create({
        data: { serviceRequestId: request.id, vendorId: v.id, invitedById: me.id, message: data.message },
      });
      await ensureConversation(
        {
          type: 'SERVICE_REQUEST',
          title: `${request.category.name} · ${request.event.title} — ${v.businessName}`,
          serviceRequestId: request.id,
          participantIds: [coordinatorId, v.userId],
        },
        tx,
      );
    }
    if (fresh.length && request.status === 'REQUESTED') {
      await tx.serviceRequest.update({ where: { id: request.id }, data: { status: 'ASSIGNED' } });
    }
    await notify(
      fresh.map((v) => ({
        userId: v.userId,
        type: 'INVITATION_RECEIVED' as const,
        title: 'New service invitation',
        body: `You're invited to quote for ${request.category.name} — ${request.event.city}, ${request.event.startAt.toDateString()}.`,
        link: '/vendor/invitations',
      })),
      tx,
    );
    return fresh.length;
  });

  res.status(201).json({ invited: created, skipped: vendors.length - created });
});

export default router;
