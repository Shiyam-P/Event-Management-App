'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import { PageHeader, SectionTitle, StatCard } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatSkeletonRow } from '@/components/ui/States';

interface Dashboard {
  kpis: { assignedEvents: number; awaitingReview: number; unansweredInvitations: number; quotationsToShare: number; expiringQuotations: number; paymentPending: number; openIssues: number };
  upcoming: { id: string; title: string; startAt: string; city: string; guestCount: number; status: string; customer: { fullName: string }; requests: { status: string; category: { name: string } }[] }[];
}

export default function CoordinatorDashboard() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useApi<Dashboard>('/coordinator/dashboard');

  return (
    <>
      <PageHeader
        title={`Hello, ${user?.fullName.split(' ')[0] ?? 'Coordinator'}`}
        description="Match vendors, share quotations and keep every service on track."
        actions={
          <ButtonLink href="/coordinator/events" icon="assignment">
            Assigned Events
          </ButtonLink>
        }
      />
      {loading ? (
        <StatSkeletonRow count={4} />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-xl">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md">
            <StatCard label="Active events" value={data.kpis.assignedEvents} icon="assignment" href="/coordinator/events" />
            <StatCard label="Requests to match" value={data.kpis.awaitingReview} icon="person_search" tone={data.kpis.awaitingReview ? 'attention' : 'default'} hint="No vendors invited yet" />
            <StatCard label="Quotations to share" value={data.kpis.quotationsToShare} icon="share" tone={data.kpis.quotationsToShare ? 'attention' : 'default'} />
            <StatCard label="Expiring in 3 days" value={data.kpis.expiringQuotations} icon="timer" />
            <StatCard label="Awaiting vendor reply" value={data.kpis.unansweredInvitations} icon="hourglass_top" />
            <StatCard label="Awaiting payment" value={data.kpis.paymentPending} icon="payments" href="/coordinator/bookings" />
            <StatCard label="Open issues" value={data.kpis.openIssues} icon="report" href="/coordinator/issues" />
          </div>
          <section>
            <SectionTitle>Upcoming events</SectionTitle>
            {!data.upcoming.length ? (
              <EmptyState icon="event_available" title="No active events" description="Events assigned to you will appear here." />
            ) : (
              <ul className="flex flex-col gap-sm">
                {data.upcoming.map((e) => {
                  const pending = e.requests.filter((r) => ['REQUESTED', 'ASSIGNED', 'QUOTED'].includes(r.status)).length;
                  return (
                    <li key={e.id}>
                      <Link href={`/coordinator/events/${e.id}`} className="bg-cream text-brown rounded-xl border border-cream-border p-md flex flex-col sm:flex-row sm:items-center justify-between gap-sm hover:border-burgundy transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange">
                        <span>
                          <span className="flex items-center gap-sm">
                            <span className="font-title text-title-md">{e.title}</span>
                            <StatusBadge status={e.status} />
                          </span>
                          <span className="block font-body text-body-md text-brown-muted mt-xs">
                            {fmtDate(e.startAt)} · {e.city} · {e.guestCount} guests · {e.customer.fullName}
                          </span>
                        </span>
                        <span className="font-body text-label-sm text-brown-muted shrink-0">
                          {pending ? `${pending} of ${e.requests.length} services still open` : `${e.requests.length} services`}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}