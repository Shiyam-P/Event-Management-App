import { fmtDateTime, humanize } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';

const STEPS = [
  { status: 'PAYMENT_PENDING', label: 'Accepted', icon: 'handshake' },
  { status: 'CONFIRMED', label: 'Confirmed', icon: 'verified' },
  { status: 'IN_PROGRESS', label: 'In progress', icon: 'pending' },
  { status: 'COMPLETED', label: 'Completed', icon: 'task_alt' },
];

export function BookingProgress({ status }: { status: string }) {
  if (status === 'CANCELLED')
    return (
      <div className="flex items-center gap-sm rounded-lg bg-error-surface text-error px-md py-sm font-label text-label-lg" role="status">
        <Icon name="cancel" /> This service booking was cancelled
      </div>
    );
  const current = STEPS.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-4 gap-xs" aria-label="Booking progress">
      {STEPS.map((s, i) => {
        const done = i <= current;
        return (
          <li key={s.status} className="flex flex-col items-center gap-xs text-center" aria-current={i === current ? 'step' : undefined}>
            <span className={cn('relative w-full flex items-center justify-center')}>
              {i > 0 && <span className={cn('absolute right-1/2 w-full h-0.5 top-1/2 -translate-y-1/2', i <= current ? 'bg-success' : 'bg-cream-border')} aria-hidden="true" />}
              <span className={cn('relative z-10 w-9 h-9 rounded-full flex items-center justify-center', done ? 'bg-success text-on-success' : 'bg-cream-muted text-brown-muted')}>
                <Icon name={s.icon} className="text-[18px]" />
              </span>
            </span>
            <span className={cn('font-label text-label-sm', done ? 'text-brown' : 'text-brown-muted')}>{s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

export interface BookingUpdateItem {
  id: string;
  status: string | null;
  note: string;
  createdAt: string;
  author: { fullName: string; role: string };
}

export function UpdateFeed({ updates }: { updates: BookingUpdateItem[] }) {
  if (!updates.length) return <p className="font-body text-body-md text-brown-muted">No updates yet. Progress notes from the vendor and coordinator will appear here.</p>;
  return (
    <ol className="relative flex flex-col gap-md pl-lg before:absolute before:left-[7px] before:top-1 before:bottom-1 before:w-0.5 before:bg-cream-border">
      {[...updates].reverse().map((u) => (
        <li key={u.id} className="relative">
          <span className={cn('absolute -left-lg top-1 w-4 h-4 rounded-full border-2 border-cream', u.status ? 'bg-burgundy' : 'bg-brown-muted')} aria-hidden="true" />
          <div className="flex flex-wrap items-center gap-x-sm gap-y-xs">
            {u.status && <span className="font-label text-label-sm text-burgundy">{humanize(u.status)}</span>}
            <span className="font-body text-label-sm text-brown-muted">
              {u.author.fullName} · {humanize(u.author.role)} · {fmtDateTime(u.createdAt)}
            </span>
          </div>
          <p className="font-body text-body-md text-brown mt-xs">{u.note}</p>
        </li>
      ))}
    </ol>
  );
}
