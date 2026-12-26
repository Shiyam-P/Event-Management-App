import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { maskEmail, maskPhone, round2, slugify } from '../../lib/mask';
import { hashPassword } from '../../lib/security';
import { parse } from '../../middleware/validate';
import { authenticate, currentUser, requireRole } from '../../middleware/auth';
import { pageMeta, paginate, paginationSchema } from '../../lib/pagination';
import { audit } from '../../services/audit';
import { notify } from '../../services/notify';
import { getSettings } from '../../services/settings';
import { assignCoordinator } from '../events/events.service';
import { swapEventCoordinator } from '../../services/conversations';

const router = Router();
router.use(authenticate, requireRole('ADMIN'));

// ─────────────── Dashboard ───────────────
router.get('/dashboard', async (_req, res) => {
  const sixMonthsAgo = new Date(new Date().getFullYear(), new Date().getMonth() - 5, 1);
  const [usersByRole, vendorsPending, assignedEvents, unassignedEvents, serviceRequests, bookingsByStatus, bookings, paymentsByStatus, invitationsByStatus, openReports] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], where: { status: { not: 'DELETED' } }, _count: true }),
      prisma.vendorProfile.count({ where: { verificationStatus: 'PENDING' } }),
      prisma.event.count({ where: { coordinatorId: { not: null }, status: { notIn: ['DRAFT', 'CANCELLED', 'COMPLETED'] } } }),
      prisma.event.count({ where: { coordinatorId: null, status: { notIn: ['DRAFT', 'CANCELLED', 'COMPLETED'] } } }),
      prisma.serviceRequest.count(),
      prisma.booking.groupBy({ by: ['status'], _count: true }),
      prisma.booking.findMany({
        where: { createdAt: { gte: sixMonthsAgo } },
        select: { createdAt: true, status: true, servicePrice: true, platformFee: true },
      }),
      prisma.payment.groupBy({ by: ['status'], _count: true }),
      prisma.invitation.groupBy({ by: ['status'], _count: true }),
      prisma.report.count({ where: { status: { in: ['OPEN', 'UNDER_REVIEW'] } } }),
    ]);

  const [gsv, revenue] = await Promise.all([
    prisma.booking.aggregate({ where: { status: { in: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] } }, _sum: { servicePrice: true } }),
    prisma.booking.aggregate({ where: { status: { in: ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'] } }, _sum: { platformFee: true } }),
  ]);

  const monthly = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1);
    const rows = bookings.filter((b) => b.createdAt.getFullYear() === d.getFullYear() && b.createdAt.getMonth() === d.getMonth());
    const live = rows.filter((b) => ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status));
    monthly.push({
      month: d.toLocaleString('en-US', { month: 'short', year: '2-digit' }),
      bookings: rows.length,
      revenue: round2(live.reduce((s, b) => s + Number(b.platformFee), 0)),
    });
  }
  const payments = Object.fromEntries(paymentsByStatus.map((p) => [p.status, p._count])) as Record<string, number>;
  const settled = (payments.SUCCESSFUL ?? 0) + (payments.REFUNDED ?? 0) + (payments.FAILED ?? 0);

  res.json({
    kpis: {
      usersByRole: Object.fromEntries(usersByRole.map((u) => [u.role, u._count])),
      vendorsPending,
      assignedEvents,
      unassignedEvents,
      serviceRequests,
      serviceBookings: bookingsByStatus.reduce((s, b) => s + b._count, 0),
      grossServiceValue: Number(gsv._sum.servicePrice ?? 0),
      platformRevenue: Number(revenue._sum.platformFee ?? 0),
      paymentSuccessRate: settled ? Math.round((((payments.SUCCESSFUL ?? 0) + (payments.REFUNDED ?? 0)) / settled) * 100) : null,
      openReports,
    },
    charts: {
      monthly,
      bookingsByStatus: Object.fromEntries(bookingsByStatus.map((b) => [b.status, b._count])),
      paymentsByStatus: payments,
      vendorResponse: Object.fromEntries(invitationsByStatus.map((i) => [i.status, i._count])),
    },
  });
});

// ─────────────── Users ───────────────
const userListSchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  role: z.enum(['CUSTOMER', 'VENDOR', 'COORDINATOR', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED', 'DELETED']).optional(),
});

router.get('/users', async (req, res) => {
  const f = parse(userListSchema, req.query);
  const where: Prisma.UserWhereInput = {
    role: f.role,
    status: f.status ?? { not: 'DELETED' },
    ...(f.q ? { OR: [{ fullName: { contains: f.q, mode: 'insensitive' } }, { email: { contains: f.q, mode: 'insensitive' } }] } : {}),
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paginate(f.page, f.limit),
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        status: true,
        createdAt: true,
        lastLoginAt: true,
        _count: { select: { customerBookings: true, coordinatedEvents: true } },
        vendorProfile: { select: { id: true, _count: { select: { bookings: true } } } },
      },
    }),
  ]);
  res.json({
    users: users.map(({ _count, vendorProfile, ...u }) => ({
      ...u,
      email: maskEmail(u.email),
      phone: maskPhone(u.phone),
      bookings: u.role === 'VENDOR' ? (vendorProfile?._count.bookings ?? 0) : _count.customerBookings,
      assignedEvents: _count.coordinatedEvents,
    })),
    meta: pageMeta(total, f.page, f.limit),
  });
});

router.get('/users/:id', async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: String(req.params.id) },
    select: {
      id: true,
      fullName: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      createdAt: true,
      lastLoginAt: true,
      vendorProfile: { select: { id: true, businessName: true, verificationStatus: true } },
      customerEvents: { select: { id: true, title: true, status: true, startAt: true }, orderBy: { createdAt: 'desc' }, take: 10 },
      customerBookings: { select: { id: true, reference: true, status: true, totalAmount: true }, orderBy: { createdAt: 'desc' }, take: 10 },
      coordinatedEvents: { select: { id: true, title: true, status: true, startAt: true }, orderBy: { startAt: 'asc' }, take: 10 },
    },
  });
  if (!user) throw notFound('User');
  res.json({ user: { ...user, email: maskEmail(user.email), phone: maskPhone(user.phone) } });
});

router.get('/users/:id/contact', async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: String(req.params.id) }, select: { id: true, email: true, phone: true } });
  if (!user) throw notFound('User');
  await audit(req, 'user.contact_revealed', 'User', user.id);
  res.json({ email: user.email, phone: user.phone });
});

const createStaffSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional(),
  role: z.enum(['COORDINATOR', 'ADMIN']),
  password: z.string().min(8, 'Password must contain at least 8 characters').max(128),
});

router.post('/users', async (req, res) => {
  const data = parse(createStaffSchema, req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) throw conflict('An account with this email already exists');
  const user = await prisma.user.create({
    data: { fullName: data.fullName, email: data.email, phone: data.phone, role: data.role, passwordHash: await hashPassword(data.password) },
    select: { id: true, fullName: true, email: true, role: true, status: true, createdAt: true },
  });
  await audit(req, 'user.created', 'User', user.id, { role: data.role });
  res.status(201).json({ user });
});

router.patch('/users/:id/status', async (req, res) => {
  const me = currentUser(req);
  const id = String(req.params.id);
  if (id === me.id) throw badRequest('You cannot change your own account status');
  const { status, reason } = parse(
    z.object({ status: z.enum(['ACTIVE', 'SUSPENDED']), reason: z.string().trim().max(500).optional() }),
    req.body,
  );
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.status === 'DELETED') throw notFound('User');
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { status } }),
    ...(status === 'SUSPENDED' ? [prisma.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } })] : []),
  ]);
  await audit(req, status === 'SUSPENDED' ? 'user.suspended' : 'user.activated', 'User', id, { reason });
  res.json({ ok: true });
});

router.delete('/users/:id', async (req, res) => {
  const me = currentUser(req);
  const id = String(req.params.id);
  if (id === me.id) throw badRequest('You cannot delete your own account here');
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target || target.status === 'DELETED') throw notFound('User');
  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: { status: 'DELETED', email: `deleted-${id}@deleted.eventhub`, phone: null, fullName: 'Deleted user' },
    }),
    prisma.session.updateMany({ where: { userId: id }, data: { revokedAt: new Date() } }),
  ]);
  await audit(req, 'user.deleted', 'User', id, { email: maskEmail(target.email) });
  res.json({ ok: true });
});

router.get('/coordinators', async (_req, res) => {
  const coordinators = await prisma.user.findMany({
    where: { role: 'COORDINATOR', status: 'ACTIVE' },
    select: {
      id: true,
      fullName: true,
      _count: { select: { coordinatedEvents: { where: { status: { in: ['PLANNING', 'PARTIALLY_CONFIRMED', 'CONFIRMED'] } } } } },
    },
    orderBy: { fullName: 'asc' },
  });
  res.json({ coordinators: coordinators.map((c) => ({ id: c.id, fullName: c.fullName, activeEvents: c._count.coordinatedEvents })) });
});

// ─────────────── Vendors ───────────────
router.get('/vendors', async (req, res) => {
  const f = parse(
    paginationSchema.extend({
      q: z.string().trim().max(100).optional(),
      status: z.enum(['NOT_STARTED', 'PENDING', 'APPROVED', 'REJECTED', 'NEEDS_CHANGES', 'SUSPENDED']).optional(),
    }),
    req.query,
  );
  const where: Prisma.VendorProfileWhereInput = {
    verificationStatus: f.status,
    user: { status: { not: 'DELETED' } },
    ...(f.q ? { OR: [{ businessName: { contains: f.q, mode: 'insensitive' } }, { city: { contains: f.q, mode: 'insensitive' } }] } : {}),
  };
  const [total, vendors] = await Promise.all([
    prisma.vendorProfile.count({ where }),
    prisma.vendorProfile.findMany({
      where,
      orderBy: [{ submittedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
      ...paginate(f.page, f.limit),
      select: {
        id: true,
        slug: true,
        businessName: true,
        city: true,
        verificationStatus: true,
        isFeatured: true,
        submittedAt: true,
        createdAt: true,
        categories: { select: { name: true } },
        user: { select: { id: true, email: true, status: true } },
        _count: { select: { bookings: true, packages: { where: { deletedAt: null } } } },
      },
    }),
  ]);
  res.json({
    vendors: vendors.map((v) => ({ ...v, user: { ...v.user, email: maskEmail(v.user.email) } })),
    meta: pageMeta(total, f.page, f.limit),
  });
});

router.get('/vendors/:id', async (req, res) => {
  const vendor = await prisma.vendorProfile.findUnique({
    where: { id: String(req.params.id) },
    include: {
      categories: { select: { id: true, name: true } },
      packages: { where: { deletedAt: null }, select: { id: true, name: true, price: true, pricingBasis: true, isActive: true, category: { select: { name: true } } } },
      user: { select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true } },
      _count: { select: { bookings: true, reviews: true } },
    },
  });
  if (!vendor) throw notFound('Vendor');
  const reports = await prisma.report.count({ where: { targetType: 'VENDOR', targetId: vendor.id } });
  res.json({
    vendor: { ...vendor, user: { ...vendor.user, email: maskEmail(vendor.user.email), phone: maskPhone(vendor.user.phone) }, reports },
  });
});

const verificationActions = {
  approve: 'APPROVED',
  reject: 'REJECTED',
  request_changes: 'NEEDS_CHANGES',
  suspend: 'SUSPENDED',
} as const;

router.post('/vendors/:id/verification', async (req, res) => {
  const data = parse(
    z
      .object({ action: z.enum(['approve', 'reject', 'request_changes', 'suspend']), note: z.string().trim().max(1000).optional() })
      .refine((d) => d.action === 'approve' || (d.note && d.note.length >= 5), { path: ['note'], message: 'Give the vendor a clear reason (at least 5 characters)' }),
    req.body,
  );
  const vendor = await prisma.vendorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!vendor) throw notFound('Vendor');
  const status = verificationActions[data.action];
  await prisma.vendorProfile.update({
    where: { id: vendor.id },
    data: {
      verificationStatus: status,
      verificationNote: data.action === 'approve' ? null : data.note,
      ...(status === 'APPROVED' ? { approvedAt: new Date() } : {}),
      ...(status !== 'APPROVED' ? { isFeatured: false } : {}),
    },
  });
  const messages = {
    APPROVED: 'Your vendor profile is approved. You can now receive invitations and submit quotations.',
    REJECTED: `Your vendor registration was rejected. Reason: ${data.note}`,
    NEEDS_CHANGES: `Changes requested on your vendor profile: ${data.note}`,
    SUSPENDED: `Your vendor account has been suspended. Reason: ${data.note}`,
  } as const;
  await notify({ userId: vendor.userId, type: 'VENDOR_VERIFICATION', title: 'Verification update', body: messages[status], link: '/vendor/onboarding' });
  await audit(req, `vendor.${data.action}`, 'VendorProfile', vendor.id, { note: data.note });
  res.json({ ok: true, status });
});

router.patch('/vendors/:id/featured', async (req, res) => {
  const { isFeatured } = parse(z.object({ isFeatured: z.boolean() }), req.body);
  const vendor = await prisma.vendorProfile.findUnique({ where: { id: String(req.params.id) } });
  if (!vendor) throw notFound('Vendor');
  if (isFeatured && vendor.verificationStatus !== 'APPROVED') throw badRequest('Only approved vendors can be featured');
  await prisma.vendorProfile.update({ where: { id: vendor.id }, data: { isFeatured } });
  await audit(req, 'vendor.featured', 'VendorProfile', vendor.id, { isFeatured });
  res.json({ ok: true });
});

// ─────────────── Categories ───────────────
const categorySchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(60),
  description: z.string().trim().max(300).optional().nullable(),
  icon: z.string().trim().regex(/^[a-z0-9_]+$/, 'Use a Material Symbols icon name').max(40).default('category'),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

router.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    include: { _count: { select: { vendors: true, serviceRequests: true, packages: true } } },
  });
  res.json({ categories });
});

router.post('/categories', async (req, res) => {
  const data = parse(categorySchema, req.body);
  const category = await prisma.category.create({ data: { ...data, slug: slugify(data.name) } });
  await audit(req, 'category.created', 'Category', category.id, { name: data.name });
  res.status(201).json({ category });
});

router.patch('/categories/:id', async (req, res) => {
  const data = parse(categorySchema.partial(), req.body);
  const category = await prisma.category.update({
    where: { id: String(req.params.id) },
    data: { ...data, ...(data.name ? { slug: slugify(data.name) } : {}) },
  });
  await audit(req, 'category.updated', 'Category', category.id, data);
  res.json({ category });
});

router.delete('/categories/:id', async (req, res) => {
  const id = String(req.params.id);
  const usage = await prisma.category.findUnique({
    where: { id },
    include: { _count: { select: { vendors: true, serviceRequests: true, packages: true } } },
  });
  if (!usage) throw notFound('Category');
  const used = usage._count.vendors + usage._count.serviceRequests + usage._count.packages;
  if (used > 0) {
    await prisma.category.update({ where: { id }, data: { isActive: false } });
    await audit(req, 'category.deactivated', 'Category', id);
    return res.json({ ok: true, deactivated: true });
  }
  await prisma.category.delete({ where: { id } });
  await audit(req, 'category.deleted', 'Category', id);
  res.json({ ok: true, deleted: true });
});

// ─────────────── Events: coordinator assignment ───────────────
router.post('/events/:id/assign', async (req, res) => {
  const { coordinatorId } = parse(z.object({ coordinatorId: z.string().min(1, 'Choose a coordinator') }), req.body);
  const event = await prisma.event.findUnique({ where: { id: String(req.params.id) } });
  if (!event) throw notFound('Event');
  if (['DRAFT', 'CANCELLED', 'COMPLETED'].includes(event.status)) throw conflict('Coordinators can only be assigned to active events');
  const coordinator = await prisma.user.findFirst({ where: { id: coordinatorId, role: 'COORDINATOR', status: 'ACTIVE' } });
  if (!coordinator) throw badRequest('Coordinator not found or inactive');
  if (event.coordinatorId === coordinatorId) return res.json({ ok: true });

  await prisma.$transaction(async (tx) => {
    await swapEventCoordinator(event.id, event.coordinatorId, coordinatorId, tx);
    await assignCoordinator(event.id, coordinatorId, tx);
  });
  await audit(req, event.coordinatorId ? 'event.coordinator_reassigned' : 'event.coordinator_assigned', 'Event', event.id, {
    from: event.coordinatorId,
    to: coordinatorId,
  });
  res.json({ ok: true });
});

// ─────────────── Refunds ───────────────
router.post('/bookings/:id/refund', async (req, res) => {
  const data = parse(
    z
      .object({ action: z.enum(['approve', 'reject']), amount: z.coerce.number().positive().optional(), note: z.string().trim().max(500).optional() })
      .refine((d) => d.action === 'approve' || (d.note && d.note.length >= 5), { path: ['note'], message: 'Explain why the refund is not eligible' }),
    req.body,
  );
  const booking = await prisma.booking.findUnique({
    where: { id: String(req.params.id) },
    include: { payments: { where: { status: 'SUCCESSFUL' } } },
  });
  if (!booking) throw notFound('Booking');
  if (booking.status !== 'CANCELLED') throw conflict('Refunds can only be processed for cancelled bookings');
  if (!['REQUESTED', 'FAILED', 'PROCESSING'].includes(booking.refundStatus)) throw conflict('There is no pending refund for this booking');

  if (data.action === 'reject') {
    await prisma.booking.update({ where: { id: booking.id }, data: { refundStatus: 'NOT_ELIGIBLE' } });
    await notify({ userId: booking.customerId, type: 'REFUND_UPDATE', title: 'Refund not eligible', body: `Refund for ${booking.reference}: ${data.note}`, link: `/customer/bookings/${booking.id}` });
    await audit(req, 'refund.rejected', 'Booking', booking.id, { note: data.note });
    return res.json({ ok: true });
  }

  const paid = round2(booking.payments.reduce((s, p) => s + Number(p.amount), 0));
  const amount = round2(data.amount ?? paid);
  if (amount > paid) throw badRequest(`Refund cannot exceed the amount paid (${paid})`);
  await prisma.$transaction([
    prisma.payment.updateMany({ where: { bookingId: booking.id, status: 'SUCCESSFUL' }, data: { status: 'REFUNDED', refundedAt: new Date() } }),
    prisma.booking.update({ where: { id: booking.id }, data: { refundStatus: 'COMPLETED', refundAmount: amount } }),
  ]);
  await notify({
    userId: booking.customerId,
    type: 'REFUND_UPDATE',
    title: 'Refund processed',
    body: `A refund of ₹${amount.toLocaleString('en-IN')} for ${booking.reference} has been processed.`,
    link: `/customer/bookings/${booking.id}`,
  });
  await audit(req, 'refund.approved', 'Booking', booking.id, { amount, note: data.note });
  res.json({ ok: true, amount });
});

// ─────────────── Payments ───────────────
router.get('/payments', async (req, res) => {
  const f = parse(
    paginationSchema.extend({
      q: z.string().trim().max(100).optional(),
      status: z.enum(['PROCESSING', 'PENDING', 'SUCCESSFUL', 'FAILED', 'REFUNDED']).optional(),
    }),
    req.query,
  );
  const where: Prisma.PaymentWhereInput = {
    status: f.status,
    ...(f.q
      ? { OR: [{ transactionRef: { contains: f.q, mode: 'insensitive' } }, { booking: { reference: { contains: f.q, mode: 'insensitive' } } }] }
      : {}),
  };
  const [total, payments, sums] = await Promise.all([
    prisma.payment.count({ where }),
    prisma.payment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paginate(f.page, f.limit),
      select: {
        id: true,
        transactionRef: true,
        amount: true,
        method: true,
        kind: true,
        status: true,
        failureReason: true,
        createdAt: true,
        user: { select: { fullName: true } },
        booking: { select: { id: true, reference: true } },
      },
    }),
    prisma.payment.groupBy({ by: ['status'], _sum: { amount: true }, _count: true }),
  ]);
  res.json({ payments, totals: sums.map((s) => ({ status: s.status, count: s._count, amount: Number(s._sum.amount ?? 0) })), meta: pageMeta(total, f.page, f.limit) });
});

// ─────────────── Reports / disputes ───────────────
router.get('/reports', async (req, res) => {
  const f = parse(
    paginationSchema.extend({
      status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']).optional(),
      kind: z.enum(['REPORT', 'ISSUE', 'DISPUTE']).optional(),
    }),
    req.query,
  );
  const where = { status: f.status, kind: f.kind };
  const [total, reports] = await Promise.all([
    prisma.report.count({ where }),
    prisma.report.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      ...paginate(f.page, f.limit),
      include: { reporter: { select: { fullName: true, role: true } }, assignee: { select: { fullName: true } } },
    }),
  ]);
  res.json({ reports, meta: pageMeta(total, f.page, f.limit) });
});

router.patch('/reports/:id', async (req, res) => {
  const me = currentUser(req);
  const data = parse(
    z.object({ status: z.enum(['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'DISMISSED']), resolution: z.string().trim().max(1000).optional() }),
    req.body,
  );
  const report = await prisma.report.update({
    where: { id: String(req.params.id) },
    data: {
      status: data.status,
      resolution: data.resolution,
      assigneeId: me.id,
      resolvedAt: ['RESOLVED', 'DISMISSED'].includes(data.status) ? new Date() : null,
    },
  });
  if (['RESOLVED', 'DISMISSED'].includes(data.status)) {
    await notify({
      userId: report.reporterId,
      type: 'REPORT_UPDATE',
      title: `Report ${data.status.toLowerCase()}`,
      body: data.resolution || `Your report "${report.reason}" has been ${data.status.toLowerCase()}.`,
    });
  }
  await audit(req, `report.${data.status.toLowerCase()}`, 'Report', report.id, { resolution: data.resolution });
  res.json({ report });
});

// ─────────────── Audit log ───────────────
router.get('/audit-logs', async (req, res) => {
  const f = parse(paginationSchema.extend({ action: z.string().trim().max(60).optional() }), req.query);
  const where: Prisma.AuditLogWhereInput = f.action ? { action: { contains: f.action, mode: 'insensitive' } } : {};
  const [total, logs] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, ...paginate(f.page, f.limit), include: { actor: { select: { fullName: true, role: true } } } }),
  ]);
  res.json({ logs, meta: pageMeta(total, f.page, f.limit) });
});

// ─────────────── Settings ───────────────
router.get('/settings', async (_req, res) => {
  res.json({ settings: await getSettings() });
});

router.patch('/settings', async (req, res) => {
  const data = parse(
    z.object({
      platformFeePercent: z.coerce.number().min(0).max(50).optional(),
      taxPercent: z.coerce.number().min(0).max(50).optional(),
      supportEmail: z.string().trim().email('Enter a valid email address').optional(),
      quotationValidDays: z.coerce.number().int().min(1).max(90).optional(),
    }),
    req.body,
  );
  await getSettings();
  const settings = await prisma.platformSettings.update({ where: { id: 1 }, data });
  await audit(req, 'settings.updated', 'PlatformSettings', '1', data);
  res.json({ settings });
});

export default router;
