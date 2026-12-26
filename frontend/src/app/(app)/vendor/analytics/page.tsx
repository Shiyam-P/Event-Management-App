'use client';

import { useApi } from '@/lib/hooks';
import { money } from '@/lib/format';
import { PageHeader, StatCard } from '@/components/ui/Page';
import { Card } from '@/components/ui/Card';
import { ErrorState, StatSkeletonRow } from '@/components/ui/States';

interface Analytics {
  invitations: number;
  quotationsSubmitted: number;
  quotationsAccepted: number;
  acceptanceRate: number;
  confirmedBookings: number;
  completedBookings: number;
  cancelledBookings: number;
  grossServiceValue: number;
  refundedAmount: number;
  monthly: { month: string; bookings: number; value: number }[];
}

export default function VendorAnalyticsPage() {
  const { data, error, loading, reload } = useApi<Analytics>('/vendor/analytics');

  return (
    <>
      <PageHeader title="Analytics" description="How your invitations convert into bookings." />
      {loading ? (
        <StatSkeletonRow count={4} />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-xl">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md">
            <StatCard label="Invitations received" value={data.invitations} icon="mail" />
            <StatCard label="Quotations submitted" value={data.quotationsSubmitted} icon="request_quote" />
            <StatCard label="Acceptance rate" value={`${data.acceptanceRate}%`} icon="trending_up" hint={`${data.quotationsAccepted} accepted`} />
            <StatCard label="Booked service value" value={money(data.grossServiceValue)} icon="payments" />
          </div>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-lg">
            <Card className="xl:col-span-2 p-lg">
              <h2 className="font-title text-headline-sm text-brown">Bookings by month</h2>
              <p className="font-body text-label-sm text-brown-muted mb-lg">Confirmed bookings and agreed service value, last 6 months</p>
              <MonthlyChart data={data.monthly} />
            </Card>
            <Card className="p-lg">
              <h2 className="font-title text-headline-sm text-brown mb-md">Booking outcomes</h2>
              <Funnel
                rows={[
                  { label: 'Invitations', value: data.invitations },
                  { label: 'Quotations submitted', value: data.quotationsSubmitted },
                  { label: 'Accepted', value: data.quotationsAccepted },
                  { label: 'Completed', value: data.completedBookings },
                ]}
              />
              <dl className="grid grid-cols-2 gap-md mt-lg pt-md border-t border-cream-border">
                <div>
                  <dt className="font-body text-label-sm text-brown-muted">Active bookings</dt>
                  <dd className="font-mono text-mono-md text-brown">{data.confirmedBookings}</dd>
                </div>
                <div>
                  <dt className="font-body text-label-sm text-brown-muted">Cancelled</dt>
                  <dd className="font-mono text-mono-md text-brown">{data.cancelledBookings}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-body text-label-sm text-brown-muted">Refunded to customers</dt>
                  <dd className="font-mono text-mono-md text-brown">{money(data.refundedAmount)}</dd>
                </div>
              </dl>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function MonthlyChart({ data }: { data: Analytics['monthly'] }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  if (!data.some((d) => d.bookings)) {
    return <p className="font-body text-body-md text-brown-muted py-2xl text-center">No bookings in the last 6 months yet.</p>;
  }
  return (
    <figure>
      <div className="flex items-end gap-md h-56" role="img" aria-label={data.map((d) => `${d.month}: ${d.bookings} bookings, ${money(d.value)}`).join('; ')}>
        {data.map((d) => (
          <div key={d.month} className="flex-1 flex flex-col items-center justify-end gap-xs h-full">
            <span className="font-mono text-[11px] text-brown-muted tabular-nums">{d.bookings || ''}</span>
            <div className="w-full max-w-[56px] rounded-t-md bg-burgundy transition-[height] duration-card-hover" style={{ height: `${Math.max(d.value ? 4 : 0, (d.value / max) * 100)}%` }} title={money(d.value)} />
          </div>
        ))}
      </div>
      <div className="flex gap-md mt-sm border-t border-cream-border pt-xs">
        {data.map((d) => (
          <span key={d.month} className="flex-1 text-center font-body text-label-sm text-brown-muted">
            {d.month}
          </span>
        ))}
      </div>
    </figure>
  );
}

function Funnel({ rows }: { rows: { label: string; value: number }[] }) {
  const max = Math.max(1, rows[0]?.value ?? 1);
  return (
    <ul className="flex flex-col gap-sm">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between font-body text-label-sm text-brown mb-xs">
            <span>{r.label}</span>
            <span className="font-mono tabular-nums">{r.value}</span>
          </div>
          <div className="h-2 rounded-full bg-cream-muted overflow-hidden">
            <div className="h-full bg-orange rounded-full" style={{ width: `${Math.min(100, (r.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
