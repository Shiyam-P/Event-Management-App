'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorMessage, qs } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtTime, humanize, initials } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import { Button } from '@/components/ui/Button';
import { ErrorState, ListSkeleton } from '@/components/ui/States';
import type { ApiError } from '@/lib/api';

interface Message {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  sender: { fullName: string; role: string };
  pending?: boolean;
  failed?: boolean;
}

interface Conversation {
  id: string;
  title: string;
  type: string;
  participants: { id: string; name: string; role: string }[];
}

const POLL_MS = 5000;
let tempSeq = 0;

export function ChatThread({ conversationId, className, compact }: { conversationId: string; className?: string; compact?: boolean }) {
  const { user } = useAuth();
  const [convo, setConvo] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const lastAt = useRef<string | null>(null);

  const scrollToEnd = () => requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight }));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<{ conversation: Conversation; messages: Message[] }>(`/conversations/${conversationId}/messages`);
      setConvo(res.conversation);
      setMessages(res.messages);
      lastAt.current = res.messages.at(-1)?.createdAt ?? null;
      scrollToEnd();
    } catch (err) {
      setError(err as ApiError);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!convo) return;
    const t = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await api.get<{ messages: Message[] }>(`/conversations/${conversationId}/messages${qs({ after: lastAt.current })}`);
        if (res.messages.length) {
          setMessages((list) => {
            const ids = new Set(list.map((m) => m.id));
            return [...list, ...res.messages.filter((m) => !ids.has(m.id))];
          });
          lastAt.current = res.messages.at(-1)!.createdAt;
          scrollToEnd();
        }
      } catch {
        /* transient polling errors are ignored; the next tick retries */
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [convo, conversationId]);

  const send = async (body: string, retryId?: string) => {
    const text = body.trim();
    if (!text || !user) return;
    setSendError(null);
    const tempId = retryId ?? `tmp-${++tempSeq}`;
    const optimistic: Message = { id: tempId, body: text, createdAt: new Date().toISOString(), senderId: user.id, sender: { fullName: user.fullName, role: user.role }, pending: true };
    setMessages((list) => (retryId ? list.map((m) => (m.id === retryId ? optimistic : m)) : [...list, optimistic]));
    if (!retryId) setDraft('');
    scrollToEnd();
    try {
      const { message } = await api.post<{ message: Message }>(`/conversations/${conversationId}/messages`, { body: text });
      setMessages((list) => list.map((m) => (m.id === tempId ? message : m)));
      lastAt.current = message.createdAt;
    } catch (err) {
      setMessages((list) => list.map((m) => (m.id === tempId ? { ...m, pending: false, failed: true } : m)));
      setSendError(errorMessage(err));
    }
  };

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState error={error} onRetry={load} />;

  return (
    <div className={cn('flex flex-col bg-cream text-brown rounded-xl border border-cream-border overflow-hidden', compact ? 'h-[480px]' : 'h-full min-h-[480px]', className)}>
      {convo && (
        <header className="px-lg py-md border-b border-cream-border">
          <h2 className="font-title text-title-md text-brown">{convo.title}</h2>
          <p className="font-body text-label-sm text-brown-muted mt-xs">
            {convo.participants
              .filter((p) => p.id !== user?.id)
              .map((p) => `${p.name} (${humanize(p.role)})`)
              .join(', ')}
          </p>
        </header>
      )}
      <div ref={listRef} className="flex-1 overflow-y-auto px-lg py-md flex flex-col gap-sm" aria-live="polite" aria-label="Messages">
        {!messages.length && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-sm text-brown-muted py-xl">
            <Icon name="forum" className="text-headline-lg" />
            <p className="font-body text-body-md">No messages yet. Start the conversation below.</p>
          </div>
        )}
        {messages.map((m, i) => {
          const mine = m.senderId === user?.id;
          const day = fmtDate(m.createdAt);
          const showDay = i === 0 || day !== fmtDate(messages[i - 1].createdAt);
          return (
            <div key={m.id} className="flex flex-col">
              {showDay && <div className="self-center my-sm px-sm py-xs rounded-full bg-cream-muted font-label text-label-sm text-brown-muted">{day}</div>}
              <div className={cn('flex gap-sm max-w-[85%]', mine ? 'self-end flex-row-reverse' : 'self-start')}>
                {!mine && (
                  <span className="w-8 h-8 rounded-full bg-burgundy text-cream flex items-center justify-center font-label text-label-sm shrink-0" aria-hidden="true">
                    {initials(m.sender.fullName)}
                  </span>
                )}
                <div>
                  {!mine && (
                    <span className="block font-label text-label-sm text-brown-muted mb-xs">
                      {m.sender.fullName} · {humanize(m.sender.role)}
                    </span>
                  )}
                  <div className={cn('rounded-lg px-md py-sm font-body text-body-md whitespace-pre-wrap break-words', mine ? 'bg-burgundy text-cream' : 'bg-cream-muted text-brown', m.failed && 'bg-error-surface text-error')}>
                    {m.body}
                  </div>
                  <span className={cn('flex items-center gap-xs font-body text-label-sm text-brown-muted mt-xs', mine && 'justify-end')}>
                    {m.pending ? 'Sending…' : m.failed ? (
                      <button type="button" onClick={() => send(m.body, m.id)} className="text-error underline font-label">
                        Failed — tap to retry
                      </button>
                    ) : (
                      fmtTime(m.createdAt)
                    )}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <form
        className="border-t border-cream-border p-md flex flex-col gap-xs"
        onSubmit={(e) => {
          e.preventDefault();
          send(draft);
        }}
      >
        {sendError && (
          <p role="alert" className="font-body text-label-sm text-error">
            {sendError}
          </p>
        )}
        <div className="flex gap-sm items-end">
          <label className="sr-only" htmlFor={`msg-${conversationId}`}>
            Message
          </label>
          <textarea
            id={`msg-${conversationId}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                send(draft);
              }
            }}
            rows={1}
            maxLength={4000}
            placeholder="Write a message…"
            className="flex-1 resize-none rounded border border-cream-border bg-cream-surface px-md py-sm font-body text-body-md text-brown placeholder:text-brown-muted focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy max-h-32"
          />
          <Button type="submit" variant="secondary" icon="send" disabled={!draft.trim()} aria-label="Send message">
            <span className="hidden sm:inline">Send</span>
          </Button>
        </div>
        <p className="font-body text-label-sm text-brown-muted">Keep payments and contact sharing on EventHub for your protection.</p>
      </form>
    </div>
  );
}
