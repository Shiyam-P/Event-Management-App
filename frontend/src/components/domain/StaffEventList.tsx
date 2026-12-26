'use client';

import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import type { Paginated } from '@/lib/types';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { Checkbox, Input } from '@/components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { EventRow, type EventListItem } from './EventBits';

const STATUSES = [
  { value: '', label: 'All' },
  { value: 'PLANNING', label: 'Planning' },
  { value: 'PARTIALLY_CONFIRMED', label: 'Partially confirmed' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function StaffEventList({ basePath, allowUnassigned }: { basePath: string; allowUnassigned?: boolean }) {
  const [status, setStatus] = useState('');
  const [unassigned, setUnassigned] = useState(false);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ events: EventListItem[]; meta: Paginated }>(
    `/events${qs({ status: unassigned ? undefined : status, unassigned: unassigned ? 'true' : undefined, q: dq, page, limit: 10 })}`,
  );

  return (
    <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-lg">
        <div className="flex flex-col gap-sm">
          {!unassigned && (
            <FilterChips
              label="Filter by status"
              options={STATUSES}
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
          )}
          {allowUnassigned && (
            <div className="bg-cream rounded px-md py-xs self-start">
              <Checkbox
                checked={unassigned}
                onChange={(e) => {
                  setUnassigned(e.target.checked);
                  setPage(1);
                }}
                label="Only events without a coordinator"
              />
            </div>
          )}
        </div>
        <Input
          icon="search"
          type="search"
          placeholder="Search title, city or type"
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
        <EmptyState icon="event_busy" title={status || dq || unassigned ? 'No events match your filters' : 'No events yet'} description={status || dq || unassigned ? 'Try another filter or search term.' : 'Submitted events will appear here.'} />
      ) : (
        <>
          <div className="flex flex-col gap-md">
            {data.events.map((e) => (
              <EventRow key={e.id} e={e} href={`${basePath}/${e.id}`} showCustomer />
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
