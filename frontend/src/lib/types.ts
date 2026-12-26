export type Role = 'CUSTOMER' | 'VENDOR' | 'COORDINATOR' | 'ADMIN';
export type VerificationStatus = 'NOT_STARTED' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'NEEDS_CHANGES' | 'SUSPENDED';
export type PricingBasis = 'PER_PLATE' | 'PER_GUEST' | 'PER_EVENT' | 'PER_DAY' | 'PER_HOUR';
export type EventStatus = 'DRAFT' | 'PLANNING' | 'PARTIALLY_CONFIRMED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
export type RequestStatus = 'REQUESTED' | 'ASSIGNED' | 'QUOTED' | 'ACCEPTED' | 'CANCELLED' | 'CLOSED';
export type QuotationStatus = 'DRAFT' | 'SUBMITTED' | 'SHARED' | 'ACCEPTED' | 'NOT_SELECTED' | 'WITHDRAWN' | 'SUPERSEDED';
export type BookingStatus = 'PAYMENT_PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type PaymentStatus = 'PROCESSING' | 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REFUNDED';
export type PaymentMethod = 'UPI' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'NET_BANKING' | 'WALLET';
export type RefundStatus = 'NONE' | 'REQUESTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'NOT_ELIGIBLE';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  avatarUrl: string | null;
  role: Role;
  status: string;
  notifyEmail: boolean;
  notifyInApp: boolean;
  marketingConsent: boolean;
  createdAt: string;
  vendorProfile: { id: string; slug: string; businessName: string; verificationStatus: VerificationStatus } | null;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon: string;
  vendorCount?: number;
}

export interface VendorCard {
  id: string;
  slug: string;
  businessName: string;
  tagline: string | null;
  coverImageUrl: string | null;
  city: string | null;
  serviceAreas: string[];
  maxGuestCapacity: number | null;
  startingPrice: number | null;
  startingPriceBasis: PricingBasis | null;
  verified: boolean;
  ratingAvg: number;
  ratingCount: number;
  isFavorite: boolean;
  unavailable?: boolean;
  categories: { id: string; name: string; slug: string }[];
}

export interface ServicePackage {
  id: string;
  name: string;
  description: string | null;
  price: number;
  pricingBasis: PricingBasis;
  minGuests: number | null;
  maxGuests: number | null;
  inclusions: string[];
  exclusions: string[];
  highlights: string[];
  imageUrl: string | null;
  isActive: boolean;
  category: { id: string; name: string; slug: string };
  categoryId?: string;
  _count?: { quotations: number };
}

export interface Paginated {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface QuotationItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface Quotation {
  id: string;
  reference: string;
  version: number;
  status: QuotationStatus;
  scope: string;
  items: QuotationItem[];
  amount: number;
  guestCapacity: number | null;
  inclusions: string[];
  exclusions: string[];
  validUntil: string;
  advancePercent: number;
  paymentSchedule: string | null;
  cancellationTerms: string | null;
  availabilityConfirmed: boolean;
  notes: string | null;
  submittedAt: string | null;
  sharedAt: string | null;
  createdAt: string;
  previousId: string | null;
  isExpired: boolean;
  expiringSoon: boolean;
  invitationId?: string | null;
  package: { id: string; name: string; pricingBasis: PricingBasis } | null;
  vendor: {
    id: string;
    slug: string;
    businessName: string;
    coverImageUrl: string | null;
    city: string | null;
    ratingAvg: number;
    ratingCount: number;
    verificationStatus: VerificationStatus;
  };
}

export interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}
