'use client';

import { useApi } from '@/lib/hooks';
import type { VendorCard as Vendor } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { CardSkeletonGrid, EmptyState, ErrorState } from '@/components/ui/States';
import { VendorCard } from '@/components/domain/VendorCard';

export default function WishlistPage() {
  const { data, error, loading, reload, setData } = useApi<{ vendors: Vendor[] }>('/wishlist');

  return (
    <>
      <PageHeader title="Wishlist" description="Vendors you've saved for later. Add them as a preferred vendor when you create an event." />
      {loading ? (
        <CardSkeletonGrid count={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.vendors.length ? (
        <EmptyState icon="favorite" title="No saved vendors yet" description="Tap the heart on any vendor to save it here." action={{ label: 'Browse vendors', href: '/vendors' }} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-lg items-stretch">
          {data.vendors.map((v) => (
            <VendorCard key={v.id} vendor={v} onFavoriteChange={(fav) => !fav && setData((d) => (d ? { vendors: d.vendors.filter((x) => x.id !== v.id) } : d))} />
          ))}
        </div>
      )}
    </>
  );
}
