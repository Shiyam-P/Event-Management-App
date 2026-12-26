import type { PricingBasis } from './types';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrPaise = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const money = (n: number | string | null | undefined) => {
  if (n === null || n === undefined) return '—';
  const v = Number(n);
  return Number.isInteger(Math.round(v * 100) / 100) ? inr.format(v) : inrPaise.format(v);
};

export const BASIS_LABEL: Record<PricingBasis, string> = {
  PER_PLATE: 'plate',
  PER_GUEST: 'guest',
  PER_EVENT: 'event',
  PER_DAY: 'day',
  PER_HOUR: 'hour',
};

export const priceWithBasis = (price: number | null, basis: PricingBasis | null) =>
  price === null ? 'Price on request' : `${money(price)}${basis ? ` / ${BASIS_LABEL[basis]}` : ''}`;

export const fmtDate = (d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = {}) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', ...opts }) : '—';

export const fmtDateTime = (d: string | Date | null | undefined) =>
  d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`;
  return fmtDate(d);
}

export const humanize = (s: string) => s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Value for <input type="datetime-local"> from an ISO string, in local time. */
export function toLocalInput(d: string | Date) {
  const date = new Date(d);
  const off = date.getTimezoneOffset();
  return new Date(date.getTime() - off * 60000).toISOString().slice(0, 16);
}

export const toDateInput = (d: string | Date) => toLocalInput(d).slice(0, 10);
