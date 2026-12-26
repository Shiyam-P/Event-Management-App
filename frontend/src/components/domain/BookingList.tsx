'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import type { Paginated } from '@/lib/types';
import { Input } from '@/components/ui/Field';
import { Pagination, Tabs } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { BookingRow, type BookingListItem } from './BookingRow';

type Tab = 'upcoming' | 'past' | 'cancelled' | 'all';

const EMPTY: Record<Tab, string> = {
  upcoming: 'No upcoming service bookings.',
  past: 'No past bookings yet.',
  cancelled: 'No cancelled bookings.',
  all: 'No bookings yet.',
};

/** Tabbed, searchable booking list shared by customer, vendor and coordinator views. */
export function BookingList({ basePath, perspective, emptyAction }: { basePath: string; perspective: 'customer' | 'vendor' | 'staff'; emptyAction?: { label: string; href: string } }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'upcoming';
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ bookings: BookingListItem[]; meta: Paginated }>(`/bookings${qs({ tab, q: dq, page, limit: 10 })}`);

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-md mb-lg">
        <Tabs
          tabs={[
            { value: 'upcoming', label: 'Upcoming' },
            { value: 'past', label: 'Past' },
            { value: 'cancelled', label: 'Cancelled' },
            { value: 'all', label: 'All' },
          ]}
          value={tab}
          onChange={(t) => {
            setPage(1);
            router.replace(`${pathname}?tab=${t}`, { scroll: false });
          }}
        />
        <Input
          icon="search"
          type="search"
          placeholder={perspective === 'customer' ? 'Search by reference, event or vendor' : 'Search by reference, event or customer'}
          aria-label="Search bookings"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          wrapperClassName="lg:w-80"
        />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.bookings.length ? (
        <EmptyState icon="event_available" title={dq ? 'No bookings match your search' : EMPTY[tab]} action={!dq ? emptyAction : undefined} />
      ) : (
        <>
          <div className="flex flex-col gap-md">
            {data.bookings.map((b) => (
              <BookingRow key={b.id} b={b} href={`${basePath}/${b.id}`} perspective={perspective} />
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
