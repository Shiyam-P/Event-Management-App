'use client';

import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import type { Paginated } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { ButtonLink } from '@/components/ui/Button';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { Input } from '@/components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { EventRow, type EventListItem } from '@/components/domain/EventBits';

const STATUSES = [
  { value: '', label: 'All' },
  { value: 'DRAFT', label: 'Drafts' },
  { value: 'PLANNING', label: 'Planning' },
  { value: 'PARTIALLY_CONFIRMED', label: 'Partially confirmed' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function CustomerEventsPage() {
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ events: EventListItem[]; meta: Paginated }>(`/events${qs({ status, q: dq, page, limit: 10 })}`);

  return (
    <>
      <PageHeader
        title="My Events"
        description="Each event groups the services you need. Every service is quoted and booked independently."
        actions={
          <ButtonLink href="/customer/events/new" icon="add">
            Create Event
          </ButtonLink>
        }
      />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-lg">
        <FilterChips
          label="Filter by status"
          options={STATUSES}
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        />
        <Input
          icon="search"
          type="search"
          placeholder="Search events"
          aria-label="Search events"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          wrapperClassName="lg:w-72"
        />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.events.length ? (
        status || dq ? (
          <EmptyState icon="search_off" title="No events match your filters" description="Try another status or search term." />
        ) : (
          <EmptyState icon="celebration" title="No events yet" description="Create an event, choose the services you need and receive quotations from verified vendors." action={{ label: 'Create Event', href: '/customer/events/new' }} />
        )
      ) : (
        <>
          <div className="flex flex-col gap-md">
            {data.events.map((e) => (
              <EventRow key={e.id} e={e} href={`/customer/events/${e.id}`} />
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
