'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { priceWithBasis } from '@/lib/format';
import type { VendorCard as Vendor } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';

export function useWishlistToggle(vendorId: string, initial: boolean, onChange?: (v: boolean) => void) {
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const [fav, setFav] = useState(initial);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!user) return router.push(`/login?next=${encodeURIComponent(pathname)}`);
    if (user.role !== 'CUSTOMER') return toast('Only customer accounts can save vendors.', 'info');
    const next = !fav;
    setFav(next);
    setBusy(true);
    try {
      if (next) await api.post(`/wishlist/${vendorId}`);
      else await api.delete(`/wishlist/${vendorId}`);
      onChange?.(next);
      toast(next ? 'Saved to your wishlist.' : 'Removed from your wishlist.');
    } catch (err) {
      setFav(!next);
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };
  return { fav, toggle, busy };
}

export function WishlistButton({ vendorId, name, initial, onChange, className }: { vendorId: string; name: string; initial: boolean; onChange?: (v: boolean) => void; className?: string }) {
  const { fav, toggle, busy } = useWishlistToggle(vendorId, initial, onChange);
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-label={fav ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      aria-pressed={fav}
      className={cn(
        'inline-flex items-center justify-center w-10 h-10 rounded-full bg-cream border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange transition-colors duration-state-change',
        fav ? 'text-burgundy border-burgundy' : 'text-brown border-cream-border hover:border-burgundy',
        className,
      )}
    >
      <span className="font-title text-title-md">{fav ? '♥' : '♡'}</span>
    </button>
  );
}

export function VendorCover({ src, alt, icon = 'storefront', className, eager }: { src: string | null; alt: string; icon?: string; className?: string; eager?: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (!src || failedSrc === src) {
    return (
      <div className={cn('w-full h-full flex items-center justify-center bg-brown-elevated text-cream-muted', className)} role="img" aria-label={alt}>
        <Icon name={icon} className="text-[56px]" />
      </div>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailedSrc(src)}
      className={cn('w-full h-full object-cover', className)}
    />
  );
}

const CATEGORY_ICON: Record<string, string> = {
  'food-catering': 'restaurant',
  decoration: 'celebration',
  photography: 'photo_camera',
  venue: 'location_city',
  'sound-and-lighting': 'speaker',
  transportation: 'directions_car',
};

export function VendorCard({ vendor, onFavoriteChange }: { vendor: Vendor; onFavoriteChange?: (v: boolean) => void }) {
  const primary = vendor.categories[0];
  const areas = (vendor.serviceAreas.length ? vendor.serviceAreas : [vendor.city ?? '']).filter(Boolean).slice(0, 2).join(' & ');
  const detail = vendor.maxGuestCapacity ? `Up to ${vendor.maxGuestCapacity} guests` : vendor.tagline;

  return (
    <article className={cn('bg-cream text-brown rounded-xl border border-cream-border overflow-hidden flex flex-col justify-between shadow-sm group transition-shadow duration-card-hover ease-card-hover hover:shadow-md', vendor.unavailable && 'opacity-75')}>
      <div>
        <div className="relative aspect-video w-full bg-cream-muted overflow-hidden">
          <VendorCover
            src={vendor.coverImageUrl}
            alt={`${vendor.businessName} — ${primary?.name ?? 'event services'}`}
            icon={CATEGORY_ICON[primary?.slug ?? ''] ?? 'storefront'}
            className="transition-transform duration-card-hover ease-card-hover group-hover:scale-105"
          />
          <WishlistButton vendorId={vendor.id} name={vendor.businessName} initial={vendor.isFavorite} onChange={onFavoriteChange} className="absolute top-md right-md" />
        </div>
        <div className="p-lg flex flex-col gap-sm">
          <header className="flex items-start justify-between gap-sm">
            <div className="min-w-0">
              <span className="font-label text-label-sm text-burgundy">{vendor.categories.map((c) => c.name).join(' · ')}</span>
              <h3 className="font-title text-title-md text-brown mt-xs">{vendor.businessName}</h3>
            </div>
            {vendor.unavailable ? (
              <span role="status" className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-cream-muted text-brown font-label text-label-sm shrink-0">
                <Icon name="block" className="text-label-lg" />
                Unavailable
              </span>
            ) : (
              vendor.verified && (
                <span role="status" className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-success-surface text-success font-label text-label-sm shrink-0">
                  <Icon name="verified" className="text-label-lg" />
                  Verified
                </span>
              )
            )}
          </header>
          <p className="font-body text-body-md text-brown-muted line-clamp-2">
            {areas}
            {detail ? ` • ${detail}` : ''}
          </p>
          {vendor.ratingCount > 0 && (
            <p className="flex items-center gap-xs font-body text-label-sm text-brown-muted">
              <Icon name="star" filled className="text-[16px] text-orange" />
              <span className="font-label text-brown">{Number(vendor.ratingAvg).toFixed(1)}</span> ({vendor.ratingCount} review{vendor.ratingCount === 1 ? '' : 's'})
            </p>
          )}
        </div>
      </div>
      <div className="px-lg pb-lg">
        <div className="pt-md border-t border-cream-border flex items-center justify-between gap-sm">
          <div>
            <span className="block font-label text-label-sm text-brown-muted">Starting package</span>
            <span className="font-mono text-mono-md text-brown tabular-nums">{priceWithBasis(vendor.startingPrice, vendor.startingPriceBasis)}</span>
          </div>
          <Link
            href={`/vendors/${vendor.slug}`}
            className="px-md py-sm rounded border border-brown-muted text-brown hover:bg-cream-muted group-hover:border-burgundy font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            View Vendor
          </Link>
        </div>
      </div>
    </article>
  );
}

export { CATEGORY_ICON };
