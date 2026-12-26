'use client';

import Link from 'next/link';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import type { Paginated, VerificationStatus } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Field';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';

interface VendorRow {
  id: string;
  slug: string;
  businessName: string;
  city: string | null;
  verificationStatus: VerificationStatus;
  isFeatured: boolean;
  submittedAt: string | null;
  createdAt: string;
  categories: { name: string }[];
  user: { id: string; email: string; status: string };
  _count: { bookings: number; packages: number };
}

const FILTERS: { value: VerificationStatus | ''; label: string }[] = [
  { value: 'PENDING', label: 'Awaiting review' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'NEEDS_CHANGES', label: 'Changes requested' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'SUSPENDED', label: 'Suspended' },
  { value: 'NOT_STARTED', label: 'Not submitted' },
  { value: '', label: 'All' },
];

export default function AdminVendorsPage() {
  const [status, setStatus] = useState<VerificationStatus | ''>('PENDING');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ vendors: VendorRow[]; meta: Paginated }>(`/admin/vendors${qs({ status, q: dq, page, limit: 15 })}`);

  return (
    <>
      <PageHeader title="Vendors" description="Review registrations, verify business details and manage featured placement." />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-lg">
        <FilterChips label="Filter by verification status" options={FILTERS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
        <Input icon="search" type="search" aria-label="Search vendors" placeholder="Search name or city" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} wrapperClassName="lg:w-72" />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.vendors.length ? (
        <EmptyState icon="storefront" title={status === 'PENDING' ? 'No vendors awaiting review' : 'No vendors found'} description="Try a different filter." />
      ) : (
        <>
          <DataTable
            caption="Vendors"
            rows={data.vendors}
            rowKey={(v) => v.id}
            columns={[
              {
                key: 'name',
                header: 'Vendor',
                render: (v) => (
                  <Link href={`/admin/vendors/${v.id}`} className="hover:text-burgundy">
                    <span className="flex items-center gap-xs font-label text-label-lg">
                      {v.businessName}
                      {v.isFeatured && <Badge tone="brand" icon="star">Featured</Badge>}
                    </span>
                    <span className="block font-body text-label-sm text-brown-muted">
                      {v.city ?? '—'} · {v.categories.map((c) => c.name).join(', ') || 'No categories'}
                    </span>
                  </Link>
                ),
              },
              { key: 'status', header: 'Verification', render: (v) => <StatusBadge status={v.verificationStatus} /> },
              { key: 'account', header: 'Account', hideOnMobile: true, render: (v) => <StatusBadge status={v.user.status} /> },
              { key: 'usage', header: 'Packages / Bookings', hideOnMobile: true, render: (v) => `${v._count.packages} / ${v._count.bookings}` },
              { key: 'submitted', header: 'Submitted', render: (v) => (v.submittedAt ? fmtDate(v.submittedAt) : '—') },
            ]}
            actions={(v) => (
              <ButtonLink href={`/admin/vendors/${v.id}`} size="sm" variant={v.verificationStatus === 'PENDING' ? 'primary' : 'outline-light'}>
                {v.verificationStatus === 'PENDING' ? 'Review' : 'View'}
              </ButtonLink>
            )}
          />
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
