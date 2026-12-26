'use client';

import Link from 'next/link';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, money, timeAgo } from '@/lib/format';
import type { Quotation, QuotationStatus } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { FilterChips } from '@/components/ui/Navigation';
import { DataTable } from '@/components/ui/DataTable';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { QuotationValidity } from '@/components/domain/QuotationCard';

type Row = Quotation & {
  serviceRequest: { id: string; category: { name: string }; event: { id: string; title: string; startAt: string; city: string } };
  booking: { id: string; reference: string } | null;
};

const FILTERS: { value: QuotationStatus | ''; label: string }[] = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'SHARED', label: 'With customer' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'NOT_SELECTED', label: 'Not selected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
];

export default function VendorQuotationsPage() {
  const [status, setStatus] = useState<QuotationStatus | ''>('');
  const { data, error, loading, reload } = useApi<{ quotations: Row[] }>(`/vendor/quotations${qs({ status })}`);
  const rows = (data?.quotations ?? []).filter((q) => status === 'SUPERSEDED' || q.status !== 'SUPERSEDED');

  return (
    <>
      <PageHeader title="Quotations" description="Every offer you've drafted or submitted, and where it stands." />
      <div className="mb-lg">
        <FilterChips label="Filter by status" options={FILTERS} value={status} onChange={setStatus} />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !rows.length ? (
        <EmptyState icon="request_quote" title="No quotations here" description="Quotations you prepare from invitations will appear here." action={{ label: 'View invitations', href: '/vendor/invitations' }} />
      ) : (
        <DataTable
          caption="Your quotations"
          rows={rows}
          rowKey={(q) => q.id}
          columns={[
            {
              key: 'event',
              header: 'Event',
              render: (q) => (
                <Link href={q.invitationId ? `/vendor/invitations/${q.invitationId}` : '#'} className="hover:text-burgundy">
                  <span className="block font-label text-label-lg">{q.serviceRequest.event.title}</span>
                  <span className="block font-body text-label-sm text-brown-muted">
                    {q.serviceRequest.category.name} · {fmtDate(q.serviceRequest.event.startAt)} · {q.serviceRequest.event.city}
                  </span>
                </Link>
              ),
            },
            { key: 'ref', header: 'Reference', hideOnMobile: true, render: (q) => <span className="font-mono text-mono-md">{q.reference}</span> },
            { key: 'amount', header: 'Amount', className: 'text-right', render: (q) => <span className="font-mono text-mono-md tabular-nums">{money(q.amount)}</span> },
            { key: 'status', header: 'Status', render: (q) => <StatusBadge status={q.status} /> },
            { key: 'validity', header: 'Validity', hideOnMobile: true, render: (q) => (['DRAFT', 'SUBMITTED', 'SHARED'].includes(q.status) ? <QuotationValidity q={q} /> : '—') },
            {
              key: 'updated',
              header: 'Updated',
              render: (q) =>
                q.booking ? (
                  <Link href={`/vendor/bookings/${q.booking.id}`} className="font-label text-label-sm text-burgundy hover:underline">
                    Booking {q.booking.reference}
                  </Link>
                ) : (
                  <span className="font-body text-label-sm text-brown-muted">{timeAgo(q.submittedAt ?? q.createdAt)}</span>
                ),
            },
          ]}
        />
      )}
    </>
  );
}
