'use client';

import Link from 'next/link';
import { useState } from 'react';
import { fmtDate, money } from '@/lib/format';
import type { Quotation } from '@/lib/types';
import { cn } from '@/lib/cn';
import { Icon } from '@/components/ui/Icon';
import { Badge, StatusBadge } from '@/components/ui/Badge';

export function QuotationItems({ q }: { q: Pick<Quotation, 'items' | 'amount'> }) {
  return (
    <table className="w-full text-left font-body text-body-md">
      <caption className="sr-only">Quotation line items</caption>
      <thead>
        <tr className="border-b border-cream-border text-brown-muted font-label text-label-sm">
          <th scope="col" className="py-xs pr-sm">Item</th>
          <th scope="col" className="py-xs px-sm text-right">Qty</th>
          <th scope="col" className="py-xs px-sm text-right">Unit</th>
          <th scope="col" className="py-xs pl-sm text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        {q.items.map((i, idx) => (
          <tr key={idx} className="border-b border-cream-border/60">
            <td className="py-xs pr-sm">{i.description}</td>
            <td className="py-xs px-sm text-right font-mono text-mono-md tabular-nums">{i.quantity}</td>
            <td className="py-xs px-sm text-right font-mono text-mono-md tabular-nums">{money(i.unitPrice)}</td>
            <td className="py-xs pl-sm text-right font-mono text-mono-md tabular-nums">{money(i.quantity * i.unitPrice)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" colSpan={3} className="pt-sm pr-sm text-right font-label text-label-lg">
            Quotation total
          </th>
          <td className="pt-sm pl-sm text-right font-mono text-mono-md font-semibold tabular-nums">{money(q.amount)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

export function QuotationValidity({ q }: { q: Pick<Quotation, 'isExpired' | 'expiringSoon' | 'validUntil'> }) {
  if (q.isExpired) return <StatusBadge status="EXPIRED" />;
  if (q.expiringSoon)
    return (
      <Badge tone="warning" icon="timer">
        Expires {fmtDate(q.validUntil)}
      </Badge>
    );
  return <span className="font-body text-label-sm text-brown-muted">Valid until {fmtDate(q.validUntil)}</span>;
}

/** Quotation summary with expandable details; `actions` renders role-specific buttons. */
export function QuotationCard({ q, actions, highlight, lowest }: { q: Quotation; actions?: React.ReactNode; highlight?: boolean; lowest?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <article className={cn('bg-cream text-brown rounded-xl border p-lg flex flex-col gap-md shadow-sm', highlight ? 'border-success ring-1 ring-success' : 'border-cream-border')}>
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-sm">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-xs">
            <Link href={`/vendors/${q.vendor.slug}`} className="font-title text-title-md text-brown hover:text-burgundy">
              {q.vendor.businessName}
            </Link>
            {q.vendor.verificationStatus === 'APPROVED' && <Icon name="verified" className="text-success text-[18px]" />}
          </div>
          <p className="font-body text-label-sm text-brown-muted mt-xs">
            {q.reference} · v{q.version}
            {q.package ? ` · ${q.package.name}` : ''}
            {q.vendor.ratingCount > 0 ? ` · ★ ${Number(q.vendor.ratingAvg).toFixed(1)} (${q.vendor.ratingCount})` : ''}
          </p>
        </div>
        <div className="flex flex-col sm:items-end gap-xs shrink-0">
          <span className="font-mono text-[22px] leading-none text-brown tabular-nums">{money(q.amount)}</span>
          <div className="flex flex-wrap gap-xs sm:justify-end">
            {lowest && (
              <Badge tone="success" icon="savings">
                Lowest
              </Badge>
            )}
            <StatusBadge status={q.status} />
          </div>
        </div>
      </header>

      <p className="font-body text-body-md text-brown-muted line-clamp-3">{q.scope}</p>

      <div className="flex flex-wrap items-center gap-md font-body text-label-sm text-brown-muted">
        <QuotationValidity q={q} />
        {q.guestCapacity && (
          <span className="inline-flex items-center gap-xs">
            <Icon name="groups" className="text-[16px]" /> Up to {q.guestCapacity} guests
          </span>
        )}
        <span className="inline-flex items-center gap-xs">
          <Icon name="payments" className="text-[16px]" /> {q.advancePercent}% advance
        </span>
        <span className={cn('inline-flex items-center gap-xs', q.availabilityConfirmed ? 'text-success' : 'text-warning')}>
          <Icon name={q.availabilityConfirmed ? 'event_available' : 'event_busy'} className="text-[16px]" />
          {q.availabilityConfirmed ? 'Availability confirmed' : 'Availability to be confirmed'}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="self-start inline-flex items-center gap-xs font-label text-label-lg text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy rounded-sm"
      >
        {open ? 'Hide details' : 'View itemized details'}
        <Icon name={open ? 'expand_less' : 'expand_more'} className="text-[18px]" />
      </button>

      {open && (
        <div className="flex flex-col gap-md pt-sm border-t border-cream-border animate-fade-in">
          <p className="font-body text-body-md text-brown whitespace-pre-line">{q.scope}</p>
          <QuotationItems q={q} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            {q.inclusions.length > 0 && (
              <div>
                <h4 className="font-label text-label-sm text-brown mb-xs">Included</h4>
                <ul className="flex flex-col gap-xs">
                  {q.inclusions.map((i) => (
                    <li key={i} className="flex gap-xs font-body text-body-md">
                      <Icon name="check" className="text-success text-[18px]" /> {i}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {q.exclusions.length > 0 && (
              <div>
                <h4 className="font-label text-label-sm text-brown mb-xs">Not included</h4>
                <ul className="flex flex-col gap-xs">
                  {q.exclusions.map((i) => (
                    <li key={i} className="flex gap-xs font-body text-body-md text-brown-muted">
                      <Icon name="close" className="text-[18px]" /> {i}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          {q.paymentSchedule && (
            <div>
              <h4 className="font-label text-label-sm text-brown">Payment schedule</h4>
              <p className="font-body text-body-md text-brown-muted mt-xs">{q.paymentSchedule}</p>
            </div>
          )}
          {q.cancellationTerms && (
            <div>
              <h4 className="font-label text-label-sm text-brown">Cancellation terms</h4>
              <p className="font-body text-body-md text-brown-muted mt-xs">{q.cancellationTerms}</p>
            </div>
          )}
          {q.notes && (
            <div>
              <h4 className="font-label text-label-sm text-brown">Vendor notes</h4>
              <p className="font-body text-body-md text-brown-muted mt-xs">{q.notes}</p>
            </div>
          )}
        </div>
      )}

      {actions && <div className="flex flex-wrap gap-sm pt-sm border-t border-cream-border">{actions}</div>}
    </article>
  );
}
