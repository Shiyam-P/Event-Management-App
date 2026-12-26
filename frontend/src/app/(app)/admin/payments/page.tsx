'use client';

import Link from 'next/link';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { fmtDateTime, humanize, money } from '@/lib/format';
import type { Paginated, PaymentStatus } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Field';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { METHOD_LABEL } from '@/components/domain/BookingDetailTypes';

interface PaymentRow {
  id: string;
  transactionRef: string;
  amount: number;
  method: string;
  kind: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
  user: { fullName: string };
  booking: { id: string; reference: string };
}

const FILTERS: { value: PaymentStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'SUCCESSFUL', label: 'Successful' },
  { value: 'PROCESSING', label: 'Processing' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'FAILED', label: 'Failed' },
  { value: 'REFUNDED', label: 'Refunded' },
];

export default function AdminPaymentsPage() {
  const [status, setStatus] = useState<PaymentStatus | ''>('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ payments: PaymentRow[]; totals: { status: string; count: number; amount: number }[]; meta: Paginated }>(
    `/admin/payments${qs({ status, q: dq, page, limit: 20 })}`,
  );

  return (
    <>
      <PageHeader title="Payments" description="All payment attempts, including failures and refunds." />
      {data && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-md mb-lg">
          {['SUCCESSFUL', 'PROCESSING', 'PENDING', 'FAILED', 'REFUNDED'].map((s) => {
            const t = data.totals.find((x) => x.status === s);
            return (
              <div key={s} className="bg-cream rounded-xl border border-cream-border p-md">
                <p className="font-body text-label-sm text-brown-muted">{humanize(s)}</p>
                <p className="font-mono text-mono-md text-brown mt-xs">{money(t?.amount ?? 0)}</p>
                <p className="font-body text-label-sm text-brown-muted">{t?.count ?? 0} payments</p>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-lg">
        <FilterChips label="Filter by status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <Input icon="search" type="search" aria-label="Search payments" placeholder="Transaction or booking ref" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} wrapperClassName="lg:w-72" />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.payments.length ? (
        <EmptyState icon="receipt_long" title="No payments found" description="Try a different filter or search." />
      ) : (
        <>
          <DataTable
            caption="Payments"
            rows={data.payments}
            rowKey={(p) => p.id}
            columns={[
              { key: 'date', header: 'Date', render: (p) => <span className="whitespace-nowrap">{fmtDateTime(p.createdAt)}</span> },
              { key: 'ref', header: 'Transaction', render: (p) => <span className="font-mono text-label-sm">{p.transactionRef}</span> },
              {
                key: 'booking',
                header: 'Booking',
                render: (p) => (
                  <Link href={`/admin/bookings/${p.booking.id}`} className="font-mono text-mono-md text-burgundy hover:underline">
                    {p.booking.reference}
                  </Link>
                ),
              },
              { key: 'payer', header: 'Payer', hideOnMobile: true, render: (p) => p.user.fullName },
              { key: 'type', header: 'Type', hideOnMobile: true, render: (p) => `${humanize(p.kind)} · ${METHOD_LABEL[p.method] ?? p.method}` },
              { key: 'amount', header: 'Amount', className: 'text-right', render: (p) => <span className="font-mono text-mono-md tabular-nums">{money(p.amount)}</span> },
              {
                key: 'status',
                header: 'Status',
                render: (p) => (
                  <span className="flex flex-col items-end md:items-start gap-xs">
                    <StatusBadge status={p.status} />
                    {p.failureReason && <span className="font-body text-label-sm text-error">{p.failureReason}</span>}
                  </span>
                ),
              },
            ]}
          />
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
