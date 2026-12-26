import Link from 'next/link';
import { fmtDate, money } from '@/lib/format';
import { Icon } from '@/components/ui/Icon';
import { StatusBadge } from '@/components/ui/Badge';
import { VendorCover } from './VendorCard';

export interface BookingListItem {
  id: string;
  reference: string;
  status: string;
  serviceDate: string;
  totalAmount: number;
  amountPaid: number;
  servicePrice: number;
  refundStatus: string;
  refundAmount: number;
  createdAt: string;
  event: { id: string; title: string; city: string };
  vendor: { id: string; businessName: string; slug: string; coverImageUrl: string | null };
  customer: { id: string; fullName: string };
  serviceRequest: { id: string; category: { name: string; icon: string } };
  lastPaymentStatus: string | null;
  review: { id: string } | null;
}

export function BookingRow({ b, href, perspective = 'customer' }: { b: BookingListItem; href: string; perspective?: 'customer' | 'vendor' | 'staff' }) {
  const balance = Math.max(b.totalAmount - b.amountPaid, 0);
  return (
    <Link
      href={href}
      className="bg-cream text-brown rounded-xl border border-cream-border p-md md:p-lg flex flex-col sm:flex-row gap-md hover:border-burgundy transition-colors duration-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
    >
      <div className="w-full sm:w-32 aspect-video sm:aspect-square rounded-lg overflow-hidden bg-cream-muted shrink-0">
        <VendorCover src={b.vendor.coverImageUrl} alt="" icon={b.serviceRequest.category.icon} />
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-xs">
        <div className="flex flex-wrap items-center gap-sm">
          <span className="font-label text-label-sm text-burgundy inline-flex items-center gap-xs">
            <Icon name={b.serviceRequest.category.icon} className="text-[14px]" />
            {b.serviceRequest.category.name}
          </span>
          <span className="font-mono text-mono-md text-brown-muted">{b.reference}</span>
        </div>
        <h3 className="font-title text-title-md text-brown truncate">{perspective === 'vendor' ? b.event.title : b.vendor.businessName}</h3>
        <p className="font-body text-body-md text-brown-muted">
          {perspective === 'vendor' ? b.customer.fullName : b.event.title} · {fmtDate(b.serviceDate)} · {b.event.city}
          {perspective === 'staff' ? ` · ${b.customer.fullName} → ${b.vendor.businessName}` : ''}
        </p>
        <div className="flex flex-wrap items-center gap-xs mt-xs">
          <StatusBadge status={b.status} />
          {b.refundStatus !== 'NONE' && <StatusBadge status={b.refundStatus} prefix="Refund" />}
          {b.lastPaymentStatus === 'PENDING' && <StatusBadge status="PENDING" prefix="Payment" />}
        </div>
      </div>
      <div className="flex sm:flex-col sm:items-end justify-between gap-xs shrink-0">
        <span className="font-mono text-[18px] text-brown tabular-nums">{money(perspective === 'vendor' ? b.servicePrice : b.totalAmount)}</span>
        {b.status !== 'CANCELLED' && balance > 0 && perspective !== 'vendor' && <span className="font-body text-label-sm text-burgundy">{money(balance)} due</span>}
        {b.status === 'COMPLETED' && perspective === 'customer' && !b.review && <span className="font-label text-label-sm text-orange">Leave a review</span>}
      </div>
    </Link>
  );
}
