import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { notFound } from '../../lib/errors';
import { parse } from '../../middleware/validate';
import { optionalAuth } from '../../middleware/auth';
import { pageMeta, paginate, paginationSchema } from '../../lib/pagination';
import { getSettings } from '../../services/settings';

const router = Router();

export const vendorCardSelect = {
  id: true,
  slug: true,
  businessName: true,
  tagline: true,
  coverImageUrl: true,
  city: true,
  serviceAreas: true,
  maxGuestCapacity: true,
  startingPrice: true,
  startingPriceBasis: true,
  verificationStatus: true,
  ratingAvg: true,
  ratingCount: true,
  isFeatured: true,
  categories: { select: { id: true, name: true, slug: true }, orderBy: { sortOrder: 'asc' } },
} satisfies Prisma.VendorProfileSelect;

type VendorCardRow = Prisma.VendorProfileGetPayload<{ select: typeof vendorCardSelect }>;

async function withFavorites(rows: VendorCardRow[], userId?: string) {
  let favs = new Set<string>();
  if (userId && rows.length) {
    const list = await prisma.favorite.findMany({
      where: { userId, vendorId: { in: rows.map((r) => r.id) } },
      select: { vendorId: true },
    });
    favs = new Set(list.map((f) => f.vendorId));
  }
  return rows.map((r) => ({ ...r, verified: r.verificationStatus === 'APPROVED', isFavorite: favs.has(r.id) }));
}

const publicVendorWhere: Prisma.VendorProfileWhereInput = {
  verificationStatus: 'APPROVED',
  user: { status: 'ACTIVE' },
};

router.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      icon: true,
      _count: { select: { vendors: { where: publicVendorWhere } } },
    },
  });
  res.json({ categories: categories.map(({ _count, ...c }) => ({ ...c, vendorCount: _count.vendors })) });
});

router.get('/settings/public', async (_req, res) => {
  const s = await getSettings();
  res.json({ platformFeePercent: s.platformFeePercent, taxPercent: s.taxPercent, supportEmail: s.supportEmail });
});

const listSchema = paginationSchema.extend({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  city: z.string().trim().max(60).optional(),
  date: z.coerce.date().optional(),
  guests: z.coerce.number().int().positive().optional(),
  maxPrice: z.coerce.number().positive().optional(),
  sort: z.enum(['recommended', 'price_asc', 'price_desc', 'rating']).default('recommended'),
});

router.get('/vendors', optionalAuth, async (req, res) => {
  const f = parse(listSchema, req.query);
  const and: Prisma.VendorProfileWhereInput[] = [publicVendorWhere];

  if (f.q) {
    and.push({
      OR: [
        { businessName: { contains: f.q, mode: 'insensitive' } },
        { tagline: { contains: f.q, mode: 'insensitive' } },
        { description: { contains: f.q, mode: 'insensitive' } },
        { city: { contains: f.q, mode: 'insensitive' } },
        { categories: { some: { name: { contains: f.q, mode: 'insensitive' } } } },
        { packages: { some: { isActive: true, deletedAt: null, name: { contains: f.q, mode: 'insensitive' } } } },
      ],
    });
  }
  if (f.category && f.category !== 'all') and.push({ categories: { some: { slug: f.category } } });
  if (f.city) {
    const titled = f.city.replace(/\b\w/g, (c) => c.toUpperCase());
    and.push({ OR: [{ city: { contains: f.city, mode: 'insensitive' } }, { serviceAreas: { hasSome: [f.city, titled] } }] });
  }
  if (f.date) and.push({ blockedDates: { none: { date: f.date } } });
  if (f.guests) and.push({ OR: [{ maxGuestCapacity: null }, { maxGuestCapacity: { gte: f.guests } }] });
  if (f.maxPrice) and.push({ startingPrice: { lte: f.maxPrice } });

  const orderBy: Prisma.VendorProfileOrderByWithRelationInput[] =
    f.sort === 'price_asc'
      ? [{ startingPrice: { sort: 'asc', nulls: 'last' } }]
      : f.sort === 'price_desc'
        ? [{ startingPrice: { sort: 'desc', nulls: 'last' } }]
        : f.sort === 'rating'
          ? [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }]
          : [{ isFeatured: 'desc' }, { ratingAvg: 'desc' }, { createdAt: 'asc' }];

  const where = { AND: and };
  const [total, rows] = await Promise.all([
    prisma.vendorProfile.count({ where }),
    prisma.vendorProfile.findMany({ where, select: vendorCardSelect, orderBy, ...paginate(f.page, f.limit) }),
  ]);

  res.json({ vendors: await withFavorites(rows, req.user?.id), meta: pageMeta(total, f.page, f.limit) });
});

router.get('/vendors/featured', optionalAuth, async (req, res) => {
  const rows = await prisma.vendorProfile.findMany({
    where: publicVendorWhere,
    select: vendorCardSelect,
    orderBy: [{ isFeatured: 'desc' }, { ratingAvg: 'desc' }, { createdAt: 'asc' }],
    take: 6,
  });
  res.json({ vendors: await withFavorites(rows, req.user?.id) });
});

router.get('/vendors/:slug', optionalAuth, async (req, res) => {
  const vendor = await prisma.vendorProfile.findUnique({
    where: { slug: String(req.params.slug) },
    include: {
      user: { select: { id: true, status: true } },
      categories: { select: { id: true, name: true, slug: true, icon: true }, orderBy: { sortOrder: 'asc' } },
      packages: {
        where: { isActive: true, deletedAt: null },
        include: { category: { select: { id: true, name: true, slug: true } } },
        orderBy: { price: 'asc' },
      },
      blockedDates: {
        where: { date: { gte: new Date(new Date().toDateString()) } },
        select: { date: true },
        orderBy: { date: 'asc' },
        take: 120,
      },
      reviews: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, rating: true, comment: true, createdAt: true, customer: { select: { fullName: true } } },
      },
    },
  });

  const isOwner = req.user?.vendorId === vendor?.id;
  const isPublic = vendor?.verificationStatus === 'APPROVED' && vendor.user.status === 'ACTIVE';
  if (!vendor || (!isPublic && !isOwner && req.user?.role !== 'ADMIN')) throw notFound('Vendor');

  const isFavorite = req.user
    ? !!(await prisma.favorite.findUnique({ where: { userId_vendorId: { userId: req.user.id, vendorId: vendor.id } } }))
    : false;

  // Contact details stay off the public profile; they are revealed on confirmed bookings only.
  const { user, registrationNumber, taxId, verificationNote, businessPhone, website, ...publicFields } = vendor;
  void user; void registrationNumber; void taxId; void verificationNote; void businessPhone; void website;

  res.json({
    vendor: {
      ...publicFields,
      verified: vendor.verificationStatus === 'APPROVED',
      isFavorite,
      isPreview: !isPublic,
      blockedDates: vendor.blockedDates.map((b) => b.date),
      reviews: vendor.reviews.map((r) => ({ ...r, customer: { name: r.customer.fullName.split(' ')[0] } })),
    },
  });
});

export default router;
