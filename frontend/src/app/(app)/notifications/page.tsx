'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage, qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { timeAgo, fmtDateTime } from '@/lib/format';
import type { Notification, Paginated } from '@/lib/types';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

const TYPE_ICON: Record<string, string> = {
  MESSAGE: 'forum',
  QUOTATION_RECEIVED: 'request_quote',
  QUOTATION_REVISED: 'edit_note',
  QUOTATION_ACCEPTED: 'handshake',
  BOOKING_CREATED: 'book_online',
  BOOKING_CONFIRMED: 'verified',
  BOOKING_CANCELLED: 'event_busy',
  BOOKING_UPDATED: 'update',
  PAYMENT_UPDATE: 'payments',
  INVITATION_RECEIVED: 'mail',
  EVENT_UPDATE: 'event',
  VENDOR_VERIFICATION: 'verified_user',
  COORDINATOR_ASSIGNED: 'support_agent',
  REFUND_UPDATE: 'currency_exchange',
  REPORT_UPDATE: 'flag',
  SYSTEM: 'info',
};

export default function NotificationsPage() {
  const router = useRouter();
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload, setData } = useApi<{ notifications: Notification[]; meta: Paginated; unreadCount: number }>(
    `/notifications${qs({ unread: filter === 'unread' ? 'true' : undefined, page, limit: 20 })}`,
  );

  const markRead = async (n: Notification) => {
    if (!n.readAt) {
      setData((d) => (d ? { ...d, unreadCount: Math.max(d.unreadCount - 1, 0), notifications: d.notifications.map((x) => (x.id === n.id ? { ...x, readAt: new Date().toISOString() } : x)) } : d));
      api.post(`/notifications/${n.id}/read`).catch(() => undefined);
    }
    if (n.link) router.push(n.link);
  };

  const readAll = async () => {
    try {
      await api.post('/notifications/read-all');
      toast('All notifications marked as read.', 'success');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        description={data ? `${data.unreadCount} unread` : undefined}
        actions={
          data?.unreadCount ? (
            <Button variant="outline" icon="done_all" onClick={readAll}>
              Mark all as read
            </Button>
          ) : undefined
        }
      />
      <div className="mb-lg">
        <FilterChips
          label="Filter notifications"
          options={[
            { value: 'all', label: 'All' },
            { value: 'unread', label: 'Unread' },
          ]}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
        />
      </div>
      {loading && !data ? (
        <ListSkeleton rows={6} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.notifications.length ? (
        <EmptyState icon="notifications_off" title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'} description="Updates about quotations, bookings, payments and messages appear here." />
      ) : (
        <>
          <ul className="bg-cream text-brown rounded-xl border border-cream-border divide-y divide-cream-border overflow-hidden">
            {data.notifications.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => markRead(n)} className={cn('w-full text-left p-md flex gap-md hover:bg-cream-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-burgundy', !n.readAt && 'bg-burgundy-tint/50')}>
                  <span className={cn('w-10 h-10 rounded-full flex items-center justify-center shrink-0', n.readAt ? 'bg-cream-muted text-brown-muted' : 'bg-burgundy text-cream')}>
                    <Icon name={TYPE_ICON[n.type] ?? 'notifications'} className="text-[20px]" />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="flex items-center justify-between gap-sm">
                      <span className={cn('font-label text-label-lg', n.readAt ? 'text-brown-muted' : 'text-brown')}>
                        {!n.readAt && <span className="sr-only">Unread: </span>}
                        {n.title}
                      </span>
                      <time dateTime={n.createdAt} title={fmtDateTime(n.createdAt)} className="font-body text-label-sm text-brown-muted shrink-0">
                        {timeAgo(n.createdAt)}
                      </time>
                    </span>
                    <span className="block font-body text-body-md text-brown-muted mt-xs">{n.body}</span>
                  </span>
                  {!n.readAt && <span className="w-2 h-2 rounded-full bg-orange mt-sm shrink-0" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
