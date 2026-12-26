import { Router } from 'express';
import { BookingStatus, Prisma } from '@prisma/client';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma, Tx } from '../../lib/prisma';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors';
import { maskEmail, maskPhone, round2 } from '../../lib/mask';
import { randomReference } from '../../lib/security';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, requireRole } from '../../middleware/auth';
import { pageMeta, paginate, paginationSchema } from '../../lib/pagination';
import { loadBookingForUser } from '../../services/access';
import { notify } from '../../services/notify';
import { audit } from '../../services/audit';
import { ensureConversation } from '../../services/conversations';
import { recomputeEventStatus } from '../../services/eventStatus';
import { isVendorUnavailable, refreshRating } from '../vendor/vendor.service';
import { paymentProvider, SANDBOX_FAILURES } from '../payments/payment.provider';

const router = Router();
router.use(authenticate);

const CONTACT_VISIBLE: BookingStatus[] = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'];

// ─────────────── List ───────────────
const listSchema = paginationSchema.extend({
  tab: z.enum(['upcoming', 'past', 'cancelled', 'all']).default('all'),
  status: z.enum(['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
  refundStatus: z.enum(['NONE', 'REQUESTED', 'PROCESSING', 'COMPLETED', 'FAILED', 'NOT_ELIGIBLE']).optional(),
  q: z.string().trim().max(100).optional(),
  eventId: z.string().optional(),
});

router.get('/bookings', async (req, res) => {
  const me = currentUser(req);
  const f = parse(listSchema, req.query);
  const and: Prisma.BookingWhereInput[] = [];
  if (me.role === 'CUSTOMER') and.push({ customerId: me.id });
  else if (me.role === 'VENDOR') and.push({ vendorId: me.vendorId ?? '__none__' });
  else if (me.role === 'COORDINATOR') and.push({ event: { coordinatorId: me.id } });

  const today = new Date(new Date().toDateString());
  if (f.tab === 'upcoming') and.push({ status: { in: ['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS'] }, serviceDate: { gte: today } });
  if (f.tab === 'past') and.push({ OR: [{ status: 'COMPLETED' }, { status: { not: 'CANCELLED' }, serviceDate: { lt: today } }] });
  if (f.tab === 'cancelled') and.push({ status: 'CANCELLED' });
  if (f.status) and.push({ status: f.status });
  if (f.refundStatus) and.push({ refundStatus: f.refundStatus });
  if (f.eventId) and.push({ eventId: f.eventId });
  if (f.q) {
    and.push({
      OR: [
        { reference: { contains: f.q, mode: 'insensitive' } },
        { event: { title: { contains: f.q, mode: 'insensitive' } } },
        { vendor: { businessName: { contains: f.q, mode: 'insensitive' } } },
        ...(me.role !== 'CUSTOMER' ? [{ customer: { fullName: { contains: f.q, mode: 'insensitive' as const } } }] : []),
      ],
    });
  }
  const where = { AND: and };
  const [total, bookings] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      orderBy: f.tab === 'upcoming' ? { serviceDate: 'asc' } : { createdAt: 'desc' },
      ...paginate(f.page, f.limit),
      select: {
        id: true,
        reference: true,
        status: true,
        serviceDate: true,
        totalAmount: true,
        amountPaid: true,
        servicePrice: true,
        refundStatus: true,
        refundAmount: true,
        createdAt: true,
        event: { select: { id: true, title: true, city: true } },
        vendor: { select: { id: true, businessName: true, slug: true, coverImageUrl: true } },
        customer: { select: { id: true, fullName: true } },
        serviceRequest: { select: { id: true, category: { select: { name: true, icon: true } } } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1, select: { status: true } },
        review: { select: { id: true } },
      },
    }),
  ]);
  res.json({
    bookings: bookings.map(({ payments, ...b }) => ({ ...b, lastPaymentStatus: payments[0]?.status ?? null })),
    meta: pageMeta(total, f.page, f.limit),
  });
});

// ─────────────── Detail ───────────────
router.get('/bookings/:id', async (req, res) => {
  const me = currentUser(req);
  const base = await loadBookingForUser(String(req.params.id), me);
  const b = await prisma.booking.findUniqueOrThrow({
    where: { id: base.id },
    include: {
      event: {
        select: { id: true, title: true, eventType: true, startAt: true, endAt: true, venueName: true, address: true, city: true, guestCount: true, status: true, coordinator: { select: { id: true, fullName: true } } },
      },
      serviceRequest: { select: { id: true, requirements: true, category: { select: { name: true, icon: true } } } },
      quotation: {
        select: { id: true, reference: true, version: true, scope: true, items: true, amount: true, inclusions: true, exclusions: true, advancePercent: true, paymentSchedule: true, cancellationTerms: true, validUntil: true, guestCapacity: true },
      },
      vendor: { select: { id: true, slug: true, businessName: true, coverImageUrl: true, businessPhone: true, city: true, cancellationPolicy: true, user: { select: { email: true } } } },
      customer: { select: { id: true, fullName: true, email: true, phone: true } },
      payments: {
        orderBy: { createdAt: 'desc' },
        select: { id: true, transactionRef: true, amount: true, method: true, kind: true, status: true, failureReason: true, createdAt: true, processedAt: true },
      },
      updates: { orderBy: { createdAt: 'asc' }, select: { id: true, status: true, note: true, createdAt: true, author: { select: { fullName: true, role: true } } } },
      review: true,
    },
  });

  const contactOpen = CONTACT_VISIBLE.includes(b.status);
  const showCustomer = me.role === 'CUSTOMER' || (me.role === 'VENDOR' && contactOpen);
  const showVendor = me.role === 'VENDOR' || (me.role === 'CUSTOMER' && contactOpen) || me.role === 'COORDINATOR';
  const conversation = await prisma.conversation.findFirst({
    where: { type: 'BOOKING', bookingId: b.id, participants: { some: { userId: me.id } } },
    select: { id: true },
  });
  const balanceDue = round2(Number(b.totalAmount) - Number(b.amountPaid));
  const processing = b.payments.find((p) => p.status === 'PROCESSING' || p.status === 'PENDING');

  const { user: vendorUser, ...vendor } = b.vendor;
  // Vendors only see settled money movements, not the customer's failed or in-flight attempts.
  const payments = me.role === 'VENDOR' ? b.payments.filter((p) => p.status === 'SUCCESSFUL' || p.status === 'REFUNDED').map(({ failureReason: _f, ...p }) => p) : b.payments;
  res.json({
    booking: {
      ...b,
      payments,
      vendor: {
        ...vendor,
        email: showVendor ? vendorUser.email : maskEmail(vendorUser.email),
        businessPhone: showVendor ? vendor.businessPhone : maskPhone(vendor.businessPhone),
      },
      customer: {
        ...b.customer,
        email: showCustomer ? b.customer.email : maskEmail(b.customer.email),
        phone: showCustomer ? b.customer.phone : maskPhone(b.customer.phone),
      },
      balanceDue,
      amountDueNow: b.status === 'PAYMENT_PENDING' ? Number(b.advanceAmount) : balanceDue,
      processingPaymentId: processing?.id ?? null,
      canCancel: (me.role === 'CUSTOMER' || me.role === 'ADMIN') && ['PAYMENT_PENDING', 'CONFIRMED'].includes(b.status) && b.serviceDate > new Date(),
      canReview: me.role === 'CUSTOMER' && b.status === 'COMPLETED' && !b.review,
      conversationId: conversation?.id ?? null,
    },
  });
});

// ─────────────── Cancel ───────────────
router.post('/bookings/:id/cancel', requireRole('CUSTOMER', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const b = await loadBookingForUser(String(req.params.id), me);
  const { reason } = parse(z.object({ reason: z.string().trim().min(3, 'Please give a reason').max(500) }), req.body);
  if (!['PAYMENT_PENDING', 'CONFIRMED'].includes(b.status)) throw conflict('This booking can no longer be cancelled');
  if (b.serviceDate <= new Date() && me.role !== 'ADMIN') throw conflict('Bookings cannot be cancelled on or after the service date');

  const paid = Number(b.amountPaid) > 0;
  const updated = await prisma.$transaction(async (tx) => {
    const { count } = await tx.booking.updateMany({
      where: { id: b.id, status: b.status },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
        cancelledById: me.id,
        refundStatus: paid ? 'REQUESTED' : 'NOT_ELIGIBLE',
      },
    });
    if (!count) throw conflict('This booking was updated by someone else. Refresh to see the latest status.');
    await tx.payment.updateMany({ where: { bookingId: b.id, status: { in: ['PROCESSING', 'PENDING'] } }, data: { status: 'FAILED', failureReason: 'Booking cancelled' } });
    await tx.serviceRequest.update({ where: { id: b.serviceRequestId }, data: { status: 'CANCELLED' } });
    const vendor = await tx.vendorProfile.findUniqueOrThrow({ where: { id: b.vendorId }, select: { userId: true } });
    const targets = [vendor.userId, b.event.coordinatorId, me.role === 'ADMIN' ? b.customerId : null].filter(Boolean) as string[];
    await notify(
      targets.map((userId) => ({
        userId,
        type: 'BOOKING_CANCELLED' as const,
        title: 'Service booking cancelled',
        body: `Booking ${b.reference} was cancelled.${paid ? ' Refund eligibility will be reviewed per the accepted terms.' : ''}`,
        link: userId === vendor.userId ? `/vendor/bookings/${b.id}` : userId === b.customerId ? `/customer/bookings/${b.id}` : `/coordinator/events/${b.eventId}`,
      })),
      tx,
    );
    return tx.booking.findUniqueOrThrow({ where: { id: b.id } });
  });
  await recomputeEventStatus(b.eventId);
  if (me.role === 'ADMIN') await audit(req, 'booking.cancelled', 'Booking', b.id, { reason });
  res.json({ booking: updated });
});

// ─────────────── Delivery updates ───────────────
const NEXT_STATUS: Partial<Record<BookingStatus, BookingStatus>> = { CONFIRMED: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED' };

router.post('/bookings/:id/updates', requireRole('VENDOR', 'COORDINATOR', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const b = await loadBookingForUser(String(req.params.id), me);
  const data = parse(
    z.object({
      status: z.enum(['IN_PROGRESS', 'COMPLETED']).optional(),
      note: z.string().trim().min(2, 'Add a short update note').max(1000),
      expectedStatus: z.enum(['PAYMENT_PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']).optional(),
    }),
    req.body,
  );
  if (data.expectedStatus && data.expectedStatus !== b.status) {
    throw conflict('This booking changed since you loaded it. Review the latest status before updating.', 'STALE_UPDATE');
  }
  if (!['CONFIRMED', 'IN_PROGRESS'].includes(b.status)) throw conflict('Updates can only be posted for confirmed or in-progress bookings');
  if (data.status) {
    if (me.role !== 'VENDOR') throw forbidden('Only the booked vendor can change service progress');
    if (NEXT_STATUS[b.status] !== data.status) throw conflict(`Cannot move from ${b.status} to ${data.status}`);
  }

  await prisma.$transaction(async (tx) => {
    if (data.status) {
      const { count } = await tx.booking.updateMany({
        where: { id: b.id, status: b.status },
        data: { status: data.status, ...(data.status === 'COMPLETED' ? { completedAt: new Date() } : {}) },
      });
      if (!count) throw conflict('This booking changed since you loaded it.', 'STALE_UPDATE');
    }
    await tx.bookingUpdate.create({ data: { bookingId: b.id, authorId: me.id, status: data.status, note: data.note } });
    const targets = [b.customerId, b.event.coordinatorId].filter((id) => id && id !== me.id) as string[];
    await notify(
      targets.map((userId) => ({
        userId,
        type: 'BOOKING_UPDATED' as const,
        title: data.status === 'COMPLETED' ? 'Service completed' : data.status === 'IN_PROGRESS' ? 'Service in progress' : 'Booking update',
        body: `${b.reference}: ${data.note}`,
        link: userId === b.customerId ? `/customer/bookings/${b.id}` : `/coordinator/events/${b.eventId}`,
      })),
      tx,
    );
  });
  if (data.status) await recomputeEventStatus(b.eventId);
  res.status(201).json({ ok: true });
});

// ─────────────── Review ───────────────
router.post('/bookings/:id/review', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  const b = await loadBookingForUser(String(req.params.id), me);
  if (b.status !== 'COMPLETED') throw conflict('Only completed services can be reviewed');
  const data = parse(
    z.object({ rating: z.coerce.number().int().min(1, 'Choose a rating').max(5), comment: z.string().trim().max(2000).optional() }),
    req.body,
  );
  const exists = await prisma.review.findUnique({ where: { bookingId: b.id } });
  if (exists) throw conflict('You have already reviewed this service');
  const review = await prisma.review.create({ data: { ...data, bookingId: b.id, vendorId: b.vendorId, customerId: me.id } });
  await refreshRating(b.vendorId);
  res.status(201).json({ review });
});

// ═════════════════════ Payments ═════════════════════
const paymentLimiter = rateLimit({
  windowMs: 10 * 60_000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many payment attempts. Please wait before trying again.' } },
});

router.post('/bookings/:id/payments', requireRole('CUSTOMER'), paymentLimiter, async (req, res) => {
  const me = currentUser(req);
  const b = await loadBookingForUser(String(req.params.id), me);
  const data = parse(
    z.object({
      method: z.enum(['UPI', 'CREDIT_CARD', 'DEBIT_CARD', 'NET_BANKING', 'WALLET'], { errorMap: () => ({ message: 'Choose a payment method' }) }),
      idempotencyKey: z.string().uuid('Invalid idempotency key'),
    }),
    req.body,
  );

  const sameKey = await prisma.payment.findUnique({ where: { idempotencyKey: data.idempotencyKey } });
  if (sameKey) {
    if (sameKey.bookingId !== b.id || sameKey.userId !== me.id) throw badRequest('Invalid idempotency key');
    return res.json({ payment: sameKey, reused: true });
  }
  const inFlight = await prisma.payment.findFirst({ where: { bookingId: b.id, status: { in: ['PROCESSING', 'PENDING'] } } });
  if (inFlight) return res.json({ payment: inFlight, reused: true });

  let amount: number;
  let kind: 'ADVANCE' | 'BALANCE' | 'FULL';
  if (b.status === 'PAYMENT_PENDING') {
    const quotation = await prisma.quotation.findUniqueOrThrow({ where: { id: b.quotationId }, select: { validUntil: true } });
    if (quotation.validUntil.getTime() < Date.now()) {
      throw conflict('The accepted offer has expired. Request an updated quotation before paying.', 'OFFER_EXPIRED');
    }
    if (await isVendorUnavailable(b.vendorId, b.serviceDate, prisma, b.id)) {
      throw conflict('The vendor is no longer available on this date. Contact your Coordinator for alternatives.', 'VENDOR_UNAVAILABLE');
    }
    amount = Number(b.advanceAmount);
    kind = round2(amount) >= round2(Number(b.totalAmount)) ? 'FULL' : 'ADVANCE';
  } else if (['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status)) {
    amount = round2(Number(b.totalAmount) - Number(b.amountPaid));
    if (amount <= 0) throw conflict('This booking is fully paid');
    kind = 'BALANCE';
  } else {
    throw conflict('Payments are not accepted for this booking');
  }

  const intent = await paymentProvider.createIntent({ amount, reference: b.reference });
  const payment = await prisma.payment.create({
    data: {
      transactionRef: randomReference('TXN', 12),
      bookingId: b.id,
      userId: me.id,
      amount,
      kind,
      method: data.method,
      idempotencyKey: data.idempotencyKey,
      provider: paymentProvider.name,
      providerRef: intent.providerRef,
      status: 'PROCESSING',
    },
  });
  res.status(201).json({ payment });
});

async function loadPaymentForUser(id: string, user: Express.AuthUser) {
  const payment = await prisma.payment.findUnique({
    where: { id },
    include: {
      booking: {
        select: {
          id: true,
          reference: true,
          status: true,
          totalAmount: true,
          amountPaid: true,
          serviceDate: true,
          customerId: true,
          event: { select: { id: true, title: true } },
          vendor: { select: { businessName: true } },
          serviceRequest: { select: { category: { select: { name: true } } } },
        },
      },
    },
  });
  if (!payment || (user.role !== 'ADMIN' && payment.userId !== user.id)) throw notFound('Payment');
  return payment;
}

router.get('/payments/:id', async (req, res) => {
  res.json({ payment: await loadPaymentForUser(String(req.params.id), currentUser(req)) });
});

async function settleSuccess(paymentId: string, tx: Tx) {
  const p = await tx.payment.findUniqueOrThrow({
    where: { id: paymentId },
    include: { booking: { include: { vendor: { select: { userId: true, businessName: true } }, event: true, serviceRequest: { include: { category: true } } } } },
  });
  const b = p.booking;
  const confirmNow = b.status === 'PAYMENT_PENDING';
  if (confirmNow && (await isVendorUnavailable(b.vendorId, b.serviceDate, tx, b.id))) {
    // Money captured but capacity is gone: keep booking unconfirmed and flag a refund instead of overbooking.
    await tx.booking.update({ where: { id: b.id }, data: { amountPaid: { increment: p.amount }, refundStatus: 'REQUESTED' } });
    return;
  }
  await tx.booking.update({
    where: { id: b.id },
    data: { amountPaid: { increment: p.amount }, ...(confirmNow ? { status: 'CONFIRMED', confirmedAt: new Date() } : {}) },
  });
  if (confirmNow) {
    await ensureConversation(
      {
        type: 'BOOKING',
        title: `${b.serviceRequest.category.name} · ${b.event.title} — ${b.vendor.businessName}`,
        bookingId: b.id,
        participantIds: [b.customerId, b.vendor.userId],
      },
      tx,
    );
    await tx.bookingUpdate.create({ data: { bookingId: b.id, authorId: p.userId, status: 'CONFIRMED', note: 'Payment verified. Service booking confirmed.' } });
  }
  await notify(
    [
      {
        userId: b.customerId,
        type: confirmNow ? 'BOOKING_CONFIRMED' : 'PAYMENT_UPDATE',
        title: confirmNow ? 'Service booking confirmed' : 'Payment received',
        body: confirmNow ? `Booking ${b.reference} with ${b.vendor.businessName} is confirmed.` : `Your payment for ${b.reference} was successful.`,
        link: `/customer/bookings/${b.id}`,
      },
      {
        userId: b.vendor.userId,
        type: confirmNow ? 'BOOKING_CONFIRMED' : 'PAYMENT_UPDATE',
        title: confirmNow ? 'New confirmed booking' : 'Balance payment received',
        body: `${b.reference} — ${b.serviceRequest.category.name} for "${b.event.title}".`,
        link: `/vendor/bookings/${b.id}`,
      },
      ...(b.event.coordinatorId && confirmNow
        ? [{ userId: b.event.coordinatorId, type: 'BOOKING_CONFIRMED' as const, title: 'Service booking confirmed', body: `${b.reference} — ${b.vendor.businessName}`, link: `/coordinator/events/${b.eventId}` }]
        : []),
    ],
    tx,
  );
}

/** Sandbox stand-in for the provider's hosted checkout + signed webhook. Disabled for real providers. */
router.post('/payments/:id/sandbox', requireRole('CUSTOMER'), async (req, res) => {
  const me = currentUser(req);
  if (paymentProvider.name !== 'sandbox') throw notFound('Route');
  const p = await loadPaymentForUser(String(req.params.id), me);
  const { outcome } = parse(
    z.object({ outcome: z.enum(['success', 'declined', 'bank_timeout', 'network', 'gateway_error', 'pending']) }),
    req.body,
  );
  if (p.status !== 'PROCESSING') return res.json({ payment: await loadPaymentForUser(p.id, me), alreadyProcessed: true });

  await prisma.$transaction(async (tx) => {
    const next = outcome === 'success' ? 'SUCCESSFUL' : outcome === 'pending' ? 'PENDING' : 'FAILED';
    const { count } = await tx.payment.updateMany({
      where: { id: p.id, status: 'PROCESSING' },
      data: {
        status: next,
        processedAt: next === 'PENDING' ? null : new Date(),
        failureReason: next === 'FAILED' ? SANDBOX_FAILURES[outcome as keyof typeof SANDBOX_FAILURES] : null,
      },
    });
    if (!count) return;
    if (next === 'SUCCESSFUL') await settleSuccess(p.id, tx);
    if (next === 'FAILED') {
      await notify({ userId: me.id, type: 'PAYMENT_UPDATE', title: 'Payment failed', body: `Payment for ${p.booking.reference} could not be completed.`, link: `/customer/payments/${p.id}` }, tx);
    }
  });
  if (outcome === 'success') await recomputeEventStatus(p.booking.event.id);
  res.json({ payment: await loadPaymentForUser(p.id, me) });
});

/** Re-check an uncertain (PENDING) payment with the provider instead of asking the customer to pay again. */
router.post('/payments/:id/verify', requireRole('CUSTOMER', 'ADMIN'), async (req, res) => {
  const me = currentUser(req);
  const p = await loadPaymentForUser(String(req.params.id), me);
  if (p.status !== 'PENDING') return res.json({ payment: p });
  const result = await paymentProvider.verify(p.providerRef ?? '');
  if (result !== 'PENDING') {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: p.id, status: 'PENDING' },
        data: { status: result, processedAt: new Date(), failureReason: result === 'FAILED' ? 'Payment could not be verified' : null },
      });
      if (count && result === 'SUCCESSFUL') await settleSuccess(p.id, tx);
    });
    if (result === 'SUCCESSFUL') await recomputeEventStatus(p.booking.event.id);
  }
  res.json({ payment: await loadPaymentForUser(p.id, me) });
});

export default router;
