'use client';

import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import type { Paginated } from '@/lib/types';

export function Pagination({ meta, onPage, light }: { meta?: Paginated | null; onPage: (p: number) => void; light?: boolean }) {
  if (!meta || meta.totalPages <= 1) return null;
  const btn = cn(
    'inline-flex items-center justify-center min-w-10 h-10 px-sm rounded border font-label text-label-lg transition-colors duration-state-change disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange',
    light ? 'border-cream-border text-brown hover:bg-cream-muted' : 'border-brown-muted text-cream hover:bg-brown-elevated',
  );
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-md pt-lg">
      <p className={cn('font-body text-body-md', light ? 'text-brown-muted' : 'text-cream-muted')}>
        Page {meta.page} of {meta.totalPages} · {meta.total} results
      </p>
      <div className="flex items-center gap-sm">
        <button type="button" className={btn} disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)} aria-label="Previous page">
          <Icon name="chevron_left" />
        </button>
        <button type="button" className={btn} disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)} aria-label="Next page">
          <Icon name="chevron_right" />
        </button>
      </div>
    </nav>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, light }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; light?: boolean }) {
  return (
    <div
      role="tablist"
      className={cn('flex gap-xs overflow-x-auto overflow-y-hidden', light ? 'shadow-[inset_0_-1px_0_0_#CAC6BA]' : 'shadow-[inset_0_-1px_0_0_#755750]')}
    >
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(t.value)}
            className={cn(
              'px-md py-sm border-b-2 font-label text-label-lg whitespace-nowrap transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange rounded-t-sm',
              active
                ? light
                  ? 'border-burgundy text-burgundy'
                  : 'border-orange text-cream'
                : light
                  ? 'border-transparent text-brown-muted hover:text-brown'
                  : 'border-transparent text-cream-muted hover:text-cream',
            )}
          >
            {t.label}
            {t.count !== undefined && <span className="ml-xs font-mono text-mono-md opacity-80">({t.count})</span>}
          </button>
        );
      })}
    </div>
  );
}

export function FilterChips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap items-center gap-sm" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            'px-md py-xs rounded border font-label text-label-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange',
            o.value === value ? 'border-burgundy bg-burgundy text-cream' : 'border-brown-muted text-cream hover:bg-brown-elevated',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
