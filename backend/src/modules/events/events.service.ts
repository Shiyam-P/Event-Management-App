import { Prisma } from '@prisma/client';
import { prisma, Tx } from '../../lib/prisma';
import { notify } from '../../services/notify';
import { ensureConversation } from '../../services/conversations';

/** Pick the active coordinator with the fewest open events. */
export async function autoAssignCoordinator(eventId: string, tx: Tx = prisma) {
  const coordinators = await tx.user.findMany({
    where: { role: 'COORDINATOR', status: 'ACTIVE' },
    select: {
      id: true,
      _count: { select: { coordinatedEvents: { where: { status: { in: ['PLANNING', 'PARTIALLY_CONFIRMED', 'CONFIRMED'] } } } } },
    },
  });
  if (!coordinators.length) return null;
  coordinators.sort((a, b) => a._count.coordinatedEvents - b._count.coordinatedEvents);
  return assignCoordinator(eventId, coordinators[0].id, tx);
}

export async function assignCoordinator(eventId: string, coordinatorId: string, tx: Tx = prisma) {
  const event = await tx.event.update({
    where: { id: eventId },
    data: { coordinatorId },
    select: { id: true, title: true, customerId: true },
  });
  await ensureConversation(
    { type: 'EVENT', title: `${event.title} — Planning`, eventId, participantIds: [event.customerId, coordinatorId] },
    tx,
  );
  await notify(
    [
      {
        userId: coordinatorId,
        type: 'COORDINATOR_ASSIGNED',
        title: 'New event assigned',
        body: `You have been assigned to "${event.title}". Review the requirements and invite vendors.`,
        link: `/coordinator/events/${eventId}`,
      },
      {
        userId: event.customerId,
        type: 'COORDINATOR_ASSIGNED',
        title: 'Coordinator assigned',
        body: `A Platform Coordinator has been assigned to "${event.title}".`,
        link: `/customer/events/${eventId}`,
      },
    ],
    tx,
  );
  return coordinatorId;
}

export const quotationPublicSelect = {
  id: true,
  reference: true,
  version: true,
  status: true,
  scope: true,
  items: true,
  amount: true,
  guestCapacity: true,
  inclusions: true,
  exclusions: true,
  validUntil: true,
  advancePercent: true,
  paymentSchedule: true,
  cancellationTerms: true,
  availabilityConfirmed: true,
  notes: true,
  submittedAt: true,
  sharedAt: true,
  createdAt: true,
  previousId: true,
  package: { select: { id: true, name: true, pricingBasis: true } },
  vendor: {
    select: {
      id: true,
      slug: true,
      businessName: true,
      coverImageUrl: true,
      city: true,
      ratingAvg: true,
      ratingCount: true,
      verificationStatus: true,
    },
  },
} satisfies Prisma.QuotationSelect;

export function decorateQuotation<T extends { validUntil: Date; status: string }>(q: T) {
  const now = Date.now();
  const live = q.status === 'SUBMITTED' || q.status === 'SHARED';
  const isExpired = live && q.validUntil.getTime() < now;
  const expiringSoon = live && !isExpired && q.validUntil.getTime() - now < 3 * 86_400_000;
  return { ...q, isExpired, expiringSoon };
}

/** Customers only see offers the coordinator has shared with them. */
export function customerQuotationFilter(): Prisma.QuotationWhereInput {
  return { sharedAt: { not: null }, status: { in: ['SHARED', 'ACCEPTED', 'NOT_SELECTED', 'WITHDRAWN', 'SUPERSEDED'] } };
}

export function staffQuotationFilter(): Prisma.QuotationWhereInput {
  return { status: { not: 'DRAFT' } };
}
