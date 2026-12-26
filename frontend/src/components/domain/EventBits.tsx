import Link from 'next/link';
import { fmtDate, fmtTime, money } from '@/lib/format';
import { Icon } from '@/components/ui/Icon';
import { StatusBadge } from '@/components/ui/Badge';

export const EVENT_TYPES = ['Wedding', 'Reception', 'Engagement', 'Birthday', 'Anniversary', 'Corporate', 'Conference', 'Festival', 'Religious ceremony', 'Other'];

export interface EventListItem {
  id: string;
  title: string;
  eventType: string;
  startAt: string;
  city: string;
  guestCount: number;
  budget: number;
  status: string;
  customer: { id: string; fullName: string };
  coordinator: { id: string; fullName: string } | null;
  requests: { id: string; status: string; category: { name: string; icon: string }; bookings: { status: string }[] }[];
}

export function EventRow({ e, href, showCustomer }: { e: EventListItem; href: string; showCustomer?: boolean }) {
  const open = e.requests.filter((r) => r.status !== 'CANCELLED');
  const booked = open.filter((r) => r.bookings.length && r.bookings[0].status !== 'PAYMENT_PENDING').length;
  return (
    <Link
      href={href}
      className="bg-cream text-brown rounded-xl border border-cream-border p-lg flex flex-col md:flex-row md:items-center gap-md hover:border-burgundy transition-colors duration-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
    >
      <div className="flex items-center gap-md md:w-28 shrink-0">
        <div className="w-14 h-14 rounded-lg bg-burgundy-tint text-burgundy flex flex-col items-center justify-center">
          <span className="font-label text-label-sm uppercase">{new Date(e.startAt).toLocaleDateString('en-IN', { month: 'short' })}</span>
          <span className="font-headline text-headline-sm leading-none">{new Date(e.startAt).getDate()}</span>
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-sm">
          <h3 className="font-title text-title-md text-brown truncate">{e.title}</h3>
          <StatusBadge status={e.status} />
        </div>
        <p className="font-body text-body-md text-brown-muted mt-xs">
          {e.eventType} · {fmtDate(e.startAt)} {fmtTime(e.startAt)} · {e.city} · {e.guestCount} guests
          {showCustomer ? ` · ${e.customer.fullName}` : ''}
        </p>
        <div className="flex flex-wrap gap-xs mt-sm">
          {open.map((r) => (
            <span key={r.id} className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-cream-muted font-label text-label-sm text-brown">
              <Icon name={r.category.icon} className="text-[14px]" />
              {r.category.name}
            </span>
          ))}
          {!open.length && <span className="font-body text-label-sm text-brown-muted">No services selected yet</span>}
        </div>
      </div>
      <div className="flex md:flex-col md:items-end justify-between gap-xs shrink-0 font-body text-label-sm text-brown-muted">
        <span>
          <span className="font-mono text-mono-md text-brown">{booked}</span>/{open.length} services booked
        </span>
        <span>Budget {money(e.budget)}</span>
        <span>{e.coordinator ? `Coordinator: ${e.coordinator.fullName}` : e.status === 'DRAFT' ? 'Not submitted' : 'Awaiting coordinator'}</span>
      </div>
    </Link>
  );
}
