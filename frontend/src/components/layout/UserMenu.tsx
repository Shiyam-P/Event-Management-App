'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth, ROLE_HOME } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { initials, humanize } from '@/lib/format';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';

export function NotificationBell() {
  const { data, reload } = useApi<{ unreadCount: number }>('/notifications/summary');
  useEffect(() => {
    const t = setInterval(reload, 30_000);
    return () => clearInterval(t);
  }, [reload]);
  const count = data?.unreadCount ?? 0;
  return (
    <Link
      href="/notifications"
      aria-label={count ? `Notifications, ${count} unread` : 'Notifications'}
      className="relative inline-flex items-center justify-center w-10 h-10 rounded border border-brown-muted text-cream hover:bg-brown-elevated transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
    >
      <Icon name="notifications" className="text-title-md" />
      {count > 0 && (
        <span className="absolute -top-1 -right-1 min-w-5 h-5 px-xs rounded-full bg-orange text-on-orange font-label text-label-sm flex items-center justify-center tabular-nums">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  );
}

export function UserMenu() {
  const { user, logout } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  if (!user) return null;
  const item = 'flex items-center gap-sm px-md py-sm font-label text-label-lg text-brown hover:bg-cream-muted focus-visible:outline-none focus-visible:bg-cream-muted';

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account menu"
        className="inline-flex items-center gap-sm h-10 pl-xs pr-sm rounded border border-brown-muted text-cream hover:bg-brown-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange"
      >
        <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-burgundy font-label text-label-sm">{initials(user.fullName)}</span>
        <span className="hidden lg:block font-label text-label-lg max-w-[140px] truncate">{user.fullName}</span>
        <Icon name="expand_more" className="text-[18px]" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 mt-sm w-60 bg-cream rounded-lg border border-cream-border shadow-lg py-xs z-50 animate-fade-in">
          <div className="px-md py-sm border-b border-cream-border">
            <p className="font-label text-label-lg text-brown truncate">{user.fullName}</p>
            <p className="font-body text-label-sm text-brown-muted">{humanize(user.role)}</p>
          </div>
          <Link role="menuitem" href={ROLE_HOME[user.role]} className={item} onClick={() => setOpen(false)}>
            <Icon name="dashboard" className="text-[18px]" /> Dashboard
          </Link>
          <Link role="menuitem" href="/profile" className={item} onClick={() => setOpen(false)}>
            <Icon name="person" className="text-[18px]" /> Profile &amp; settings
          </Link>
          <button
            role="menuitem"
            type="button"
            className={`${item} w-full text-left text-error`}
            onClick={() => {
              setOpen(false);
              setConfirm(true);
            }}
          >
            <Icon name="logout" className="text-[18px]" /> Log out
          </button>
        </div>
      )}
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Log out?"
        description="You will need to sign in again to manage your events and bookings."
        confirmLabel="Log out"
        tone="secondary"
        onConfirm={async () => {
          await logout();
          toast('You have been logged out.', 'info');
          router.push('/');
        }}
      />
    </div>
  );
}
