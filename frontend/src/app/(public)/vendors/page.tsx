'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import type { Category, Paginated, VendorCard as Vendor } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { Button } from '@/components/ui/Button';
import { Pagination } from '@/components/ui/Navigation';
import { CardSkeletonGrid, EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import { VendorCard } from '@/components/domain/VendorCard';
import { cn } from '@/lib/cn';

const SORTS = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Top rated' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];

const field =
  'w-full rounded border border-cream-border bg-cream-surface px-md py-sm font-body text-body-md text-brown placeholder:text-brown-muted focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy';
const label = 'flex flex-col gap-xs font-label text-label-lg text-brown';

function VendorSearch() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const get = (k: string) => params.get(k) ?? '';

  const [q, setQ] = useState(get('q'));
  const debouncedQ = useDebounced(q, 350);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { data: cats } = useApi<{ categories: Category[] }>('/categories');

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    const s = next.toString();
    router.replace(`${pathname}${s ? `?${s}` : ''}`, { scroll: false });
  };

  useEffect(() => {
    if (debouncedQ !== get('q')) update({ q: debouncedQ.trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedQ]);

  const query = qs({
    q: get('q'),
    category: get('category'),
    city: get('city'),
    date: get('date'),
    guests: get('guests'),
    maxPrice: get('maxPrice'),
    sort: get('sort') || 'recommended',
    page: get('page') || 1,
    limit: 12,
  });
  const { data, error, loading, reload } = useApi<{ vendors: Vendor[]; meta: Paginated }>(`/vendors${query}`);
  const activeFilters = ['category', 'city', 'date', 'guests', 'maxPrice'].filter((k) => get(k)).length;
  const today = new Date().toISOString().slice(0, 10);

  const filters = (
    <div className="flex flex-col gap-md">
      <label className={label}>
        Service category
        <select className={field} value={get('category') || 'all'} onChange={(e) => update({ category: e.target.value === 'all' ? '' : e.target.value })}>
          <option value="all">All Categories</option>
          {cats?.categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name} ({c.vendorCount ?? 0})
            </option>
          ))}
        </select>
      </label>
      <label className={label}>
        Location
        <input className={field} placeholder="City or service area" defaultValue={get('city')} onBlur={(e) => e.target.value.trim() !== get('city') && update({ city: e.target.value.trim() })} onKeyDown={(e) => e.key === 'Enter' && update({ city: (e.target as HTMLInputElement).value.trim() })} />
      </label>
      <label className={label}>
        Event date
        <input type="date" min={today} className={field} value={get('date')} onChange={(e) => update({ date: e.target.value })} />
      </label>
      <label className={label}>
        Guest count
        <input type="number" min={1} inputMode="numeric" className={field} placeholder="e.g. 300" defaultValue={get('guests')} onBlur={(e) => e.target.value !== get('guests') && update({ guests: e.target.value })} />
      </label>
      <label className={label}>
        Max starting price (₹)
        <input type="number" min={1} inputMode="numeric" className={field} placeholder="Any" defaultValue={get('maxPrice')} onBlur={(e) => e.target.value !== get('maxPrice') && update({ maxPrice: e.target.value })} />
      </label>
      {activeFilters > 0 && (
        <Button variant="outline-light" size="sm" onClick={() => router.replace(get('q') ? `${pathname}?q=${encodeURIComponent(get('q'))}` : pathname)}>
          Clear filters
        </Button>
      )}
    </div>
  );

  return (
    <section className="max-w-7xl mx-auto px-md md:px-lg py-xl md:py-2xl">
      <div className="flex flex-col gap-sm mb-xl">
        <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream">Find vendors</h1>
        <p className="font-body text-body-lg text-cream-muted">Browse approved service providers. Availability is confirmed per event date and guest capacity before booking.</p>
      </div>

      <div className="flex flex-col md:flex-row gap-md mb-lg">
        <div className="relative flex-1">
          <Icon name="search" className="absolute left-md top-1/2 -translate-y-1/2 text-brown-muted pointer-events-none" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search vendors, services or packages"
            aria-label="Search vendors"
            className={cn(field, 'pl-2xl')}
          />
        </div>
        <div className="flex gap-sm">
          <select aria-label="Sort vendors" className={cn(field, 'md:w-56')} value={get('sort') || 'recommended'} onChange={(e) => update({ sort: e.target.value === 'recommended' ? '' : e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <Button variant="outline" className="lg:hidden shrink-0" icon="tune" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
            Filters{activeFilters ? ` (${activeFilters})` : ''}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
        <aside className={cn('lg:col-span-3 bg-cream text-brown rounded-xl border border-cream-border p-lg lg:sticky lg:top-24', !filtersOpen && 'hidden lg:block')} aria-label="Filters">
          <h2 className="font-title text-title-md text-brown mb-md">Filters</h2>
          {filters}
        </aside>

        <div className="lg:col-span-9" aria-live="polite">
          {loading && !data ? (
            <CardSkeletonGrid count={6} />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : !data?.vendors.length ? (
            <EmptyState
              icon="search_off"
              title="No matching vendors found"
              description="Try adjusting your location, date, category or budget filters to see more providers."
              action={{ label: 'Clear all filters', onClick: () => router.replace(pathname) }}
            />
          ) : (
            <>
              <p className="font-body text-body-md text-cream-muted mb-md">
                {data.meta.total} vendor{data.meta.total === 1 ? '' : 's'} found
              </p>
              <div className={cn('grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-lg items-stretch transition-opacity', loading && 'opacity-60')}>
                {data.vendors.map((v) => (
                  <VendorCard key={v.id} vendor={v} />
                ))}
              </div>
              <Pagination meta={data.meta} onPage={(p) => update({ page: String(p) })} />
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export default function VendorsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <VendorSearch />
    </Suspense>
  );
}
