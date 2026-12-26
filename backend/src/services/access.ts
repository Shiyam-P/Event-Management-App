import { prisma } from '../lib/prisma';
import { forbidden, notFound } from '../lib/errors';

/** Server-side authorization: owning customer, assigned coordinator or admin. */
export async function loadEventForUser(eventId: string, user: Express.AuthUser) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw notFound('Event');
  const allowed =
    user.role === 'ADMIN' ||
    (user.role === 'CUSTOMER' && event.customerId === user.id) ||
    (user.role === 'COORDINATOR' && event.coordinatorId === user.id);
  // Respond 404 rather than 403 so private event ids are not confirmed to outsiders.
  if (!allowed) throw notFound('Event');
  return event;
}

export async function loadRequestForUser(requestId: string, user: Express.AuthUser) {
  const request = await prisma.serviceRequest.findUnique({
    where: { id: requestId },
    include: { event: true, category: true },
  });
  if (!request) throw notFound('Service request');
  const e = request.event;
  const allowed =
    user.role === 'ADMIN' ||
    (user.role === 'CUSTOMER' && e.customerId === user.id) ||
    (user.role === 'COORDINATOR' && e.coordinatorId === user.id);
  if (!allowed) throw notFound('Service request');
  return request;
}

/** Owning customer, the booked vendor, the event's coordinator, or admin. */
export async function loadBookingForUser(bookingId: string, user: Express.AuthUser) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { event: { select: { coordinatorId: true, customerId: true } } },
  });
  if (!booking) throw notFound('Booking');
  const allowed =
    user.role === 'ADMIN' ||
    (user.role === 'CUSTOMER' && booking.customerId === user.id) ||
    (user.role === 'VENDOR' && booking.vendorId === user.vendorId) ||
    (user.role === 'COORDINATOR' && booking.event.coordinatorId === user.id);
  if (!allowed) throw notFound('Booking');
  return booking;
}

export function assertCustomer(user: Express.AuthUser) {
  if (user.role !== 'CUSTOMER') throw forbidden('Only the customer can perform this action');
}
