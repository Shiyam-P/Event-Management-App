import { BookingStatus, EventStatus } from '@prisma/client';
import { prisma, Tx } from '../lib/prisma';

const CONFIRMED_LIKE: BookingStatus[] = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'];

/**
 * Event status summarizes its service requests without overwriting individual booking states:
 * some confirmed → PARTIALLY_CONFIRMED, all confirmed → CONFIRMED, all completed → COMPLETED.
 */
export async function recomputeEventStatus(eventId: string, tx: Tx = prisma): Promise<EventStatus> {
  const event = await tx.event.findUnique({
    where: { id: eventId },
    select: {
      status: true,
      requests: {
        where: { status: { notIn: ['CANCELLED', 'CLOSED'] } },
        select: { bookings: { where: { status: { not: 'CANCELLED' } }, select: { status: true } } },
      },
    },
  });
  if (!event) return 'DRAFT';
  if (event.status === 'DRAFT' || event.status === 'CANCELLED') return event.status;

  const bookingStatuses = event.requests.map((r) => r.bookings[0]?.status);
  let next: EventStatus = 'PLANNING';
  if (bookingStatuses.length > 0) {
    const confirmed = bookingStatuses.filter((s) => s && CONFIRMED_LIKE.includes(s)).length;
    const completed = bookingStatuses.filter((s) => s === 'COMPLETED').length;
    if (completed === bookingStatuses.length) next = 'COMPLETED';
    else if (confirmed === bookingStatuses.length) next = 'CONFIRMED';
    else if (confirmed > 0) next = 'PARTIALLY_CONFIRMED';
  }

  if (next !== event.status) await tx.event.update({ where: { id: eventId }, data: { status: next } });
  return next;
}
