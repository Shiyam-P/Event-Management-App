'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAuth, ROLE_HOME } from '@/lib/auth';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import { Logo } from './Logo';
import { NotificationBell, UserMenu } from './UserMenu';

const LINKS = [
  { href: '/#featured-vendors', label: 'Services', section: 'featured-vendors' },
  { href: '/#popular-categories', label: 'Categories', section: 'popular-categories' },
  { href: '/vendors', label: 'Vendors', section: '' },
  { href: '/#how-it-works', label: 'How It Works', section: 'how-it-works' },
];

const linkCls =
  'font-label text-label-lg text-cream hover:text-cream-muted transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange rounded-sm px-xs py-xs';
const linkActiveCls = 'font-label text-label-lg text-cream bg-burgundy rounded px-md py-xs transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange';
const iconBtn =
  'inline-flex items-center justify-center w-10 h-10 rounded border border-brown-muted text-cream hover:bg-brown-elevated transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange';
const outlineBtn =
  'px-md py-sm rounded border border-brown-muted text-cream hover:bg-brown-elevated font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange';
const primaryBtn =
  'inline-flex items-center justify-center gap-sm px-lg py-sm rounded bg-orange hover:bg-orange-hover text-on-orange font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cream';

export function Navbar() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [hash, setHash] = useState('');
  const canCreateEvent = !user || user.role === 'CUSTOMER';

  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [pathname]);

  const activeLabel = (() => {
    if (pathname.startsWith('/vendors')) return 'Vendors';
    const section = hash.replace('#', '');
    return LINKS.find((l) => l.section && l.section === section)?.label ?? null;
  })();

  return (
    <header className="sticky top-0 z-40 bg-brown border-b border-brown-muted">
      <div className="max-w-7xl mx-auto px-md md:px-lg h-16 flex items-center justify-between gap-md">
        <Logo />

        <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-xl">
          {LINKS.map((l) => {
            const active = l.label === activeLabel;
            return (
              <Link key={l.label} href={l.href} aria-current={active ? 'page' : undefined} onClick={() => l.section && setHash(`#${l.section}`)} className={active ? linkActiveCls : linkCls}>
                {l.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-md">
          {loading ? (
            <span className="w-20 h-10" aria-hidden="true" />
          ) : user ? (
            <>
              <NotificationBell />
              <UserMenu />
            </>
          ) : (
            <Link href="/login" className={outlineBtn}>
              Login
            </Link>
          )}
          {canCreateEvent ? (
            <Link href="/customer/events/new" className={primaryBtn}>
              Create Event
            </Link>
          ) : (
            user && (
              <Link href={ROLE_HOME[user.role]} className={primaryBtn}>
                Dashboard
              </Link>
            )
          )}
        </div>

        <div className="flex md:hidden items-center gap-sm">
          <Link href="/vendors" aria-label="Search vendors" className={iconBtn}>
            <Icon name="search" className="text-title-md" />
          </Link>
          <button
            type="button"
            aria-expanded={open}
            aria-controls="mobile-nav-drawer"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setOpen((o) => !o)}
            className={iconBtn}
          >
            <Icon name={open ? 'close' : 'menu'} className="text-title-md" />
          </button>
        </div>
      </div>

      {open && (
        <div id="mobile-nav-drawer" className="md:hidden bg-brown-deep border-t border-brown-muted px-md py-md">
          <nav aria-label="Mobile Navigation" className="flex flex-col gap-sm">
            {LINKS.map((l) => {
              const active = l.label === activeLabel;
              return (
                <Link
                  key={l.label}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    if (l.section) setHash(`#${l.section}`);
                    setOpen(false);
                  }}
                  className={cn('py-sm px-sm rounded font-label text-label-lg', active ? 'bg-burgundy text-cream' : 'text-cream hover:bg-brown-elevated')}
                >
                  {l.label}
                </Link>
              );
            })}
            <div className="pt-sm border-t border-brown-muted flex flex-col gap-sm">
              {user ? (
                <Link href={ROLE_HOME[user.role]} onClick={() => setOpen(false)} className="w-full text-center py-sm rounded border border-brown-muted text-cream font-label text-label-lg">
                  My Dashboard
                </Link>
              ) : (
                <Link href="/login" onClick={() => setOpen(false)} className="w-full text-center py-sm rounded border border-brown-muted text-cream font-label text-label-lg">
                  Login / Register
                </Link>
              )}
              {canCreateEvent && (
                <Link href="/customer/events/new" onClick={() => setOpen(false)} className="w-full text-center py-sm rounded bg-orange text-on-orange font-label text-label-lg">
                  Create Event
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
