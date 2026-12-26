'use client';

import { useApi } from '@/lib/hooks';
import { humanize, money } from '@/lib/format';
import { PageHeader, StatCard } from '@/components/ui/Page';
import { Card } from '@/components/ui/Card';
import { ErrorState, StatSkeletonRow } from '@/components/ui/States';

interface AdminDashboard {
  kpis: {
    usersByRole: Record<string, number>;
    vendorsPending: number;
    assignedEvents: number;
    unassignedEvents: number;
    serviceRequests: number;
    serviceBookings: number;
    grossServiceValue: number;
    platformRevenue: number;
    paymentSuccessRate: number | null;
    openReports: number;
  };
  charts: {
    monthly: { month: string; bookings: number; revenue: number }[];
    bookingsByStatus: Record<string, number>;
    paymentsByStatus: Record<string, number>;
    vendorResponse: Record<string, number>;
  };
}

const BAR: Record<string, string> = {
  CONFIRMED: 'bg-success',
  COMPLETED: 'bg-success',
  SUCCESSFUL: 'bg-success',
  QUOTED: 'bg-success',
  IN_PROGRESS: 'bg-info',
  PAYMENT_PENDING: 'bg-warning',
  PROCESSING: 'bg-warning',
  PENDING: 'bg-warning',
  CANCELLED: 'bg-error',
  FAILED: 'bg-error',
  DECLINED: 'bg-error',
  REFUNDED: 'bg-brown-muted',
};

function Distribution({ title, data }: { title: string; data: Record<string, number> }) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  return (
    <Card className="p-lg">
      <h2 className="font-title text-title-md text-brown mb-md">{title}</h2>
      {!total ? (
        <p className="font-body text-body-md text-brown-muted">No data yet.</p>
      ) : (
        <ul className="flex flex-col gap-sm">
          {entries.map(([k, v]) => (
            <li key={k}>
              <div className="flex justify-between font-body text-label-sm text-brown mb-xs">
                <span>{humanize(k)}</span>
                <span className="font-mono tabular-nums">
                  {v} <span className="text-brown-muted">({Math.round((v / total) * 100)}%)</span>
                </span>
              </div>
              <div className="h-2 rounded-full bg-cream-muted overflow-hidden">
                <div className={`h-full rounded-full ${BAR[k] ?? 'bg-burgundy'}`} style={{ width: `${(v / total) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function AdminDashboardPage() {
  const { data, error, loading, reload } = useApi<AdminDashboard>('/admin/dashboard');

  return (
    <>
      <PageHeader title="Platform overview" description="Marketplace health across users, vendors, bookings and payments." />
      {loading ? (
        <StatSkeletonRow count={4} />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-xl">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md">
            <StatCard label="Gross service value" value={money(data.kpis.grossServiceValue)} icon="payments" />
            <StatCard label="Platform revenue" value={money(data.kpis.platformRevenue)} icon="account_balance" hint="Platform fees on live bookings" />
            <StatCard label="Service bookings" value={data.kpis.serviceBookings} icon="book_online" href="/admin/bookings" />
            <StatCard label="Payment success" value={data.kpis.paymentSuccessRate === null ? '—' : `${data.kpis.paymentSuccessRate}%`} icon="verified" href="/admin/payments" />
            <StatCard label="Vendors awaiting review" value={data.kpis.vendorsPending} icon="pending_actions" href="/admin/vendors" tone={data.kpis.vendorsPending ? 'attention' : 'default'} />
            <StatCard label="Events without coordinator" value={data.kpis.unassignedEvents} icon="assignment_late" href="/admin/events" tone={data.kpis.unassignedEvents ? 'attention' : 'default'} hint={`${data.kpis.assignedEvents} assigned`} />
            <StatCard label="Open reports" value={data.kpis.openReports} icon="flag" href="/admin/reports" tone={data.kpis.openReports ? 'attention' : 'default'} />
            <StatCard label="Service requests" value={data.kpis.serviceRequests} icon="list_alt" />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-lg">
            <Card className="xl:col-span-2 p-lg">
              <h2 className="font-title text-headline-sm text-brown">Bookings & revenue</h2>
              <p className="font-body text-label-sm text-brown-muted mb-lg">Bookings created and platform fees earned, last 6 months</p>
              <MonthlyBars data={data.charts.monthly} />
            </Card>
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown mb-md">Users by role</h2>
              <dl className="grid grid-cols-2 gap-md">
                {['CUSTOMER', 'VENDOR', 'COORDINATOR', 'ADMIN'].map((r) => (
                  <div key={r} className="rounded-lg bg-cream-muted p-md">
                    <dt className="font-body text-label-sm text-brown-muted">{humanize(r)}s</dt>
                    <dd className="font-headline text-headline-md text-brown">{data.kpis.usersByRole[r] ?? 0}</dd>
                  </div>
                ))}
              </dl>
            </Card>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-lg">
            <Distribution title="Bookings by status" data={data.charts.bookingsByStatus} />
            <Distribution title="Payments by status" data={data.charts.paymentsByStatus} />
            <Distribution title="Vendor invitation response" data={data.charts.vendorResponse} />
          </div>
        </div>
      )}
    </>
  );
}

function MonthlyBars({ data }: { data: AdminDashboard['charts']['monthly'] }) {
  const maxB = Math.max(1, ...data.map((d) => d.bookings));
  const maxR = Math.max(1, ...data.map((d) => d.revenue));
  return (
    <figure>
      <div className="flex items-end gap-md h-56" role="img" aria-label={data.map((d) => `${d.month}: ${d.bookings} bookings, ${money(d.revenue)} revenue`).join('; ')}>
        {data.map((d) => (
          <div key={d.month} className="flex-1 flex items-end justify-center gap-xs h-full">
            <div className="w-1/3 max-w-[24px] rounded-t bg-burgundy" style={{ height: `${(d.bookings / maxB) * 100}%` }} title={`${d.bookings} bookings`} />
            <div className="w-1/3 max-w-[24px] rounded-t bg-orange" style={{ height: `${(d.revenue / maxR) * 100}%` }} title={money(d.revenue)} />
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
      <figcaption className="flex gap-lg mt-md font-body text-label-sm text-brown-muted">
        <span className="inline-flex items-center gap-xs">
          <span className="w-3 h-3 rounded-sm bg-burgundy" /> Bookings
        </span>
        <span className="inline-flex items-center gap-xs">
          <span className="w-3 h-3 rounded-sm bg-orange" /> Platform revenue
        </span>
      </figcaption>
    </figure>
  );
}
