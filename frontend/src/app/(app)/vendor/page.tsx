'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { fmtDate, money } from '@/lib/format';
import { PageHeader, SectionTitle, StatCard } from '@/components/ui/Page';
import { ButtonLink } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import { VerificationBanner } from '@/components/domain/VerificationBanner';

interface Dashboard {
  kpis: { pendingInvitations: number; submittedQuotations: number; upcomingBookings: number; completedServices: number };
  recent: { id: string; reference: string; status: string; servicePrice: number; serviceDate: string; customer: { fullName: string }; event: { title: string }; serviceRequest: { category: { name: string } } }[];
  profile: { businessName: string; verificationStatus: string; verificationNote: string | null; slug: string };
}

export default function VendorDashboard() {
  const { data, error, loading, reload } = useApi<Dashboard>('/vendor/dashboard');
  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const { kpis, recent, profile } = data;

  return (
    <>
      <PageHeader
        title={profile.businessName}
        description="Respond to invitations, manage quotations and deliver confirmed services."
        actions={
          profile.verificationStatus === 'APPROVED' ? (
            <ButtonLink href={`/vendors/${profile.slug}`} variant="outline" icon="open_in_new">
              View public profile
            </ButtonLink>
          ) : undefined
        }
      />
      <VerificationBanner status={profile.verificationStatus} note={profile.verificationNote} />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-md mb-xl">
        <StatCard label="Pending invitations" value={kpis.pendingInvitations} icon="mail" href="/vendor/invitations" tone={kpis.pendingInvitations ? 'attention' : 'default'} />
        <StatCard label="Open quotations" value={kpis.submittedQuotations} icon="request_quote" href="/vendor/quotations" />
        <StatCard label="Upcoming bookings" value={kpis.upcomingBookings} icon="event_available" href="/vendor/bookings" />
        <StatCard label="Completed services" value={kpis.completedServices} icon="task_alt" href="/vendor/bookings?tab=past" />
      </div>

      <SectionTitle
        action={
          <Link href="/vendor/bookings?tab=all" className="font-label text-label-lg text-cream-muted hover:text-cream">
            View all
          </Link>
        }
      >
        Recent bookings
      </SectionTitle>
      {recent.length ? (
        <DataTable
          caption="Recent bookings"
          rows={recent}
          rowKey={(r) => r.id}
          columns={[
            { key: 'ref', header: 'Booking', render: (r) => <Link href={`/vendor/bookings/${r.id}`} className="font-mono text-burgundy hover:underline">{r.reference}</Link> },
            { key: 'event', header: 'Event', render: (r) => `${r.event.title} · ${r.serviceRequest.category.name}` },
            { key: 'customer', header: 'Customer', render: (r) => r.customer.fullName, hideOnMobile: true },
            { key: 'date', header: 'Service date', render: (r) => fmtDate(r.serviceDate) },
            { key: 'value', header: 'Service value', render: (r) => <span className="font-mono">{money(r.servicePrice)}</span>, className: 'text-right' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      ) : (
        <EmptyState icon="book_online" title="No bookings yet" description="When a customer accepts one of your quotations, the booking appears here." />
      )}
    </>
  );
}
