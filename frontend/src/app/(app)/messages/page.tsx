'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { useApi } from '@/lib/hooks';
import { humanize, timeAgo } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/Page';
import { Icon } from '@/components/ui/Icon';
import { EmptyState, ErrorState, ListSkeleton, PageLoader } from '@/components/ui/States';
import { ChatThread } from '@/components/domain/ChatThread';

interface ConversationItem {
  id: string;
  type: 'EVENT' | 'SERVICE_REQUEST' | 'BOOKING';
  title: string;
  lastMessageAt: string;
  lastMessage: { body: string; createdAt: string; senderId: string } | null;
  participants: { name: string; role: string }[];
  unread: number;
}

const TYPE_ICON = { EVENT: 'event', SERVICE_REQUEST: 'request_quote', BOOKING: 'book_online' };

function Inbox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const active = params.get('c');
  const { data, error, loading, reload, setData } = useApi<{ conversations: ConversationItem[] }>('/conversations');

  useEffect(() => {
    const t = setInterval(() => !document.hidden && reload(), 30000);
    return () => clearInterval(t);
  }, [reload]);

  const open = (id: string) => {
    setData((d) => (d ? { conversations: d.conversations.map((c) => (c.id === id ? { ...c, unread: 0 } : c)) } : d));
    router.replace(`${pathname}?c=${id}`, { scroll: false });
  };

  if (loading && !data) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (!data?.conversations.length)
    return <EmptyState icon="forum" title="No conversations yet" description="Conversations open automatically when a coordinator is assigned to your event, a vendor is invited, or a booking is confirmed." />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-lg lg:h-[calc(100vh-220px)] lg:min-h-[520px]">
      <nav aria-label="Conversations" className={cn('bg-cream text-brown rounded-xl border border-cream-border overflow-y-auto', active && 'hidden lg:block')}>
        <ul className="divide-y divide-cream-border">
          {data.conversations.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => open(c.id)}
                aria-current={c.id === active ? 'true' : undefined}
                className={cn('w-full text-left p-md flex gap-sm hover:bg-cream-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-burgundy', c.id === active && 'bg-burgundy-tint')}
              >
                <Icon name={TYPE_ICON[c.type]} className="text-burgundy mt-[2px]" />
                <span className="flex-1 min-w-0">
                  <span className="flex items-center justify-between gap-sm">
                    <span className={cn('font-label text-label-lg truncate', c.unread ? 'text-brown' : 'text-brown')}>{c.title}</span>
                    {c.lastMessage && <span className="font-body text-label-sm text-brown-muted shrink-0">{timeAgo(c.lastMessage.createdAt)}</span>}
                  </span>
                  <span className="block font-body text-label-sm text-brown-muted truncate mt-xs">{c.participants.map((p) => `${p.name} (${humanize(p.role)})`).join(', ')}</span>
                  <span className="flex items-center justify-between gap-sm mt-xs">
                    <span className={cn('font-body text-body-md truncate', c.unread ? 'text-brown font-semibold' : 'text-brown-muted')}>{c.lastMessage?.body ?? 'No messages yet'}</span>
                    {c.unread > 0 && (
                      <span className="min-w-5 h-5 px-xs rounded-full bg-orange text-on-orange font-label text-label-sm flex items-center justify-center shrink-0" aria-label={`${c.unread} unread`}>
                        {c.unread}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <section className={cn('lg:col-span-2 min-h-0', !active && 'hidden lg:block')}>
        {active ? (
          <div className="flex flex-col gap-sm h-full">
            <button type="button" onClick={() => router.replace(pathname)} className="lg:hidden self-start inline-flex items-center gap-xs font-label text-label-lg text-cream-muted hover:text-cream">
              <Icon name="arrow_back" /> All conversations
            </button>
            <ChatThread key={active} conversationId={active} className="flex-1" />
          </div>
        ) : (
          <div className="h-full bg-cream/5 border border-dashed border-brown-muted rounded-xl flex flex-col items-center justify-center gap-sm text-cream-muted p-xl">
            <Icon name="forum" className="text-headline-lg" />
            <p className="font-body text-body-md">Select a conversation to read messages.</p>
          </div>
        )}
      </section>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <>
      <PageHeader title="Messages" description="Conversations are tied to your events, service requests and bookings." />
      <Suspense fallback={<PageLoader />}>
        <Inbox />
      </Suspense>
    </>
  );
}
