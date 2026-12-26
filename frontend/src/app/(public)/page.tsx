import Link from 'next/link';
import { FeaturedSearch } from '@/components/domain/SearchForm';
import { FeaturedVendors, PopularCategories } from '@/components/domain/LandingSections';

const HERO_IMAGE = '/images/hero.jpg';

const primaryBtn =
  'w-full sm:w-auto inline-flex items-center justify-center gap-sm px-lg py-sm rounded bg-orange hover:bg-orange-hover text-on-orange font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream';
const secondaryBtn =
  'w-full sm:w-auto inline-flex items-center justify-center gap-sm px-lg py-sm rounded bg-burgundy hover:bg-burgundy-hover text-cream font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream';

const STEPS = [
  { step: '01 Plan', title: 'Create one event', body: 'Enter your event date, location, guest count, and expected budget, then select the services you need.' },
  { step: '02 Compare', title: 'Review quotations', body: 'Receive itemized quotations through your assigned Platform Coordinator and choose the right vendor per service.' },
  { step: '03 Book', title: 'Confirm and track', body: 'Confirm each service booking independently, complete payment, and track delivery progress in your workspace.' },
];

export default function HomePage() {
  return (
    <>
      {/* Hero */}
      <section className="max-w-7xl mx-auto px-md md:px-lg py-xl md:py-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-xl items-center">
          <div className="lg:col-span-6 flex flex-col gap-lg">
            <h1 className="font-display text-display-lg-mobile md:text-display-lg text-cream text-balance">Plan your event with the right service providers.</h1>
            <p className="font-body text-body-lg text-cream-muted max-w-prose text-pretty">
              Find catering, decoration, photography and other services for your event. Create one event, compare itemized quotations from verified vendors, and
              track every service booking independently.
            </p>
            <div className="flex flex-wrap items-center gap-md pt-xs">
              <Link href="/customer/events/new" className={primaryBtn}>
                Create Event
              </Link>
              <Link href="/vendors" className={secondaryBtn}>
                Browse Vendors
              </Link>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-brown-muted bg-brown-deep shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={HERO_IMAGE}
                alt="Banquet hall set for an evening reception with chandeliers and cream linen dining tables"
                className="w-full h-full object-cover"
                fetchPriority="high"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Featured Search */}
      <section id="featured-search" className="max-w-7xl mx-auto px-md md:px-lg pb-2xl scroll-mt-20">
        <div className="bg-cream text-brown rounded-xl border border-cream-border p-lg md:p-xl shadow-sm">
          <div className="mb-md">
            <h2 className="font-title text-headline-sm text-brown">Search vendors and service packages</h2>
            <p className="font-body text-body-md text-brown-muted mt-xs">Availability is confirmed per event date and guest capacity before booking.</p>
          </div>
          <FeaturedSearch />
        </div>
      </section>

      {/* Featured Vendors */}
      <section id="featured-vendors" className="max-w-7xl mx-auto px-md md:px-lg pb-section scroll-mt-20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-md mb-xl">
          <div>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream">Featured Vendors</h2>
            <p className="font-body text-body-lg text-cream-muted mt-xs">Browse approved service providers across catering, decoration, photography, and more.</p>
          </div>
          <Link
            href="/vendors"
            className="px-md py-xs rounded border border-brown-muted text-cream hover:bg-brown-elevated font-label text-label-sm transition-colors duration-state-change self-start md:self-auto"
          >
            View all vendors
          </Link>
        </div>
        <FeaturedVendors />
      </section>

      {/* Popular Categories */}
      <section id="popular-categories" className="max-w-7xl mx-auto px-md md:px-lg pb-section scroll-mt-20">
        <div className="mb-xl">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream">Popular Categories</h2>
          <p className="font-body text-body-lg text-cream-muted mt-xs">Select the service categories your event requires under one unified event plan.</p>
        </div>
        <PopularCategories />
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="max-w-7xl mx-auto px-md md:px-lg pb-section scroll-mt-20">
        <div className="bg-brown-elevated rounded-xl border border-brown-muted p-xl md:p-2xl">
          <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream mb-xl">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-xl">
            {STEPS.map((s) => (
              <div key={s.step} className="flex flex-col gap-sm">
                <span className="font-mono text-mono-md text-cream-muted">{s.step}</span>
                <h3 className="font-title text-headline-sm text-cream">{s.title}</h3>
                <p className="font-body text-body-md text-cream-muted">{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Vendor CTA */}
      <section className="max-w-7xl mx-auto px-md md:px-lg pb-section">
        <div className="bg-cream text-brown rounded-xl border border-cream-border p-xl md:p-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-lg">
          <div className="flex flex-col gap-xs max-w-xl">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg text-brown">Provide event services?</h2>
            <p className="font-body text-body-lg text-brown-muted">
              Manage your catering, decoration, photography, or venue packages under one Vendor account and respond to verified event requests.
            </p>
          </div>
          <Link
            href="/register?role=VENDOR"
            className="w-full md:w-auto inline-flex items-center justify-center px-lg py-sm rounded bg-burgundy hover:bg-burgundy-hover text-cream font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
          >
            Register as Vendor
          </Link>
        </div>
      </section>
    </>
  );
}
