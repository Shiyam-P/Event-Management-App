'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDate, money } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { FormAlert, Input, Textarea } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { BookingProgress, UpdateFeed } from './BookingTimeline';
import { PriceBreakdown } from './PriceBreakdown';
import { BookingQuotationCard, BookingServiceCard, ContactCard, PaymentHistory } from './BookingSections';
import { BookingUpdateForm } from './BookingUpdateForm';
import { ReportDialog } from './ReportDialog';
import type { BookingDetail } from './BookingDetailTypes';

function RefundModal({ b, open, onClose, onDone }: { b: BookingDetail; open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [action, setAction] = useState<'approve' | 'reject'>('approve');
  const [amount, setAmount] = useState(String(b.amountPaid));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  const submit = async () => {
    errors.reset();
    if (action === 'approve' && !(Number(amount) > 0 && Number(amount) <= b.amountPaid)) return errors.setFields({ amount: `Enter an amount up to ${money(b.amountPaid)}` });
    if (action === 'reject' && note.trim().length < 5) return errors.setFields({ note: 'Explain why the refund is not eligible' });
    setBusy(true);
    try {
      await api.post(`/admin/bookings/${b.id}/refund`, { action, amount: action === 'approve' ? Number(amount) : undefined, note: note.trim() || undefined });
      toast(action === 'approve' ? 'Refund processed.' : 'Refund marked not eligible.', 'success');
      onDone();
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={`Refund for ${b.reference}`}
      description={`Customer paid ${money(b.amountPaid)}.${b.quotation.cancellationTerms ? ` Accepted terms: “${b.quotation.cancellationTerms}”` : ''}`}
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button variant={action === 'approve' ? 'primary' : 'danger'} onClick={submit} loading={busy}>
            {action === 'approve' ? 'Process Refund' : 'Mark Not Eligible'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <fieldset className="flex gap-lg">
          <legend className="sr-only">Decision</legend>
          {(['approve', 'reject'] as const).map((a) => (
            <label key={a} className="inline-flex items-center gap-sm font-body text-body-md text-brown cursor-pointer">
              <input type="radio" name="refund-action" checked={action === a} onChange={() => setAction(a)} className="accent-burgundy" />
              {a === 'approve' ? 'Approve refund' : 'Not eligible'}
            </label>
          ))}
        </fieldset>
        {action === 'approve' && <Input label="Refund amount (₹)" type="number" min={1} max={b.amountPaid} value={amount} onChange={(e) => setAmount(e.target.value)} error={errors.fields.amount} />}
        <Textarea label={action === 'approve' ? 'Note' : 'Reason'} required={action === 'reject'} rows={3} value={note} onChange={(e) => setNote(e.target.value)} error={errors.fields.note} />
      </div>
    </Modal>
  );
}

export function StaffBookingView({ bookingId, staff }: { bookingId: string; staff: 'coordinator' | 'admin' }) {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ booking: BookingDetail }>(`/bookings/${bookingId}`);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const [issue, setIssue] = useState(false);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const b = data.booking;
  const refundPending = b.status === 'CANCELLED' && ['REQUESTED', 'FAILED', 'PROCESSING'].includes(b.refundStatus);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: staff === 'admin' ? 'Bookings' : 'Booking Progress', href: `/${staff}/bookings` }, { label: b.reference }]}
        title={`${b.serviceRequest.category.name} · ${b.vendor.businessName}`}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <span className="font-mono">{b.reference}</span>
            <StatusBadge status={b.status} />
            {b.refundStatus !== 'NONE' && <StatusBadge status={b.refundStatus} prefix="Refund" />}
            <Link href={`/${staff}/events/${b.event.id}`} className="underline hover:text-cream">
              {b.event.title}
            </Link>
            <span>{fmtDate(b.serviceDate)}</span>
          </span>
        }
        actions={
          <>
            {staff === 'coordinator' && (
              <Button variant="outline" icon="report" onClick={() => setIssue(true)}>
                Raise Issue
              </Button>
            )}
            {refundPending && staff === 'admin' && (
              <Button variant="secondary" icon="currency_rupee" onClick={() => setRefundOpen(true)}>
                Review Refund
              </Button>
            )}
            {staff === 'admin' && b.canCancel && (
              <Button variant="outline" icon="cancel" onClick={() => setCancelOpen(true)}>
                Cancel Booking
              </Button>
            )}
          </>
        }
      />
      {b.status === 'CANCELLED' && (
        <div className="mb-lg">
          <FormAlert
            tone="error"
            message={`Cancelled ${b.cancelledAt ? fmtDate(b.cancelledAt) : ''}${b.cancelReason ? ` — ${b.cancelReason}` : ''}.${b.refundStatus === 'COMPLETED' ? ` Refunded ${money(b.refundAmount)}.` : ''}`}
          />
        </div>
      )}
      <Card className="p-lg mb-lg">
        <BookingProgress status={b.status} />
      </Card>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          <BookingUpdateForm bookingId={b.id} status={b.status} canAdvance={false} onDone={reload} />
          <Card className="p-lg">
            <h2 className="font-title text-headline-sm text-brown mb-md">Delivery updates</h2>
            <UpdateFeed updates={b.updates} />
          </Card>
          <BookingServiceCard b={b} />
          <BookingQuotationCard b={b} />
        </div>
        <aside className="flex flex-col gap-lg">
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Price summary</h2>
            <PriceBreakdown b={b} />
          </Card>
          <ContactCard title="Customer" name={b.customer.fullName} email={b.customer.email} phone={b.customer.phone} revealed={false} note="Customer contact is masked for staff. Use the event chat to reach them." />
          <ContactCard title="Vendor" name={b.vendor.businessName} email={b.vendor.email} phone={b.vendor.businessPhone} revealed={staff === 'coordinator'} note={staff === 'admin' ? 'Reveal full contact details from Users & Roles (audited).' : undefined} />
          <PaymentHistory b={b} />
        </aside>
      </div>
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this booking?"
        description={b.amountPaid > 0 ? `The customer paid ${money(b.amountPaid)}. A refund request will be created for review.` : 'No payment was made, so no refund is due.'}
        confirmLabel="Cancel Booking"
        cancelLabel="Keep booking"
        tone="danger"
        reason={{ label: 'Reason', required: true }}
        onConfirm={async (reason) => {
          await api.post(`/bookings/${b.id}/cancel`, { reason });
          toast('Booking cancelled.', 'success');
          reload();
        }}
      />
      {refundOpen && <RefundModal b={b} open onClose={() => setRefundOpen(false)} onDone={reload} />}
      {issue && <ReportDialog open onClose={() => setIssue(false)} kind="ISSUE" targetType="BOOKING" targetId={b.id} subject={b.reference} />}
    </>
  );
}
