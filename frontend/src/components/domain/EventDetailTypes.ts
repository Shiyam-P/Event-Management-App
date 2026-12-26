import type { Quotation } from '@/lib/types';

export interface EventRequest {
  id: string;
  status: string;
  requirements: string;
  budgetAllocation: number | null;
  guestCount: number | null;
  attachments: string[];
  createdAt: string;
  category: { id: string; name: string; slug: string; icon: string };
  preferredVendor: { id: string; businessName: string; slug: string } | null;
  invitations?: { id: string; status: string; createdAt: string; vendor: { id: string; businessName: string; slug: string } }[];
  quotations: Quotation[];
  bookings: { id: string; reference: string; status: string; totalAmount: number; amountPaid: number; refundStatus: string; vendor: { businessName: string; slug: string } }[];
  activeBooking: EventRequest['bookings'][number] | null;
}

export interface EventDetail {
  id: string;
  title: string;
  eventType: string;
  description: string | null;
  startAt: string;
  endAt: string | null;
  timezone: string;
  venueName: string | null;
  address: string;
  city: string;
  guestCount: number;
  budget: number;
  status: string;
  submittedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; email: string; phone: string | null };
  coordinator: { id: string; fullName: string; email: string; avatarUrl: string | null } | null;
  requests: EventRequest[];
  conversationId: string | null;
}
