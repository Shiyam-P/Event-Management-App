'use client';

import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtDateTime, humanize, money } from '@/lib/format';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormAlert, Select } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { METHOD_LABEL } from '@/components/domain/BookingDetailTypes';

interface Payment {
  id: string;
  transactionRef: string;
  amount: number;
  method: string;
  kind: string;
  status: 'PROCESSING' | 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REFUNDED';
  failureReason: string | null;
  provider: string;
  createdAt: string;
  processedAt: string | null;
  booking: {
    id: string;
    reference: string;
    status: string;
    totalAmount: number;
    amountPaid: number;
    serviceDate: string;
    event: { id: string; title: string };
    vendor: { businessName: string };
    serviceRequest: { category: { name: string } };
  };
}

const OUTCOMES = [
  { value: 'declined', label: 'Card declined' },
  { value: 'bank_timeout', label: 'Bank timeout' },
  { value: 'network', label: 'Network failure' },
  { value: 'gateway_error', label: 'Gateway error' },
  { value: 'pending', label: 'Pending confirmation' },
];

export default function PaymentPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload, setData } = useApi<{ payment: Payment }>(`/payments/${id}`);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [failOutcome, setFailOutcome] = useState('declined');
  const polls = useRef(0);
  const p = data?.payment;

  // Pending payments are re-verified automatically for a short while before asking the customer to check manually.
  useEffect(() => {
    if (p?.status !== 'PENDING' || polls.current >= 6) return;
    const t = setTimeout(async () => {
      polls.current += 1;
      try {
        setData(await api.post<{ payment: Payment }>(`/payments/${id}/verify`));
      } catch {
        /* keep showing pending; manual check is available */
      }
    }, 5000);
    return () => clearTimeout(t);
  }, [p, id, setData]);

  useEffect(() => {
    if (p && ['SUCCESSFUL', 'FAILED'].includes(p.status)) sessionStorage.removeItem(`eh:pay:${p.booking.id}`);
  }, [p]);

  const act = async (key: string, fn: () => Promise<{ payment: Payment }>) => {
    setBusy(key);
    setActionError(null);
    try {
      setData(await fn());
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <PageLoader />;
  if (error || !p) return <ErrorState error={error} onRetry={reload} />;
  const b = p.booking;

  const summary = (
    <dl className="flex flex-col gap-sm font-body text-body-md">
      {(
        [
          ['Service', `${b.serviceRequest.category.name} · ${b.vendor.businessName}`],
          ['Event', `${b.event.title} · ${fmtDate(b.serviceDate)}`],
          ['Booking', b.reference],
          ['Payment', `${humanize(p.kind)} · ${METHOD_LABEL[p.method] ?? p.method}`],
          ['Transaction', p.transactionRef],
        ] as const
      ).map(([k, v]) => (
        <div key={k} className="flex justify-between gap-md">
          <dt className="text-brown-muted">{k}</dt>
          <dd className="text-right text-brown">{v}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-md pt-sm border-t border-cream-border">
        <dt className="font-label text-label-lg text-brown">Amount</dt>
        <dd className="font-mono text-[20px] text-brown tabular-nums">{money(p.amount)}</dd>
      </div>
    </dl>
  );

  return (
    <div className="max-w-xl mx-auto flex flex-col gap-lg" aria-live="polite">
      {p.status === 'PROCESSING' && (
        <Card className="p-lg md:p-xl flex flex-col gap-lg">
          <div className="flex items-center justify-between gap-md">
            <div>
              <p className="font-label text-label-sm text-brown-muted uppercase tracking-wide">Secure checkout</p>
              <h1 className="font-headline text-headline-md text-brown">Complete your payment</h1>
            </div>
            <Icon name="lock" className="text-headline-md text-success" />
          </div>
          {summary}
          {p.provider === 'sandbox' && (
            <div className="rounded-lg border border-dashed border-warning bg-warning-surface p-md flex flex-col gap-sm">
              <p className="font-label text-label-sm text-warning flex items-center gap-xs">
                <Icon name="science" className="text-[16px]" /> Sandbox payment gateway — no real money is charged
              </p>
              <p className="font-body text-label-sm text-brown-muted">In production this step is the payment provider&apos;s hosted checkout. Use the controls below to simulate the provider&apos;s response.</p>
            </div>
          )}
          <FormAlert message={actionError} />
          <Button onClick={() => act('success', () => api.post(`/payments/${p.id}/sandbox`, { outcome: 'success' }))} loading={busy === 'success'} disabled={!!busy} icon="lock" className="w-full">
            Pay {money(p.amount)}
          </Button>
          {p.provider === 'sandbox' && (
            <div className="flex flex-col sm:flex-row gap-sm items-end">
              <Select label="Simulate another outcome" value={failOutcome} onChange={(e) => setFailOutcome(e.target.value)} wrapperClassName="flex-1">
                {OUTCOMES.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
              <Button variant="outline-light" onClick={() => act('fail', () => api.post(`/payments/${p.id}/sandbox`, { outcome: failOutcome }))} loading={busy === 'fail'} disabled={!!busy}>
                Simulate
              </Button>
            </div>
          )}
          <ButtonLink href={`/customer/bookings/${b.id}`} variant="ghost-light" className="self-center">
            Cancel and return to booking
          </ButtonLink>
        </Card>
      )}

      {p.status === 'SUCCESSFUL' && (
        <Card className="p-lg md:p-xl flex flex-col gap-lg text-center items-center">
          <span className="w-16 h-16 rounded-full bg-success-surface text-success flex items-center justify-center">
            <Icon name="check_circle" filled className="text-[40px]" />
          </span>
          <div>
            <h1 className="font-headline text-headline-md text-brown">Payment successful</h1>
            <p className="font-body text-body-md text-brown-muted mt-xs">
              {b.status === 'CONFIRMED' || p.kind !== 'BALANCE'
                ? `Your ${b.serviceRequest.category.name.toLowerCase()} booking with ${b.vendor.businessName} is confirmed.`
                : 'Your balance payment has been received.'}{' '}
              Processed {fmtDateTime(p.processedAt)}.
            </p>
          </div>
          <div className="w-full text-left">{summary}</div>
          <div className="flex flex-col sm:flex-row gap-sm w-full">
            <ButtonLink href={`/customer/bookings/${b.id}`} className="flex-1">
              View Booking
            </ButtonLink>
            <ButtonLink href={`/customer/events/${b.event.id}`} variant="outline-light" className="flex-1">
              Back to Event
            </ButtonLink>
          </div>
        </Card>
      )}

      {p.status === 'FAILED' && (
        <Card className="p-lg md:p-xl flex flex-col gap-lg text-center items-center">
          <span className="w-16 h-16 rounded-full bg-error-surface text-error flex items-center justify-center">
            <Icon name="error" filled className="text-[40px]" />
          </span>
          <div>
            <h1 className="font-headline text-headline-md text-brown">Payment failed</h1>
            <p className="font-body text-body-md text-brown-muted mt-xs">{p.failureReason ? p.failureReason.replace(/([^.!?])$/, '$1.') : 'The payment could not be completed.'} No money was taken. You can try again with the same or a different method.</p>
          </div>
          <div className="w-full text-left">{summary}</div>
          <div className="flex flex-col sm:flex-row gap-sm w-full">
            <ButtonLink href={`/customer/bookings/${b.id}`} className="flex-1" icon="refresh">
              Try Again
            </ButtonLink>
            <ButtonLink href="/messages" variant="outline-light" className="flex-1">
              Contact Coordinator
            </ButtonLink>
          </div>
        </Card>
      )}

      {p.status === 'PENDING' && (
        <Card className="p-lg md:p-xl flex flex-col gap-lg text-center items-center">
          <span className="w-16 h-16 rounded-full bg-warning-surface text-warning flex items-center justify-center">
            <Icon name="hourglass_top" className="text-[40px]" />
          </span>
          <div>
            <h1 className="font-headline text-headline-md text-brown">Payment pending confirmation</h1>
            <p className="font-body text-body-md text-brown-muted mt-xs">
              We&apos;re waiting for your bank to confirm this payment. Please don&apos;t pay again — we&apos;ll update your booking automatically once it&apos;s confirmed.
            </p>
          </div>
          <div className="w-full text-left">{summary}</div>
          <FormAlert message={actionError} />
          <div className="flex flex-col sm:flex-row gap-sm w-full">
            <Button onClick={() => act('verify', () => api.post(`/payments/${p.id}/verify`))} loading={busy === 'verify'} className="flex-1" icon="sync">
              Check Status
            </Button>
            <ButtonLink href={`/customer/bookings/${b.id}`} variant="outline-light" className="flex-1">
              Back to Booking
            </ButtonLink>
          </div>
        </Card>
      )}

      {p.status === 'REFUNDED' && (
        <Card className="p-lg md:p-xl flex flex-col gap-md">
          <h1 className="font-headline text-headline-md text-brown">Payment refunded</h1>
          {summary}
          <ButtonLink href={`/customer/bookings/${b.id}`}>View Booking</ButtonLink>
        </Card>
      )}
    </div>
  );
}
