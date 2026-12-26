'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { fmtDateTime, humanize, money } from '@/lib/format';
import { PageHeader, StatCard } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, ErrorState, StatSkeletonRow } from '@/components/ui/States';
import { METHOD_LABEL } from '@/components/domain/BookingDetailTypes';

interface Financials {
  summary: { agreedServiceValue: number; paymentsReceived: number; refunded: number; outstanding: number };
  payments: { id: string; transactionRef: string; amount: number; method: string; kind: string; status: string; createdAt: string; booking: { id: string; reference: string; event: { title: string } } }[];
}

export default function VendorFinancialsPage() {
  const { data, error, loading, reload } = useApi<Financials>('/vendor/financials');

  return (
    <>
      <PageHeader title="Financials" description="Customer payments collected by EventHub for your bookings." />
      {loading ? (
        <StatSkeletonRow count={4} />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-xl">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-md">
            <StatCard label="Agreed service value" value={money(data.summary.agreedServiceValue)} icon="handshake" />
            <StatCard label="Payments received" value={money(data.summary.paymentsReceived)} icon="account_balance_wallet" hint="Incl. platform fee & taxes" />
            <StatCard label="Outstanding balance" value={money(data.summary.outstanding)} icon="hourglass_top" tone={data.summary.outstanding > 0 ? 'attention' : 'default'} />
            <StatCard label="Refunded" value={money(data.summary.refunded)} icon="undo" />
          </div>
          <section aria-labelledby="txn-heading">
            <h2 id="txn-heading" className="font-title text-headline-sm text-cream mb-md">
              Transactions
            </h2>
            {data.payments.length ? (
              <DataTable
                caption="Payments for your bookings"
                rows={data.payments}
                rowKey={(p) => p.id}
                columns={[
                  { key: 'date', header: 'Date', render: (p) => <span className="whitespace-nowrap">{fmtDateTime(p.createdAt)}</span> },
                  {
                    key: 'booking',
                    header: 'Booking',
                    render: (p) => (
                      <Link href={`/vendor/bookings/${p.booking.id}`} className="hover:text-burgundy">
                        <span className="block font-mono text-mono-md">{p.booking.reference}</span>
                        <span className="block font-body text-label-sm text-brown-muted">{p.booking.event.title}</span>
                      </Link>
                    ),
                  },
                  { key: 'ref', header: 'Transaction', hideOnMobile: true, render: (p) => <span className="font-mono text-label-sm">{p.transactionRef}</span> },
                  { key: 'kind', header: 'Type', render: (p) => `${humanize(p.kind)} · ${METHOD_LABEL[p.method] ?? p.method}` },
                  { key: 'amount', header: 'Amount', className: 'text-right', render: (p) => <span className="font-mono text-mono-md tabular-nums">{money(p.amount)}</span> },
                  { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                ]}
              />
            ) : (
              <EmptyState icon="receipt_long" title="No payments yet" description="Payments appear here once customers pay for bookings you've won." />
            )}
          </section>
        </div>
      )}
    </>
  );
}
