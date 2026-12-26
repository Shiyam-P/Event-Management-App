'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, money, timeAgo } from '@/lib/format';
import type { Notification, Paginated } from '@/lib/types';
import { PageHeader, SectionTitle, StatCard } from '@/components/ui/Page';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, ListSkeleton, StatSkeletonRow } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { EventRow, type EventListItem } from '@/components/domain/EventBits';
import type { BookingListItem } from '@/components/domain/BookingRow';

export default function CustomerDashboard() {
  const { user } = useAuth();
  const events = useApi<{ events: EventListItem[]; meta: Paginated }>('/events?limit=4');
  const bookings = useApi<{ bookings: BookingListItem[]; meta: Paginated }>('/bookings?tab=upcoming&limit=5');
  const notes = useApi<{ notifications: Notification[]; unreadCount: number }>('/notifications?limit=5');

  const activeEvents = events.data?.events.filter((e) => !['CANCELLED', 'COMPLETED'].includes(e.status)).length ?? 0;
  const pendingPayment = bookings.data?.bookings.filter((b) => b.status === 'PAYMENT_PENDING').length ?? 0;

  return (
    <>
      <PageHeader
        title={`Welcome, ${user?.fullName.split(' ')[0] ?? ''}`}
        description="Track your events, compare quotations and manage service bookings."
        actions={
          <ButtonLink href="/customer/events/new" icon="add">
            Create Event
          </ButtonLink>
        }
      />

      {events.loading || bookings.loading ? (
        <StatSkeletonRow />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
          <StatCard label="Active events" value={activeEvents} icon="event" href="/customer/events" />
          <StatCard label="Upcoming bookings" value={bookings.data?.meta.total ?? 0} icon="book_online" href="/customer/bookings" />
          <StatCard label="Awaiting payment" value={pendingPayment} icon="payments" tone={pendingPayment ? 'attention' : 'default'} href="/customer/bookings?tab=upcoming" />
          <StatCard label="Unread updates" value={notes.data?.unreadCount ?? 0} icon="notifications" href="/notifications" />
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl">
        <section className="xl:col-span-2">
          <SectionTitle
            action={
              <Link href="/customer/events" className="font-label text-label-lg text-cream-muted hover:text-cream">
                View all
              </Link>
            }
          >
            Your events
          </SectionTitle>
          {events.loading ? (
            <ListSkeleton />
          ) : events.error ? (
            <ErrorState error={events.error} onRetry={events.reload} />
          ) : !events.data?.events.length ? (
            <EmptyState icon="celebration" title="No events yet" description="Create your first event and tell us which services you need." action={{ label: 'Create Event', href: '/customer/events/new' }} />
          ) : (
            <div className="flex flex-col gap-md">
              {events.data.events.map((e) => (
                <EventRow key={e.id} e={e} href={`/customer/events/${e.id}`} />
              ))}
            </div>
          )}
        </section>

        <div className="flex flex-col gap-xl">
          <section>
            <SectionTitle>Upcoming services</SectionTitle>
            {bookings.loading ? (
              <ListSkeleton rows={3} />
            ) : bookings.error ? (
              <ErrorState error={bookings.error} onRetry={bookings.reload} />
            ) : !bookings.data?.bookings.length ? (
              <p className="font-body text-body-md text-cream-muted">No upcoming service bookings.</p>
            ) : (
              <ul className="bg-cream text-brown rounded-xl border border-cream-border divide-y divide-cream-border">
                {bookings.data.bookings.map((b) => (
                  <li key={b.id}>
                    <Link href={`/customer/bookings/${b.id}`} className="flex items-center gap-md p-md hover:bg-cream-surface">
                      <Icon name={b.serviceRequest.category.icon} className="text-burgundy" />
                      <div className="flex-1 min-w-0">
                        <p className="font-label text-label-lg truncate">{b.vendor.businessName}</p>
                        <p className="font-body text-label-sm text-brown-muted">
                          {fmtDate(b.serviceDate)} · {money(b.totalAmount)}
                        </p>
                      </div>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <SectionTitle
              action={
                <Link href="/notifications" className="font-label text-label-lg text-cream-muted hover:text-cream">
                  View all
                </Link>
              }
            >
              Recent updates
            </SectionTitle>
            {notes.loading ? (
              <ListSkeleton rows={3} />
            ) : !notes.data?.notifications.length ? (
              <p className="font-body text-body-md text-cream-muted">You&apos;re all caught up.</p>
            ) : (
              <ul className="bg-cream text-brown rounded-xl border border-cream-border divide-y divide-cream-border">
                {notes.data.notifications.map((n) => (
                  <li key={n.id}>
                    <Link href={n.link ?? '/notifications'} className="block p-md hover:bg-cream-surface">
                      <p className="font-label text-label-lg flex items-center gap-xs">
                        {!n.readAt && <span className="w-2 h-2 rounded-full bg-orange" aria-label="Unread" />}
                        {n.title}
                      </p>
                      <p className="font-body text-label-sm text-brown-muted line-clamp-2 mt-xs">{n.body}</p>
                      <p className="font-body text-label-sm text-brown-muted mt-xs">{timeAgo(n.createdAt)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
