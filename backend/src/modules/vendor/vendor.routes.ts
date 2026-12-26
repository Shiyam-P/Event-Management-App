import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { parse } from '../../middleware/validate';
import { authenticate, currentVendorId, requireRole } from '../../middleware/auth';
import { refreshStartingPrice } from './vendor.service';
import { notify } from '../../services/notify';

const router = Router();
router.use(authenticate, requireRole('VENDOR'));

const optionalText = (max: number) => z.string().trim().max(max).optional().nullable();
const urlOrPath = z.string().trim().max(500).refine((v) => /^(https?:\/\/|\/(uploads|images)\/)/.test(v), 'Invalid image URL');

const profileSchema = z.object({
  businessName: z.string().trim().min(2, 'Business name is required').max(120).optional(),
  tagline: optionalText(160),
  description: optionalText(4000),
  city: optionalText(80),
  serviceAreas: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  coverImageUrl: urlOrPath.optional().nullable(),
  portfolioUrls: z.array(urlOrPath).max(12).optional(),
  businessPhone: z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number').optional().nullable(),
  website: z.string().trim().url('Enter a valid URL').max(200).optional().nullable().or(z.literal('')),
  yearsInBusiness: z.coerce.number().int().min(0).max(100).optional().nullable(),
  maxGuestCapacity: z.coerce.number().int().min(1).max(100000).optional().nullable(),
  dailyCapacity: z.coerce.number().int().min(1).max(50).optional(),
  registrationNumber: optionalText(60),
  taxId: optionalText(30),
  serviceTerms: optionalText(4000),
  cancellationPolicy: optionalText(4000),
  setupRequirements: optionalText(4000),
  categoryIds: z.array(z.string()).max(10).optional(),
});

async function loadProfile(vendorId: string) {
  return prisma.vendorProfile.findUniqueOrThrow({
    where: { id: vendorId },
    include: { categories: { select: { id: true, name: true, slug: true, icon: true } } },
  });
}

router.get('/profile', async (req, res) => {
  res.json({ vendor: await loadProfile(currentVendorId(req)) });
});

router.patch('/profile', async (req, res) => {
  const vendorId = currentVendorId(req);
  const { categoryIds, website, ...data } = parse(profileSchema, req.body);
  if (categoryIds) {
    const valid = await prisma.category.count({ where: { id: { in: categoryIds }, isActive: true } });
    if (valid !== categoryIds.length) throw badRequest('One or more categories are invalid');
  }
  await prisma.vendorProfile.update({
    where: { id: vendorId },
    data: {
      ...data,
      website: website || null,
      ...(categoryIds ? { categories: { set: categoryIds.map((id) => ({ id })) } } : {}),
    },
  });
  res.json({ vendor: await loadProfile(vendorId) });
});

router.post('/profile/submit-verification', async (req, res) => {
  const vendorId = currentVendorId(req);
  const v = await loadProfile(vendorId);
  if (v.verificationStatus === 'PENDING') throw conflict('Your profile is already under review');
  if (v.verificationStatus === 'APPROVED') throw conflict('Your profile is already approved');
  if (v.verificationStatus === 'SUSPENDED') throw conflict('Suspended accounts cannot resubmit. Please contact support.');

  const missing: Record<string, string> = {};
  if (!v.description || v.description.length < 30) missing.description = 'Add a description of at least 30 characters';
  if (!v.city) missing.city = 'City is required';
  if (!v.categories.length) missing.categoryIds = 'Select at least one service category';
  if (!v.registrationNumber) missing.registrationNumber = 'Business registration number is required';
  if (!v.coverImageUrl) missing.coverImageUrl = 'Upload a cover image';
  if (Object.keys(missing).length) throw badRequest('Complete your profile before submitting for verification', { fields: missing });

  await prisma.vendorProfile.update({
    where: { id: vendorId },
    data: { verificationStatus: 'PENDING', submittedAt: new Date(), verificationNote: null },
  });
  const admins = await prisma.user.findMany({ where: { role: 'ADMIN', status: 'ACTIVE' }, select: { id: true } });
  await notify(
    admins.map((a) => ({
      userId: a.id,
      type: 'VENDOR_VERIFICATION' as const,
      title: 'Vendor awaiting approval',
      body: `${v.businessName} submitted their profile for verification.`,
      link: '/admin/vendors?status=PENDING',
    })),
  );
  res.json({ vendor: await loadProfile(vendorId) });
});

// ─────────────── Packages ───────────────
const packageSchema = z
  .object({
    categoryId: z.string().min(1, 'Category is required'),
    name: z.string().trim().min(3, 'Package name is required').max(120),
    description: optionalText(3000),
    price: z.coerce.number().positive('Price must be greater than 0').max(100_000_000),
    pricingBasis: z.enum(['PER_PLATE', 'PER_GUEST', 'PER_EVENT', 'PER_DAY', 'PER_HOUR']),
    minGuests: z.coerce.number().int().min(1).optional().nullable(),
    maxGuests: z.coerce.number().int().min(1).optional().nullable(),
    inclusions: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
    exclusions: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
    highlights: z.array(z.string().trim().min(1).max(200)).max(30).default([]),
    imageUrl: urlOrPath.optional().nullable(),
    isActive: z.boolean().default(true),
  })
  .refine((d) => !d.minGuests || !d.maxGuests || d.minGuests <= d.maxGuests, {
    path: ['maxGuests'],
    message: 'Maximum guests must be at least the minimum',
  });

async function assertVendorCategory(vendorId: string, categoryId: string) {
  const ok = await prisma.vendorProfile.count({ where: { id: vendorId, categories: { some: { id: categoryId } } } });
  if (!ok) throw badRequest('Add this category to your profile before creating packages for it', { fields: { categoryId: 'Category not in your profile' } });
}

router.get('/packages', async (req, res) => {
  const packages = await prisma.servicePackage.findMany({
    where: { vendorId: currentVendorId(req), deletedAt: null },
    include: { category: { select: { id: true, name: true, slug: true } }, _count: { select: { quotations: true } } },
    orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
  });
  res.json({ packages });
});

router.get('/packages/:id', async (req, res) => {
  const pkg = await prisma.servicePackage.findFirst({
    where: { id: String(req.params.id), vendorId: currentVendorId(req), deletedAt: null },
    include: { category: { select: { id: true, name: true, slug: true } } },
  });
  if (!pkg) throw notFound('Package');
  res.json({ package: pkg });
});

router.post('/packages', async (req, res) => {
  const vendorId = currentVendorId(req);
  const data = parse(packageSchema, req.body);
  await assertVendorCategory(vendorId, data.categoryId);
  const pkg = await prisma.servicePackage.create({ data: { ...data, vendorId } });
  await refreshStartingPrice(vendorId);
  res.status(201).json({ package: pkg });
});

router.patch('/packages/:id', async (req, res) => {
  const vendorId = currentVendorId(req);
  const existing = await prisma.servicePackage.findFirst({ where: { id: String(req.params.id), vendorId, deletedAt: null } });
  if (!existing) throw notFound('Package');
  const data = parse(packageSchema.innerType().partial(), req.body);
  if (data.categoryId) await assertVendorCategory(vendorId, data.categoryId);
  const pkg = await prisma.servicePackage.update({ where: { id: existing.id }, data });
  await refreshStartingPrice(vendorId);
  res.json({ package: pkg });
});

router.delete('/packages/:id', async (req, res) => {
  const vendorId = currentVendorId(req);
  const existing = await prisma.servicePackage.findFirst({ where: { id: String(req.params.id), vendorId, deletedAt: null } });
  if (!existing) throw notFound('Package');
  // Soft delete keeps quotation references intact.
  await prisma.servicePackage.update({ where: { id: existing.id }, data: { deletedAt: new Date(), isActive: false } });
  await refreshStartingPrice(vendorId);
  res.json({ ok: true });
});

// ─────────────── Availability ───────────────
router.get('/availability', async (req, res) => {
  const vendorId = currentVendorId(req);
  const today = new Date(new Date().toDateString());
  const [blocked, bookings, vendor] = await Promise.all([
    prisma.vendorAvailability.findMany({ where: { vendorId, date: { gte: today } }, orderBy: { date: 'asc' } }),
    prisma.booking.findMany({
      where: { vendorId, serviceDate: { gte: today }, status: { in: ['CONFIRMED', 'IN_PROGRESS', 'PAYMENT_PENDING'] } },
      select: { id: true, reference: true, serviceDate: true, status: true, event: { select: { title: true } } },
      orderBy: { serviceDate: 'asc' },
    }),
    prisma.vendorProfile.findUniqueOrThrow({ where: { id: vendorId }, select: { dailyCapacity: true } }),
  ]);
  res.json({ blocked, bookings, dailyCapacity: vendor.dailyCapacity });
});

router.post('/availability', async (req, res) => {
  const vendorId = currentVendorId(req);
  const data = parse(
    z.object({
      date: z.coerce.date({ errorMap: () => ({ message: 'Choose a valid date' }) }),
      reason: z.string().trim().max(200).optional(),
    }),
    req.body,
  );
  const day = new Date(Date.UTC(data.date.getUTCFullYear(), data.date.getUTCMonth(), data.date.getUTCDate()));
  if (day < new Date(new Date().toDateString())) throw badRequest('Date must be today or in the future', { fields: { date: 'Date must be in the future' } });
  const entry = await prisma.vendorAvailability.upsert({
    where: { vendorId_date: { vendorId, date: day } },
    update: { reason: data.reason },
    create: { vendorId, date: day, reason: data.reason },
  });
  res.status(201).json({ blocked: entry });
});

router.delete('/availability/:id', async (req, res) => {
  const { count } = await prisma.vendorAvailability.deleteMany({ where: { id: String(req.params.id), vendorId: currentVendorId(req) } });
  if (!count) throw notFound('Blocked date');
  res.json({ ok: true });
});

// ─────────────── Dashboard / analytics / financials ───────────────
router.get('/dashboard', async (req, res) => {
  const vendorId = currentVendorId(req);
  const now = new Date();
  const [pendingInvitations, submittedQuotations, upcomingBookings, completedServices, recent, profile] = await Promise.all([
    prisma.invitation.count({ where: { vendorId, status: 'PENDING', serviceRequest: { status: { notIn: ['ACCEPTED', 'CANCELLED', 'CLOSED'] } } } }),
    prisma.quotation.count({ where: { vendorId, status: { in: ['SUBMITTED', 'SHARED'] } } }),
    prisma.booking.count({ where: { vendorId, status: { in: ['CONFIRMED', 'IN_PROGRESS'] }, serviceDate: { gte: now } } }),
    prisma.booking.count({ where: { vendorId, status: 'COMPLETED' } }),
    prisma.booking.findMany({
      where: { vendorId },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        reference: true,
        status: true,
        totalAmount: true,
        servicePrice: true,
        serviceDate: true,
        customer: { select: { fullName: true } },
        event: { select: { title: true } },
        serviceRequest: { select: { category: { select: { name: true } } } },
      },
    }),
    prisma.vendorProfile.findUniqueOrThrow({
      where: { id: vendorId },
      select: { businessName: true, verificationStatus: true, verificationNote: true, slug: true },
    }),
  ]);
  res.json({ kpis: { pendingInvitations, submittedQuotations, upcomingBookings, completedServices }, recent, profile });
});

router.get('/analytics', async (req, res) => {
  const vendorId = currentVendorId(req);
  const [invitations, quotationGroups, bookings, refunds] = await Promise.all([
    prisma.invitation.count({ where: { vendorId } }),
    prisma.quotation.groupBy({ by: ['status'], where: { vendorId }, _count: true }),
    prisma.booking.findMany({
      where: { vendorId },
      select: { status: true, servicePrice: true, platformFee: true, createdAt: true, refundAmount: true },
    }),
    prisma.payment.aggregate({ where: { booking: { vendorId }, status: 'REFUNDED' }, _sum: { amount: true } }),
  ]);
  const q = Object.fromEntries(quotationGroups.map((g) => [g.status, g._count])) as Record<string, number>;
  const submitted = ['SUBMITTED', 'SHARED', 'ACCEPTED', 'NOT_SELECTED', 'WITHDRAWN'].reduce((s, k) => s + (q[k] ?? 0), 0);
  const accepted = q.ACCEPTED ?? 0;
  const live = bookings.filter((b) => b.status !== 'CANCELLED' && b.status !== 'PAYMENT_PENDING');

  const months: { month: string; bookings: number; value: number }[] = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = d.toLocaleString('en-US', { month: 'short', year: '2-digit' });
    const inMonth = live.filter((b) => b.createdAt.getFullYear() === d.getFullYear() && b.createdAt.getMonth() === d.getMonth());
    months.push({ month: key, bookings: inMonth.length, value: inMonth.reduce((s, b) => s + Number(b.servicePrice), 0) });
  }

  res.json({
    invitations,
    quotationsSubmitted: submitted,
    quotationsAccepted: accepted,
    acceptanceRate: submitted ? Math.round((accepted / submitted) * 100) : 0,
    confirmedBookings: live.filter((b) => b.status === 'CONFIRMED' || b.status === 'IN_PROGRESS').length,
    completedBookings: live.filter((b) => b.status === 'COMPLETED').length,
    cancelledBookings: bookings.filter((b) => b.status === 'CANCELLED').length,
    grossServiceValue: live.reduce((s, b) => s + Number(b.servicePrice), 0),
    refundedAmount: Number(refunds._sum.amount ?? 0),
    monthly: months,
  });
});

router.get('/financials', async (req, res) => {
  const vendorId = currentVendorId(req);
  const [payments, bookings] = await Promise.all([
    prisma.payment.findMany({
      where: { booking: { vendorId } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        transactionRef: true,
        amount: true,
        method: true,
        kind: true,
        status: true,
        createdAt: true,
        booking: { select: { id: true, reference: true, event: { select: { title: true } } } },
      },
    }),
    prisma.booking.findMany({
      where: { vendorId, status: { not: 'CANCELLED' } },
      select: { servicePrice: true, totalAmount: true, amountPaid: true, status: true },
    }),
  ]);
  const received = payments.filter((p) => p.status === 'SUCCESSFUL').reduce((s, p) => s + Number(p.amount), 0);
  const refunded = payments.filter((p) => p.status === 'REFUNDED').reduce((s, p) => s + Number(p.amount), 0);
  res.json({
    summary: {
      agreedServiceValue: bookings.reduce((s, b) => s + Number(b.servicePrice), 0),
      paymentsReceived: received,
      refunded,
      outstanding: bookings
        .filter((b) => b.status !== 'PAYMENT_PENDING')
        .reduce((s, b) => s + Math.max(0, Number(b.totalAmount) - Number(b.amountPaid)), 0),
    },
    payments,
  });
});

export default router;
