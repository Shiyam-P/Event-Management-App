import { money } from '@/lib/format';
import { cn } from '@/lib/cn';

export interface Breakdown {
  servicePrice: number;
  platformFee: number;
  taxAmount: number;
  totalAmount: number;
  advanceAmount?: number;
  amountPaid?: number;
  feePercent?: number;
  taxPercent?: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Mirrors the server's calculation for previews; the server recomputes authoritative amounts. */
export function computeBreakdown(servicePrice: number, advancePercent: number, settings: { platformFeePercent: number; taxPercent: number }): Breakdown {
  const platformFee = r2((servicePrice * settings.platformFeePercent) / 100);
  const taxAmount = r2(((servicePrice + platformFee) * settings.taxPercent) / 100);
  const totalAmount = r2(servicePrice + platformFee + taxAmount);
  return {
    servicePrice: r2(servicePrice),
    platformFee,
    taxAmount,
    totalAmount,
    advanceAmount: r2((totalAmount * advancePercent) / 100),
    feePercent: settings.platformFeePercent,
    taxPercent: settings.taxPercent,
  };
}

export function PriceBreakdown({ b, className, dueLabel }: { b: Breakdown; className?: string; dueLabel?: string }) {
  const row = 'flex items-center justify-between gap-md font-body text-body-md';
  const balance = b.amountPaid !== undefined ? r2(b.totalAmount - b.amountPaid) : null;
  return (
    <dl className={cn('flex flex-col gap-sm', className)}>
      <div className={row}>
        <dt className="text-brown-muted">Service price</dt>
        <dd className="font-mono text-mono-md tabular-nums">{money(b.servicePrice)}</dd>
      </div>
      <div className={row}>
        <dt className="text-brown-muted">Platform fee{b.feePercent !== undefined ? ` (${b.feePercent}%)` : ''}</dt>
        <dd className="font-mono text-mono-md tabular-nums">{money(b.platformFee)}</dd>
      </div>
      <div className={row}>
        <dt className="text-brown-muted">Taxes{b.taxPercent !== undefined ? ` (${b.taxPercent}% GST)` : ''}</dt>
        <dd className="font-mono text-mono-md tabular-nums">{money(b.taxAmount)}</dd>
      </div>
      <div className={cn(row, 'pt-sm border-t border-cream-border')}>
        <dt className="font-label text-label-lg text-brown">Total</dt>
        <dd className="font-mono text-mono-md text-brown font-semibold tabular-nums">{money(b.totalAmount)}</dd>
      </div>
      {b.advanceAmount !== undefined && b.advanceAmount < b.totalAmount && b.amountPaid === undefined && (
        <div className={row}>
          <dt className="text-brown-muted">{dueLabel ?? 'Advance due to confirm'}</dt>
          <dd className="font-mono text-mono-md text-burgundy tabular-nums">{money(b.advanceAmount)}</dd>
        </div>
      )}
      {b.amountPaid !== undefined && (
        <>
          <div className={row}>
            <dt className="text-brown-muted">Paid</dt>
            <dd className="font-mono text-mono-md text-success tabular-nums">{money(b.amountPaid)}</dd>
          </div>
          <div className={row}>
            <dt className="font-label text-label-lg text-brown">Balance due</dt>
            <dd className={cn('font-mono text-mono-md tabular-nums', balance && balance > 0 ? 'text-burgundy' : 'text-brown')}>{money(Math.max(balance ?? 0, 0))}</dd>
          </div>
        </>
      )}
    </dl>
  );
}
