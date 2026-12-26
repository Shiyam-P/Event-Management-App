'use client';

import { useParams, useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDate, fmtDateTime, money } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/Page';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/Modal';
import { FormAlert, Textarea } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { BookingProgress, UpdateFeed } from '@/components/domain/BookingTimeline';
import { PriceBreakdown } from '@/components/domain/PriceBreakdown';
import { BookingQuotationCard, BookingServiceCard, ContactCard, PaymentHistory } from '@/components/domain/BookingSections';
import { ReportDialog } from '@/components/domain/ReportDialog';
import { METHOD_LABEL, type BookingDetail } from '@/components/domain/BookingDetailTypes';

const METHODS = [
  { value: 'UPI', icon: 'qr_code_2', hint: 'Any UPI app' },
  { value: 'CREDIT_CARD', icon: 'credit_card', hint: 'Visa, Mastercard, RuPay' },
  { value: 'DEBIT_CARD', icon: 'credit_card', hint: 'All major banks' },
  { value: 'NET_BANKING', icon: 'account_balance', hint: 'Pay from your bank' },
  { value: 'WALLET', icon: 'account_balance_wallet', hint: 'Paytm, PhonePe, etc.' },
];

function idempotencyKey(bookingId: string) {
  const k = `eh:pay:${bookingId}`;
  let v = sessionStorage.getItem(k);
  if (!v) {
    v = crypto.randomUUID();
    sessionStorage.setItem(k, v);
  }
  return v;
}

function Checkout({ b }: { b: BookingDetail }) {
  const router = useRouter();
  const [method, setMethod] = useState('UPI');
  const groupName = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isAdvance = b.status === 'PAYMENT_PENDING';

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const { payment } = await api.post<{ payment: { id: string } }>(`/bookings/${b.id}/payments`, { method, idempotencyKey: idempotencyKey(b.id) });
      router.push(`/customer/payments/${payment.id}`);
    } catch (err) {
      setError((err as ApiError).message);
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg flex flex-col gap-md border-orange ring-1 ring-orange">
      <div>
        <h2 className="font-title text-headline-sm text-brown">{isAdvance ? 'Complete payment to confirm' : 'Pay remaining balance'}</h2>
        <p className="font-body text-body-md text-brown-muted mt-xs">
          {isAdvance
            ? b.advanceAmount < b.totalAmount
              ? `Pay the ${b.quotation.advancePercent}% advance now. Your booking is confirmed as soon as the payment succeeds.`
              : 'Pay in full to confirm your booking.'
            : 'Settle the balance for this service.'}
        </p>
      </div>
      <PriceBreakdown b={{ ...b, amountPaid: isAdvance ? undefined : b.amountPaid, advanceAmount: isAdvance ? b.advanceAmount : undefined }} />
      <div className="rounded-lg bg-burgundy-tint p-md flex items-center justify-between">
        <span className="font-label text-label-lg text-burgundy">Due now</span>
        <span className="font-mono text-[22px] text-burgundy tabular-nums">{money(b.amountDueNow)}</span>
      </div>
      <fieldset>
        <legend className="font-label text-label-lg text-brown mb-sm">Payment method</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm" role="radiogroup">
          {METHODS.map((m) => (
            <label
              key={m.value}
              className={cn(
                'flex items-center gap-sm p-md rounded-lg border cursor-pointer transition-colors duration-state-change has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-burgundy',
                method === m.value ? 'border-burgundy bg-burgundy-tint' : 'border-cream-border hover:border-brown-muted',
              )}
            >
              <input type="radio" name={groupName} value={m.value} checked={method === m.value} onChange={() => setMethod(m.value)} className="sr-only" />
              <Icon name={m.icon} className={method === m.value ? 'text-burgundy' : 'text-brown-muted'} />
              <span>
                <span className="block font-label text-label-lg text-brown">{METHOD_LABEL[m.value]}</span>
                <span className="block font-body text-label-sm text-brown-muted">{m.hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <FormAlert message={error} />
      <Button onClick={pay} loading={busy} icon="lock" className="w-full">
        Pay {money(b.amountDueNow)}
      </Button>
      <p className="font-body text-label-sm text-brown-muted text-center">Payments are processed securely by our payment partner. You won&apos;t be charged twice if you retry.</p>
    </Card>
  );
}

function ReviewForm({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const toast = useToast();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    if (!rating) return errors.setFields({ rating: 'Choose a rating' });
    setBusy(true);
    try {
      await api.post(`/bookings/${bookingId}/review`, { rating, comment: comment.trim() || undefined });
      toast('Thanks for your review!', 'success');
      onDone();
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg">
      <form onSubmit={submit} className="flex flex-col gap-md">
        <h2 className="font-title text-headline-sm text-brown">Rate this service</h2>
        <FormAlert message={errors.general} />
        <fieldset>
          <legend className="font-label text-label-lg text-brown mb-xs">Your rating</legend>
          <div className="flex gap-xs" role="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? 's' : ''}`}
                onClick={() => setRating(n)}
                className="p-xs rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                <Icon name="star" filled={n <= rating} className={cn('text-[32px]', n <= rating ? 'text-orange' : 'text-cream-border')} />
              </button>
            ))}
          </div>
          {errors.fields.rating && <p className="font-body text-label-sm text-error mt-xs">{errors.fields.rating}</p>}
        </fieldset>
        <Textarea label="Your review" hint="Optional — shown publicly with your first name" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} />
        <Button type="submit" loading={busy} className="self-start">
          Submit Review
        </Button>
      </form>
    </Card>
  );
}

export default function CustomerBookingPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ booking: BookingDetail }>(`/bookings/${id}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [report, setReport] = useState<null | 'ISSUE' | 'DISPUTE'>(null);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const b = data.booking;
  const contactOpen = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status);
  const needsPayment = !b.processingPaymentId && ((b.status === 'PAYMENT_PENDING' && b.refundStatus === 'NONE') || (['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status) && b.balanceDue > 0));

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Bookings', href: '/customer/bookings' }, { label: b.reference }]}
        title={`${b.serviceRequest.category.name} · ${b.vendor.businessName}`}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <span className="font-mono">{b.reference}</span>
            <StatusBadge status={b.status} />
            {b.refundStatus !== 'NONE' && <StatusBadge status={b.refundStatus} prefix="Refund" />}
            <span>{fmtDate(b.serviceDate)}</span>
          </span>
        }
        actions={
          <div className="flex flex-wrap gap-sm no-print">
            {b.conversationId && (
              <ButtonLink href={`/messages?c=${b.conversationId}`} variant="outline" icon="forum">
                Message vendor
              </ButtonLink>
            )}
            {contactOpen && (
              <Button variant="outline" icon="download" onClick={() => window.print()}>
                Download confirmation
              </Button>
            )}
          </div>
        }
      />

      {b.status === 'CONFIRMED' && b.confirmedAt && (
        <div className="mb-lg rounded-xl bg-success-surface text-success border border-success/30 p-lg flex items-start gap-md" role="status">
          <Icon name="check_circle" className="text-headline-md" />
          <div>
            <p className="font-title text-title-md">Your {b.serviceRequest.category.name.toLowerCase()} booking is confirmed</p>
            <p className="font-body text-body-md mt-xs">
              Confirmed on {fmtDateTime(b.confirmedAt)}. {b.vendor.businessName} has been notified and can now see your contact details.
            </p>
          </div>
        </div>
      )}
      {b.processingPaymentId && (
        <div className="mb-lg">
          <FormAlert tone="info" message="A payment for this booking is being processed." />
          <ButtonLink href={`/customer/payments/${b.processingPaymentId}`} size="sm" variant="secondary" className="mt-sm">
            View payment status
          </ButtonLink>
        </div>
      )}
      {b.status === 'PAYMENT_PENDING' && b.refundStatus === 'REQUESTED' && (
        <div className="mb-lg">
          <FormAlert tone="warning" message="Your payment was received but the vendor is no longer available on this date. A refund has been requested automatically; our team will contact you." />
        </div>
      )}
      {b.status === 'CANCELLED' && (
        <div className="mb-lg">
          <FormAlert
            tone="error"
            message={`Cancelled ${b.cancelledAt ? fmtDate(b.cancelledAt) : ''}${b.cancelReason ? ` — ${b.cancelReason}` : ''}. ${
              b.refundStatus === 'REQUESTED' ? 'Your refund request is under review.' : b.refundStatus === 'COMPLETED' ? `Refund of ${money(b.refundAmount)} completed.` : b.refundStatus === 'NOT_ELIGIBLE' ? 'No payment was made, so no refund is due.' : ''
            }`}
          />
        </div>
      )}

      <Card className="p-lg mb-lg">
        <BookingProgress status={b.status} />
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          {needsPayment && (
            <div className="xl:hidden">
              <Checkout b={b} />
            </div>
          )}
          <BookingServiceCard b={b} />
          <BookingQuotationCard b={b} />
          <Card className="p-lg">
            <h2 className="font-title text-headline-sm text-brown mb-md">Delivery updates</h2>
            <UpdateFeed updates={b.updates} />
          </Card>
          {b.canReview && <ReviewForm bookingId={b.id} onDone={reload} />}
          {b.review && (
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown">Your review</h2>
              <div className="flex gap-xs mt-xs" aria-label={`${b.review.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <Icon key={n} name="star" filled={n <= b.review!.rating} className={n <= b.review!.rating ? 'text-orange' : 'text-cream-border'} />
                ))}
              </div>
              {b.review.comment && <p className="font-body text-body-md text-brown-muted mt-sm">{b.review.comment}</p>}
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-lg">
          {needsPayment && (
            <div className="hidden xl:block no-print">
              <Checkout b={b} />
            </div>
          )}
          {!needsPayment && (
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown mb-md">Price summary</h2>
              <PriceBreakdown b={b} />
            </Card>
          )}
          <ContactCard title="Vendor contact" name={b.vendor.businessName} email={b.vendor.email} phone={b.vendor.businessPhone} revealed={contactOpen} />
          <PaymentHistory b={b} linkPayments />
          <Card className="p-lg flex flex-col gap-sm no-print">
            <h2 className="font-title text-title-md text-brown">Need help?</h2>
            <Button variant="outline-light" icon="support_agent" onClick={() => setReport('ISSUE')}>
              Report an issue
            </Button>
            {b.amountPaid > 0 && (
              <Button variant="outline-light" icon="gavel" onClick={() => setReport('DISPUTE')}>
                Raise a dispute
              </Button>
            )}
            {b.canCancel && (
              <Button variant="ghost-light" icon="cancel" className="text-error" onClick={() => setCancelOpen(true)}>
                Cancel this service
              </Button>
            )}
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this service booking?"
        description={
          <>
            Only this {b.serviceRequest.category.name.toLowerCase()} booking will be cancelled — your other services are not affected.{' '}
            {b.amountPaid > 0
              ? `You've paid ${money(b.amountPaid)}. Refund eligibility will be reviewed under the accepted cancellation terms${b.quotation.cancellationTerms ? `: “${b.quotation.cancellationTerms}”` : '.'}`
              : 'No payment has been made, so no refund is due.'}
          </>
        }
        confirmLabel="Cancel Booking"
        cancelLabel="Keep booking"
        tone="danger"
        reason={{ label: 'Reason for cancelling', required: true }}
        onConfirm={async (reason) => {
          await api.post(`/bookings/${b.id}/cancel`, { reason });
          toast('Booking cancelled.', 'success');
          reload();
        }}
      />
      {report && <ReportDialog open onClose={() => setReport(null)} kind={report} targetType="BOOKING" targetId={b.id} subject={b.reference} />}
      <div className="hidden print:block mt-xl font-body text-body-md text-brown">
        Printed {fmtDateTime(new Date())} · EventHub booking confirmation {b.reference}
      </div>
    </>
  );
}
