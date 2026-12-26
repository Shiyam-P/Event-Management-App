'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth';
import type { Role } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import { PageLoader } from '@/components/ui/States';
import { Logo } from './Logo';
import { NotificationBell, UserMenu } from './UserMenu';

interface NavItem {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
}

const NAV: Record<Role, NavItem[]> = {
  CUSTOMER: [
    { href: '/customer', label: 'Dashboard', icon: 'space_dashboard', exact: true },
    { href: '/customer/events', label: 'My Events', icon: 'event' },
    { href: '/customer/bookings', label: 'Bookings', icon: 'book_online' },
    { href: '/messages', label: 'Messages', icon: 'forum' },
    { href: '/customer/wishlist', label: 'Wishlist', icon: 'favorite' },
    { href: '/vendors', label: 'Find Vendors', icon: 'storefront' },
    { href: '/notifications', label: 'Notifications', icon: 'notifications' },
    { href: '/profile', label: 'Profile', icon: 'person' },
  ],
  VENDOR: [
    { href: '/vendor', label: 'Dashboard', icon: 'space_dashboard', exact: true },
    { href: '/vendor/onboarding', label: 'Profile & Verification', icon: 'verified_user' },
    { href: '/vendor/services', label: 'Services & Packages', icon: 'inventory_2' },
    { href: '/vendor/availability', label: 'Availability', icon: 'calendar_month' },
    { href: '/vendor/invitations', label: 'Invitations', icon: 'mail' },
    { href: '/vendor/quotations', label: 'Quotations', icon: 'request_quote' },
    { href: '/vendor/bookings', label: 'Bookings', icon: 'book_online' },
    { href: '/messages', label: 'Messages', icon: 'forum' },
    { href: '/vendor/analytics', label: 'Analytics', icon: 'monitoring' },
    { href: '/vendor/financials', label: 'Financial Records', icon: 'account_balance_wallet' },
    { href: '/profile', label: 'Settings', icon: 'settings' },
  ],
  COORDINATOR: [
    { href: '/coordinator', label: 'Dashboard', icon: 'space_dashboard', exact: true },
    { href: '/coordinator/events', label: 'Assigned Events', icon: 'assignment' },
    { href: '/coordinator/bookings', label: 'Booking Progress', icon: 'book_online' },
    { href: '/messages', label: 'Messages', icon: 'forum' },
    { href: '/coordinator/issues', label: 'Issues', icon: 'report' },
    { href: '/notifications', label: 'Notifications', icon: 'notifications' },
    { href: '/profile', label: 'Profile', icon: 'person' },
  ],
  ADMIN: [
    { href: '/admin', label: 'Overview', icon: 'space_dashboard', exact: true },
    { href: '/admin/users', label: 'Users & Roles', icon: 'group' },
    { href: '/admin/vendors', label: 'Vendors', icon: 'storefront' },
    { href: '/admin/categories', label: 'Categories', icon: 'category' },
    { href: '/admin/events', label: 'Events', icon: 'event' },
    { href: '/admin/bookings', label: 'Bookings', icon: 'book_online' },
    { href: '/admin/payments', label: 'Payments', icon: 'payments' },
    { href: '/admin/reports', label: 'Reports & Disputes', icon: 'flag' },
    { href: '/admin/audit-logs', label: 'Audit Log', icon: 'history' },
    { href: '/admin/settings', label: 'Platform Settings', icon: 'tune' },
  ],
};

const CUSTOMER_BOTTOM: NavItem[] = [
  { href: '/customer', label: 'Home', icon: 'home', exact: true },
  { href: '/customer/events', label: 'Events', icon: 'event' },
  { href: '/customer/bookings', label: 'Bookings', icon: 'book_online' },
  { href: '/messages', label: 'Messages', icon: 'forum' },
  { href: '/profile', label: 'Profile', icon: 'person' },
];

const isActive = (pathname: string, item: NavItem) => (item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`));

/** Client-side gate for signed-in areas. The API enforces authorization independently. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, user, router, pathname]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
  }, [pathname]);

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-brown">
        <PageLoader />
      </div>
    );
  }

  const nav = NAV[user.role];
  const navList = (
    <ul className="flex flex-col gap-xs">
      {nav.map((item) => {
        const active = isActive(pathname, item);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex items-center gap-sm px-md py-sm rounded font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange',
                active ? 'bg-burgundy text-cream' : 'text-cream-muted hover:bg-brown-elevated hover:text-cream',
              )}
            >
              <Icon name={item.icon} className="text-[20px]" filled={active} />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="min-h-screen bg-brown flex flex-col">
      <header className="sticky top-0 z-40 bg-brown border-b border-brown-muted no-print">
        <div className="px-md md:px-lg h-16 flex items-center justify-between gap-md">
          <div className="flex items-center gap-sm">
            <button
              type="button"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-brown-muted text-cream hover:bg-brown-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
              aria-label={drawer ? 'Close navigation' : 'Open navigation'}
              aria-expanded={drawer}
              onClick={() => setDrawer((d) => !d)}
            >
              <Icon name={drawer ? 'close' : 'menu'} className="text-title-md" />
            </button>
            <Logo />
          </div>
          <div className="flex items-center gap-sm md:gap-md">
            {user.role === 'CUSTOMER' && (
              <Link
                href="/customer/events/new"
                className="hidden sm:inline-flex items-center justify-center gap-sm px-lg py-sm rounded bg-orange hover:bg-orange-hover text-on-orange font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream"
              >
                Create Event
              </Link>
            )}
            <NotificationBell />
            <UserMenu />
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden lg:block w-64 shrink-0 bg-brown-deep border-r border-brown-muted no-print">
          <nav aria-label="Workspace navigation" className="sticky top-16 p-md max-h-[calc(100vh-4rem)] overflow-y-auto">
            {navList}
          </nav>
        </aside>

        {drawer && (
          <div className="lg:hidden fixed inset-0 top-16 z-30 bg-brown-deep/60" onClick={() => setDrawer(false)}>
            <nav aria-label="Workspace navigation" className="w-72 max-w-[85%] h-full bg-brown-deep border-r border-brown-muted p-md overflow-y-auto animate-fade-in" onClick={(e) => e.stopPropagation()}>
              {navList}
            </nav>
          </div>
        )}

        <main id="main" className={cn('flex-1 min-w-0 px-md md:px-lg py-lg md:py-xl', user.role === 'CUSTOMER' && 'pb-24 lg:pb-xl')}>
          <div className="max-w-6xl mx-auto">{children}</div>
        </main>
      </div>

      {user.role === 'CUSTOMER' && (
        <nav aria-label="Customer quick navigation" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-brown-deep border-t border-brown-muted no-print">
          <ul className="grid grid-cols-5">
            {CUSTOMER_BOTTOM.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn('flex flex-col items-center gap-[2px] py-sm font-label text-label-sm', active ? 'text-orange' : 'text-cream-muted')}
                  >
                    <Icon name={item.icon} className="text-[22px]" filled={active} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

/** Restricts a section to specific roles. */
export function RoleGate({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!roles.includes(user.role)) {
    return (
      <div className="bg-cream text-brown rounded-xl border border-cream-border p-2xl text-center flex flex-col items-center gap-md">
        <Icon name="lock" className="text-headline-lg text-brown-muted" />
        <h1 className="font-title text-headline-sm">Access denied</h1>
        <p className="font-body text-body-md text-brown-muted">This area is not available for your account type.</p>
      </div>
    );
  }
  return <>{children}</>;
}
