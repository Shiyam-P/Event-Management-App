'use client';

import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtDateTime, money } from '@/lib/format';
import type { Quotation } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Button, ButtonLink } from '@/components/ui/Button';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Checkbox, FormAlert } from '@/components/ui/Field';
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Navigation';
import { useToast } from '@/components/ui/Toast';
import { QuotationCard, QuotationValidity } from '@/components/domain/QuotationCard';
import { PriceBreakdown, computeBreakdown } from '@/components/domain/PriceBreakdown';

interface CompareResponse {
  request: { id: string; status: string; requirements: string; category: { id: string; name: string; slug: string } };
  event: { id: string; title: string; startAt: string; city: string; venueName: string | null; guestCount: number; status: string };
  quotations: Quotation[];
  booking: { id: string; reference: string; status: string; quotationId: string } | null;
}

function CompareTable({ quotes }: { quotes: Quotation[] }) {
  const rows: [string, (q: Quotation) => React.ReactNode][] = [
    ['Total', (q) => <span className="font-mono">{money(q.amount)}</span>],
    ['Package', (q) => q.package?.name ?? 'Custom'],
    ['Guest capacity', (q) => (q.guestCapacity ? `Up to ${q.guestCapacity}` : '—')],
    ['Advance', (q) => `${q.advancePercent}%`],
    ['Validity', (q) => <QuotationValidity q={q} />],
    ['Availability', (q) => (q.availabilityConfirmed ? 'Confirmed' : 'To be confirmed')],
    ['Rating', (q) => (q.vendor.ratingCount ? `★ ${Number(q.vendor.ratingAvg).toFixed(1)} (${q.vendor.ratingCount})` : 'New')],
    ['Included', (q) => q.inclusions.join(', ') || '—'],
    ['Not included', (q) => q.exclusions.join(', ') || '—'],
    ['Cancellation', (q) => q.cancellationTerms ?? '—'],
  ];
  return (
    <div className="bg-cream text-brown rounded-xl border border-cream-border overflow-x-auto">
      <table className="w-full min-w-[640px] text-left font-body text-body-md">
        <caption className="sr-only">Side-by-side quotation comparison</caption>
        <thead>
          <tr className="border-b border-cream-border">
            <th scope="col" className="p-md font-label text-label-sm text-brown-muted w-40">
              Vendor
            </th>
            {quotes.map((q) => (
              <th key={q.id} scope="col" className="p-md font-title text-title-md text-brown align-top">
                {q.vendor.businessName}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, render]) => (
            <tr key={label} className="border-b border-cream-border/60 last:border-0">
              <th scope="row" className="p-md font-label text-label-sm text-brown-muted align-top">
                {label}
              </th>
              {quotes.map((q) => (
                <td key={q.id} className="p-md align-top">
                  {render(q)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CompareQuotationsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<CompareResponse>(`/requests/${id}/quotations`);
  const settings = useApi<{ platformFeePercent: number; taxPercent: number }>('/settings/public');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [accepting, setAccepting] = useState<Quotation | null>(null);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [updating, setUpdating] = useState<Quotation | null>(null);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;

  const { request, event, quotations, booking } = data;
  const live = quotations.filter((q) => q.status === 'SHARED' || q.status === 'ACCEPTED');
  const lowest = live.length > 1 ? Math.min(...live.map((q) => q.amount)) : null;
  const decided = !!booking || request.status === 'ACCEPTED';

  const accept = async () => {
    if (!accepting) return;
    if (!agree) return setAcceptError('Please confirm you have reviewed the scope, price and terms.');
    setBusy(true);
    setAcceptError(null);
    try {
      const res = await api.post<{ booking: { id: string } }>(`/quotations/${accepting.id}/accept`);
      toast('Quotation accepted. Complete payment to confirm your booking.', 'success');
      router.push(`/customer/bookings/${res.booking.id}`);
    } catch (err) {
      const e = err as ApiError;
      setAcceptError(e.message);
      if (['QUOTATION_EXPIRED', 'ALREADY_ACCEPTED', 'QUOTATION_UNAVAILABLE'].includes(e.code)) reload();
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'My Events', href: '/customer/events' }, { label: event.title, href: `/customer/events/${event.id}` }, { label: `${request.category.name} quotations` }]}
        title={`${request.category.name} quotations`}
        description={`${event.title} · ${fmtDateTime(event.startAt)} · ${event.city} · ${event.guestCount} guests`}
      />

      {booking && (
        <div className="mb-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md rounded-xl bg-success-surface text-success border border-success/30 p-md">
          <p className="font-body text-body-md">
            You accepted a quotation for this service. Booking <span className="font-mono">{booking.reference}</span> is {booking.status.replace(/_/g, ' ').toLowerCase()}.
          </p>
          <ButtonLink href={`/customer/bookings/${booking.id}`} size="sm" variant="secondary">
            {booking.status === 'PAYMENT_PENDING' ? 'Complete Payment' : 'View Booking'}
          </ButtonLink>
        </div>
      )}

      {!live.length ? (
        <EmptyState
          icon="hourglass_empty"
          title="No quotations to review yet"
          description="Your coordinator shares vendor quotations here once they've been checked. You'll get a notification when one arrives."
          action={{ label: 'Back to event', href: `/customer/events/${event.id}` }}
        />
      ) : (
        <>
          {live.length > 1 && (
            <div className="mb-lg">
              <Tabs
                tabs={[
                  { value: 'cards', label: 'Quotations' },
                  { value: 'table', label: 'Compare side by side' },
                ]}
                value={view}
                onChange={setView}
              />
            </div>
          )}
          {view === 'table' ? (
            <CompareTable quotes={live} />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-lg items-start">
              {live.map((q) => (
                <QuotationCard
                  key={q.id}
                  q={q}
                  lowest={lowest === q.amount}
                  highlight={q.status === 'ACCEPTED'}
                  actions={
                    q.status === 'SHARED' && !decided ? (
                      <>
                        <Button
                          onClick={() => {
                            setAccepting(q);
                            setAgree(false);
                            setAcceptError(null);
                          }}
                          disabled={q.isExpired}
                          icon="check"
                        >
                          Accept Quotation
                        </Button>
                        <Button variant="outline-light" icon="edit_note" onClick={() => setUpdating(q)}>
                          {q.isExpired ? 'Request updated offer' : 'Request changes'}
                        </Button>
                      </>
                    ) : undefined
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      <Modal
        open={!!accepting}
        onClose={busy ? () => undefined : () => setAccepting(null)}
        title="Review and accept"
        description={accepting ? `${accepting.vendor.businessName} · ${accepting.reference}` : undefined}
        footer={
          <>
            <Button variant="outline-light" onClick={() => setAccepting(null)} disabled={busy}>
              Go back
            </Button>
            <Button onClick={accept} loading={busy}>
              Accept & Continue to Payment
            </Button>
          </>
        }
      >
        {accepting && (
          <div className="flex flex-col gap-md">
            <p className="font-body text-body-md text-brown-muted">
              Accepting creates a booking for {request.category.name} on {fmtDate(event.startAt)}. Other quotations for this service will be closed. The booking is confirmed once payment succeeds.
            </p>
            {settings.data ? (
              <PriceBreakdown b={computeBreakdown(accepting.amount, accepting.advancePercent, settings.data)} />
            ) : (
              <p className="font-body text-body-md">Quotation total: {money(accepting.amount)} (fees and taxes calculated at checkout)</p>
            )}
            {accepting.cancellationTerms && (
              <div className="rounded-lg bg-cream-muted p-md">
                <h3 className="font-label text-label-sm text-brown">Cancellation terms</h3>
                <p className="font-body text-body-md text-brown-muted mt-xs">{accepting.cancellationTerms}</p>
              </div>
            )}
            <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)} label="I have reviewed the scope, itemized price, payment schedule and cancellation terms." />
            <FormAlert message={acceptError} />
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!updating}
        onClose={() => setUpdating(null)}
        title="Request an updated quotation?"
        description="Your coordinator and the vendor will be notified. Use messages with your coordinator to explain what you'd like changed."
        confirmLabel="Send Request"
        onConfirm={async () => {
          await api.post(`/quotations/${updating!.id}/request-update`);
          toast('Update requested. Your coordinator has been notified.', 'success');
        }}
      />
    </>
  );
}
