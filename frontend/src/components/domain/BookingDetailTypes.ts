import type { QuotationItem } from '@/lib/types';
import type { BookingUpdateItem } from './BookingTimeline';

export interface PaymentItem {
  id: string;
  transactionRef: string;
  amount: number;
  method: string;
  kind: string;
  status: string;
  failureReason: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface BookingDetail {
  id: string;
  reference: string;
  status: string;
  serviceDate: string;
  servicePrice: number;
  platformFee: number;
  taxAmount: number;
  totalAmount: number;
  advanceAmount: number;
  amountPaid: number;
  refundStatus: string;
  refundAmount: number;
  cancelReason: string | null;
  cancelledAt: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  event: {
    id: string;
    title: string;
    eventType: string;
    startAt: string;
    endAt: string | null;
    venueName: string | null;
    address: string;
    city: string;
    guestCount: number;
    status: string;
    coordinator: { id: string; fullName: string } | null;
  };
  serviceRequest: { id: string; requirements: string; category: { name: string; icon: string } };
  quotation: {
    id: string;
    reference: string;
    version: number;
    scope: string;
    items: QuotationItem[];
    amount: number;
    inclusions: string[];
    exclusions: string[];
    advancePercent: number;
    paymentSchedule: string | null;
    cancellationTerms: string | null;
    validUntil: string;
    guestCapacity: number | null;
  };
  vendor: { id: string; slug: string; businessName: string; coverImageUrl: string | null; businessPhone: string | null; city: string | null; cancellationPolicy: string | null; email: string };
  customer: { id: string; fullName: string; email: string; phone: string | null };
  payments: PaymentItem[];
  updates: BookingUpdateItem[];
  review: { id: string; rating: number; comment: string | null; createdAt: string } | null;
  balanceDue: number;
  amountDueNow: number;
  processingPaymentId: string | null;
  canCancel: boolean;
  canReview: boolean;
  conversationId: string | null;
}

export const METHOD_LABEL: Record<string, string> = {
  UPI: 'UPI',
  CREDIT_CARD: 'Credit card',
  DEBIT_CARD: 'Debit card',
  NET_BANKING: 'Net banking',
  WALLET: 'Wallet',
};
