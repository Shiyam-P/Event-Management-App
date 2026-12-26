'use client';

import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import type { Category, VendorCard as Vendor } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { CardSkeletonGrid, EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { VendorCard } from './VendorCard';

export function FeaturedVendors() {
  const { data, error, loading, reload } = useApi<{ vendors: Vendor[] }>('/vendors/featured');

  if (loading) return <CardSkeletonGrid count={3} />;
  if (error) return <ErrorState error={error} onRetry={reload} title="Something went wrong" />;
  if (!data?.vendors.length)
    return (
      <EmptyState
        icon="search_off"
        title="No matching vendors found"
        description="Approved vendors will appear here once they publish their service packages."
        action={{ label: 'Browse all vendors', href: '/vendors' }}
      />
    );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg items-stretch">
      {data.vendors.map((v) => (
        <VendorCard key={v.id} vendor={v} />
      ))}
    </div>
  );
}

export function PopularCategories() {
  const { data, error, loading, reload } = useApi<{ categories: Category[] }>('/categories');

  if (loading)
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md" aria-busy="true" aria-label="Loading categories">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="bg-cream rounded-xl border border-cream-border p-lg flex gap-md">
            <Skeleton className="w-7 h-7" />
            <div className="flex-1 flex flex-col gap-sm">
              <Skeleton className="h-5 w-1/2" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  if (error) return <ErrorState error={error} onRetry={reload} />;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md items-stretch">
      {data?.categories.map((c) => (
        <Link
          key={c.id}
          href={`/vendors?category=${c.slug}`}
          className="bg-cream text-brown rounded-xl border border-cream-border hover:border-burgundy p-lg flex items-start gap-md transition-colors duration-card-hover ease-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
        >
          <Icon name={c.icon} className="text-headline-sm text-burgundy shrink-0" />
          <div>
            <h3 className="font-title text-title-md text-brown">{c.name}</h3>
            <p className="font-body text-body-md text-brown-muted mt-xs">{c.description}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}
