'use client';

import { useState } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Server dates are stored at UTC midnight; read the calendar day without timezone drift. */
export const isoDayKey = (iso: string) => iso.slice(0, 10);

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface Props {
  blocked: Set<string>;
  booked?: Map<string, number>;
  onSelect?: (key: string) => void;
  selected?: Set<string>;
  capacity?: number;
}

export function MonthCalendar({ blocked, booked, onSelect, selected, capacity }: Props) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const first = new Date(cursor);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [...Array(offset).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), i + 1))];
  const isCurrentMonth = cursor.getFullYear() === today.getFullYear() && cursor.getMonth() === today.getMonth();

  return (
    <div>
      <div className="flex items-center justify-between mb-md">
        <button
          type="button"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
          disabled={isCurrentMonth}
          aria-label="Previous month"
          className="inline-flex items-center justify-center w-9 h-9 rounded border border-cream-border hover:bg-cream-muted disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          <Icon name="chevron_left" />
        </button>
        <h3 className="font-title text-title-md text-brown" aria-live="polite">
          {cursor.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        </h3>
        <button
          type="button"
          onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
          aria-label="Next month"
          className="inline-flex items-center justify-center w-9 h-9 rounded border border-cream-border hover:bg-cream-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          <Icon name="chevron_right" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-xs" role="grid">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-center font-label text-label-sm text-brown-muted py-xs" role="columnheader">
            {d}
          </div>
        ))}
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} />;
          const key = dayKey(d);
          const past = d < today;
          const isBlocked = blocked.has(key);
          const count = booked?.get(key) ?? 0;
          const full = !!capacity && count >= capacity;
          const isSelected = selected?.has(key);
          const status = isBlocked ? 'Blocked' : full ? 'Fully booked' : count ? `${count} booking${count > 1 ? 's' : ''}` : past ? 'Past' : 'Available';
          const cls = cn(
            'relative aspect-square rounded flex flex-col items-center justify-center font-mono text-mono-md transition-colors duration-state-change',
            past && 'text-brown-muted/50',
            !past && isBlocked && 'bg-error-surface text-error line-through',
            !past && !isBlocked && full && 'bg-warning-surface text-warning',
            !past && !isBlocked && !full && 'bg-cream-surface text-brown border border-cream-border',
            isSelected && 'ring-2 ring-burgundy',
          );
          const inner = (
            <>
              {d.getDate()}
              {count > 0 && !past && <span className="absolute bottom-[3px] w-1.5 h-1.5 rounded-full bg-burgundy" aria-hidden="true" />}
            </>
          );
          return onSelect && !past ? (
            <button key={key} type="button" role="gridcell" onClick={() => onSelect(key)} aria-label={`${d.toDateString()}: ${status}`} aria-selected={isSelected} className={cn(cls, 'hover:border-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy')}>
              {inner}
            </button>
          ) : (
            <div key={key} role="gridcell" aria-label={`${d.toDateString()}: ${status}`} className={cls}>
              {inner}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-md mt-md font-body text-label-sm text-brown-muted">
        <span className="inline-flex items-center gap-xs">
          <span className="w-3 h-3 rounded-sm bg-cream-surface border border-cream-border" /> Available
        </span>
        <span className="inline-flex items-center gap-xs">
          <span className="w-3 h-3 rounded-sm bg-error-surface" /> Unavailable
        </span>
        {booked && (
          <span className="inline-flex items-center gap-xs">
            <span className="w-1.5 h-1.5 rounded-full bg-burgundy" /> Has bookings
          </span>
        )}
        {capacity && (
          <span className="inline-flex items-center gap-xs">
            <span className="w-3 h-3 rounded-sm bg-warning-surface" /> At daily capacity
          </span>
        )}
      </div>
    </div>
  );
}
