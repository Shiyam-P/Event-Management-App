import { prisma, Tx } from '../../lib/prisma';

/** Denormalize the lowest active package price so discovery can filter and sort by it. */
export async function refreshStartingPrice(vendorId: string, tx: Tx = prisma) {
  const cheapest = await tx.servicePackage.findFirst({
    where: { vendorId, isActive: true, deletedAt: null },
    orderBy: { price: 'asc' },
    select: { price: true, pricingBasis: true },
  });
  await tx.vendorProfile.update({
    where: { id: vendorId },
    data: { startingPrice: cheapest?.price ?? null, startingPriceBasis: cheapest?.pricingBasis ?? null },
  });
}

export async function refreshRating(vendorId: string, tx: Tx = prisma) {
  const agg = await tx.review.aggregate({ where: { vendorId }, _avg: { rating: true }, _count: true });
  await tx.vendorProfile.update({
    where: { id: vendorId },
    data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count },
  });
}

/** True when the vendor has blocked the date or is already at daily booking capacity. */
export async function isVendorUnavailable(vendorId: string, date: Date, tx: Tx = prisma, excludeBookingId?: string) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const next = new Date(day.getTime() + 86_400_000);
  const [vendor, blocked, booked] = await Promise.all([
    tx.vendorProfile.findUnique({ where: { id: vendorId }, select: { dailyCapacity: true } }),
    tx.vendorAvailability.findUnique({ where: { vendorId_date: { vendorId, date: day } } }),
    tx.booking.count({
      where: {
        vendorId,
        id: excludeBookingId ? { not: excludeBookingId } : undefined,
        status: { in: ['CONFIRMED', 'IN_PROGRESS'] },
        serviceDate: { gte: day, lt: next },
      },
    }),
  ]);
  if (blocked) return 'BLOCKED' as const;
  if (booked >= (vendor?.dailyCapacity ?? 1)) return 'FULL' as const;
  return null;
}
