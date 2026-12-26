'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, priceWithBasis } from '@/lib/format';
import type { ServicePackage } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { Badge } from '@/components/ui/Badge';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { FormAlert } from '@/components/ui/Field';
import { CATEGORY_ICON, VendorCover, WishlistButton } from '@/components/domain/VendorCard';
import { MonthCalendar, isoDayKey } from '@/components/domain/MonthCalendar';
import { ReportButton } from '@/components/domain/ReportDialog';

interface VendorDetail {
  id: string;
  slug: string;
  businessName: string;
  tagline: string | null;
  description: string | null;
  city: string | null;
  serviceAreas: string[];
  coverImageUrl: string | null;
  portfolioUrls: string[];
  yearsInBusiness: number | null;
  maxGuestCapacity: number | null;
  serviceTerms: string | null;
  cancellationPolicy: string | null;
  setupRequirements: string | null;
  verified: boolean;
  isFavorite: boolean;
  isPreview: boolean;
  verificationStatus: string;
  ratingAvg: number;
  ratingCount: number;
  categories: { id: string; name: string; slug: string; icon: string }[];
  packages: ServicePackage[];
  blockedDates: string[];
  reviews: { id: string; rating: number; comment: string | null; createdAt: string; customer: { name: string } }[];
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex" aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon key={i} name="star" filled={value >= i - 0.25} className={value >= i - 0.25 ? 'text-orange text-[18px]' : 'text-cream-border text-[18px]'} />
      ))}
    </span>
  );
}

function PackageCard({ pkg, requestHref, canRequest }: { pkg: ServicePackage; requestHref: string; canRequest: boolean }) {
  return (
    <article className="bg-cream-surface rounded-lg border border-cream-border p-lg flex flex-col gap-md">
      <header className="flex items-start justify-between gap-md">
        <div>
          <span className="font-label text-label-sm text-burgundy">{pkg.category.name}</span>
          <h3 className="font-title text-title-md text-brown mt-xs">{pkg.name}</h3>
        </div>
        <div className="text-right shrink-0">
          <span className="block font-label text-label-sm text-brown-muted">From</span>
          <span className="font-mono text-mono-md text-brown tabular-nums">{priceWithBasis(pkg.price, pkg.pricingBasis)}</span>
        </div>
      </header>
      {pkg.description && <p className="font-body text-body-md text-brown-muted">{pkg.description}</p>}
      {(pkg.minGuests || pkg.maxGuests) && (
        <p className="font-body text-label-sm text-brown-muted flex items-center gap-xs">
          <Icon name="groups" className="text-[18px]" />
          {pkg.minGuests && pkg.maxGuests ? `${pkg.minGuests}–${pkg.maxGuests} guests` : pkg.maxGuests ? `Up to ${pkg.maxGuests} guests` : `Minimum ${pkg.minGuests} guests`}
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        {pkg.inclusions.length > 0 && (
          <div>
            <h4 className="font-label text-label-sm text-brown mb-xs">Included</h4>
            <ul className="flex flex-col gap-xs">
              {pkg.inclusions.map((i) => (
                <li key={i} className="flex items-start gap-xs font-body text-body-md text-brown">
                  <Icon name="check" className="text-success text-[18px] mt-[2px]" /> {i}
                </li>
              ))}
            </ul>
          </div>
        )}
        {pkg.exclusions.length > 0 && (
          <div>
            <h4 className="font-label text-label-sm text-brown mb-xs">Not included</h4>
            <ul className="flex flex-col gap-xs">
              {pkg.exclusions.map((i) => (
                <li key={i} className="flex items-start gap-xs font-body text-body-md text-brown-muted">
                  <Icon name="close" className="text-[18px] mt-[2px]" /> {i}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {pkg.highlights.length > 0 && (
        <div className="flex flex-wrap gap-xs">
          {pkg.highlights.map((h) => (
            <Badge key={h} tone="brand" icon="star">
              {h}
            </Badge>
          ))}
        </div>
      )}
      {canRequest && (
        <div className="flex flex-wrap items-center justify-between gap-sm pt-sm border-t border-cream-border">
          <span className="font-body text-label-sm text-brown-muted">Final price is confirmed in an itemized quotation.</span>
          <ButtonLink href={requestHref} size="sm" variant="secondary">
            Request Quotation
          </ButtonLink>
        </div>
      )}
      <ReportButton targetType="PACKAGE" targetId={pkg.id} subject={pkg.name} label="Report package" className="self-end text-brown hover:bg-cream-muted" />
    </article>
  );
}

export default function VendorProfilePage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ vendor: VendorDetail }>(`/vendors/${slug}`);
  const [activeImage, setActiveImage] = useState(0);
  const v = data?.vendor;
  const blocked = useMemo(() => new Set((v?.blockedDates ?? []).map(isoDayKey)), [v]);

  if (loading)
    return (
      <section className="max-w-7xl mx-auto px-md md:px-lg py-xl">
        <Skeleton className="aspect-[21/9] w-full rounded-xl bg-brown-elevated" />
        <Skeleton className="h-10 w-1/2 mt-lg bg-brown-elevated" />
        <Skeleton className="h-5 w-1/3 mt-sm bg-brown-elevated" />
      </section>
    );
  if (error || !v)
    return (
      <section className="max-w-3xl mx-auto px-md py-2xl">
        <ErrorState error={error} onRetry={reload} title={error?.status === 404 ? 'Vendor not found' : undefined} />
        <div className="text-center mt-lg">
          <ButtonLink href="/vendors" variant="outline">
            Browse vendors
          </ButtonLink>
        </div>
      </section>
    );

  const canRequest = !user || user.role === 'CUSTOMER';
  const requestHref = (categoryId?: string) => {
    const target = `/customer/events/new?vendor=${v.slug}${categoryId ? `&category=${categoryId}` : ''}`;
    return user ? target : `/login?next=${encodeURIComponent(target)}`;
  };
  const images = [v.coverImageUrl, ...v.portfolioUrls.filter((u) => u !== v.coverImageUrl)].filter(Boolean) as string[];
  const primaryIcon = CATEGORY_ICON[v.categories[0]?.slug ?? ''] ?? 'storefront';

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: v.businessName, text: v.tagline ?? undefined, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied to clipboard.', 'success');
      }
    } catch {
      /* user dismissed the share sheet */
    }
  };

  return (
    <article className="max-w-7xl mx-auto px-md md:px-lg py-xl md:py-2xl">
      <nav aria-label="Breadcrumb" className="mb-md">
        <ol className="flex flex-wrap items-center gap-xs font-body text-body-md text-cream-muted">
          <li>
            <Link href="/vendors" className="hover:text-cream">
              Vendors
            </Link>
          </li>
          {v.categories[0] && (
            <li className="flex items-center gap-xs">
              <Icon name="chevron_right" className="text-[16px]" />
              <Link href={`/vendors?category=${v.categories[0].slug}`} className="hover:text-cream">
                {v.categories[0].name}
              </Link>
            </li>
          )}
          <li className="flex items-center gap-xs">
            <Icon name="chevron_right" className="text-[16px]" />
            <span aria-current="page" className="text-cream">
              {v.businessName}
            </span>
          </li>
        </ol>
      </nav>

      {v.isPreview && (
        <div className="mb-lg">
          <FormAlert tone="warning" message={`Preview only — this profile is not public yet (status: ${v.verificationStatus.replace(/_/g, ' ').toLowerCase()}).`} />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl">
        <div className="lg:col-span-8 flex flex-col gap-xl">
          <div className="flex flex-col gap-sm">
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-brown-muted bg-brown-deep">
              <VendorCover src={images[activeImage] ?? null} alt={`${v.businessName} portfolio image ${activeImage + 1}`} icon={primaryIcon} eager />
            </div>
            {images.length > 1 && (
              <div className="flex gap-sm overflow-x-auto" role="tablist" aria-label="Portfolio images">
                {images.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    role="tab"
                    aria-selected={i === activeImage}
                    aria-label={`Show image ${i + 1}`}
                    onClick={() => setActiveImage(i)}
                    className={`w-24 aspect-video rounded overflow-hidden border-2 shrink-0 ${i === activeImage ? 'border-orange' : 'border-transparent opacity-70 hover:opacity-100'}`}
                  >
                    <VendorCover src={src} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <header className="flex flex-col gap-sm">
            <div className="flex flex-wrap items-center gap-sm">
              {v.categories.map((c) => (
                <span key={c.id} className="font-label text-label-sm text-cream-muted">
                  {c.name}
                </span>
              ))}
              {v.verified && (
                <Badge tone="success" icon="verified">
                  Verified
                </Badge>
              )}
            </div>
            <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream">{v.businessName}</h1>
            {v.tagline && <p className="font-body text-body-lg text-cream-muted">{v.tagline}</p>}
            <div className="flex flex-wrap items-center gap-md font-body text-body-md text-cream-muted">
              <span className="inline-flex items-center gap-xs">
                <Icon name="location_on" className="text-[18px]" />
                {[v.city, ...v.serviceAreas.filter((a) => a !== v.city)].filter(Boolean).join(', ')}
              </span>
              {v.maxGuestCapacity && (
                <span className="inline-flex items-center gap-xs">
                  <Icon name="groups" className="text-[18px]" /> Up to {v.maxGuestCapacity} guests
                </span>
              )}
              {v.yearsInBusiness ? (
                <span className="inline-flex items-center gap-xs">
                  <Icon name="workspace_premium" className="text-[18px]" /> {v.yearsInBusiness} years in business
                </span>
              ) : null}
              {v.ratingCount > 0 && (
                <span className="inline-flex items-center gap-xs">
                  <Icon name="star" filled className="text-[18px] text-orange" /> {Number(v.ratingAvg).toFixed(1)} ({v.ratingCount})
                </span>
              )}
            </div>
          </header>

          {v.description && (
            <section className="bg-cream text-brown rounded-xl border border-cream-border p-lg">
              <h2 className="font-title text-headline-sm text-brown mb-sm">About</h2>
              <p className="font-body text-body-md text-brown-muted whitespace-pre-line">{v.description}</p>
            </section>
          )}

          <section aria-labelledby="packages-heading">
            <h2 id="packages-heading" className="font-headline text-headline-md text-cream mb-md">
              Service packages
            </h2>
            {v.packages.length ? (
              <div className="flex flex-col gap-md bg-cream rounded-xl border border-cream-border p-md md:p-lg">
                {v.packages.map((p) => (
                  <PackageCard key={p.id} pkg={p} canRequest={canRequest} requestHref={requestHref(p.category.id)} />
                ))}
              </div>
            ) : (
              <p className="font-body text-body-md text-cream-muted">This vendor hasn&apos;t published any packages yet.</p>
            )}
          </section>

          {(v.serviceTerms || v.cancellationPolicy || v.setupRequirements) && (
            <section className="bg-cream text-brown rounded-xl border border-cream-border p-lg flex flex-col gap-md">
              <h2 className="font-title text-headline-sm text-brown">Policies</h2>
              {(
                [
                  ['Service terms', v.serviceTerms],
                  ['Cancellation policy', v.cancellationPolicy],
                  ['Setup requirements', v.setupRequirements],
                ] as const
              )
                .filter(([, t]) => t)
                .map(([label, text]) => (
                  <div key={label}>
                    <h3 className="font-label text-label-lg text-brown">{label}</h3>
                    <p className="font-body text-body-md text-brown-muted mt-xs whitespace-pre-line">{text}</p>
                  </div>
                ))}
            </section>
          )}

          <section aria-labelledby="reviews-heading">
            <h2 id="reviews-heading" className="font-headline text-headline-md text-cream mb-md">
              Reviews
            </h2>
            {v.reviews.length ? (
              <ul className="flex flex-col gap-md">
                {v.reviews.map((r) => (
                  <li key={r.id} className="bg-cream text-brown rounded-xl border border-cream-border p-lg">
                    <div className="flex items-center justify-between gap-md">
                      <span className="font-label text-label-lg text-brown">{r.customer.name}</span>
                      <span className="font-body text-label-sm text-brown-muted">{fmtDate(r.createdAt)}</span>
                    </div>
                    <Stars value={r.rating} />
                    {r.comment && <p className="font-body text-body-md text-brown-muted mt-xs">{r.comment}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-body text-body-md text-cream-muted">No reviews yet. Reviews are written by customers after a completed booking.</p>
            )}
          </section>
        </div>

        <aside className="lg:col-span-4 flex flex-col gap-lg">
          <div className="bg-cream text-brown rounded-xl border border-cream-border p-lg flex flex-col gap-md lg:sticky lg:top-24">
            <div>
              <span className="block font-label text-label-sm text-brown-muted">Starting package</span>
              <span className="font-mono text-mono-md text-brown text-[22px] tabular-nums">
                {priceWithBasis(v.packages[0]?.price ?? null, v.packages[0]?.pricingBasis ?? null)}
              </span>
            </div>
            {canRequest ? (
              <ButtonLink href={requestHref(v.categories[0]?.id)} className="w-full" icon="request_quote">
                Request Quotation
              </ButtonLink>
            ) : (
              <p className="font-body text-body-md text-brown-muted">Quotation requests are made from customer accounts.</p>
            )}
            <div className="flex gap-sm">
              <Button variant="outline-light" className="flex-1" icon="share" onClick={share}>
                Share
              </Button>
              <WishlistButton vendorId={v.id} name={v.businessName} initial={v.isFavorite} />
            </div>
            <p className="font-body text-label-sm text-brown-muted">
              Contact details are shared once a booking is confirmed. Your Platform Coordinator handles communication until then.
            </p>
            <div className="pt-md border-t border-cream-border">
              <h2 className="font-title text-title-md text-brown mb-sm">Availability</h2>
              <MonthCalendar blocked={blocked} />
              <p className="font-body text-label-sm text-brown-muted mt-sm">Final availability is confirmed in the vendor&apos;s quotation.</p>
            </div>
            <ReportButton targetType="VENDOR" targetId={v.id} subject={v.businessName} label="Report vendor" className="self-start text-brown hover:bg-cream-muted" />
          </div>
        </aside>
      </div>
    </article>
  );
}
