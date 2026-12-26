'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { fmtDate, money } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { FormAlert } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { BookingProgress, UpdateFeed } from '@/components/domain/BookingTimeline';
import { PriceBreakdown } from '@/components/domain/PriceBreakdown';
import { BookingQuotationCard, BookingServiceCard, ContactCard, PaymentHistory } from '@/components/domain/BookingSections';
import { BookingUpdateForm } from '@/components/domain/BookingUpdateForm';
import { ReportDialog } from '@/components/domain/ReportDialog';
import type { BookingDetail } from '@/components/domain/BookingDetailTypes';

export default function VendorBookingPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<{ booking: BookingDetail }>(`/bookings/${id}`);
  const [report, setReport] = useState(false);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const b = data.booking;
  const contactOpen = ['CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].includes(b.status);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Bookings', href: '/vendor/bookings' }, { label: b.reference }]}
        title={b.event.title}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <span className="font-mono">{b.reference}</span>
            <StatusBadge status={b.status} />
            {b.refundStatus !== 'NONE' && <StatusBadge status={b.refundStatus} prefix="Refund" />}
            <span>
              {b.serviceRequest.category.name} · {fmtDate(b.serviceDate)}
            </span>
          </span>
        }
        actions={
          b.conversationId && (
            <ButtonLink href={`/messages?c=${b.conversationId}`} variant="outline" icon="forum">
              Message customer
            </ButtonLink>
          )
        }
      />

      {b.status === 'PAYMENT_PENDING' && (
        <div className="mb-lg">
          <FormAlert tone="info" message={`Waiting for the customer to pay the ${money(b.advanceAmount)} advance. You'll be notified once the booking is confirmed.`} />
        </div>
      )}
      {b.status === 'CANCELLED' && (
        <div className="mb-lg">
          <FormAlert tone="error" message={`Cancelled ${b.cancelledAt ? fmtDate(b.cancelledAt) : ''}${b.cancelReason ? ` — ${b.cancelReason}` : ''}.`} />
        </div>
      )}

      <Card className="p-lg mb-lg">
        <BookingProgress status={b.status} />
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          <BookingUpdateForm bookingId={b.id} status={b.status} serviceDate={b.serviceDate} canAdvance onDone={reload} />
          <Card className="p-lg">
            <h2 className="font-title text-headline-sm text-brown mb-md">Delivery updates</h2>
            <UpdateFeed updates={b.updates} />
          </Card>
          <BookingServiceCard b={b} />
          <BookingQuotationCard b={b} />
          {b.review && (
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown">Customer review</h2>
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
          <ContactCard
            title="Customer contact"
            name={b.customer.fullName}
            email={b.customer.email}
            phone={b.customer.phone}
            revealed={contactOpen}
            note={contactOpen ? undefined : 'Contact details are shared once the customer confirms the booking with payment.'}
          />
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Price summary</h2>
            <PriceBreakdown b={b} />
            <p className="font-body text-label-sm text-brown-muted mt-sm">Your agreed service price is {money(b.servicePrice)}. Platform fee and taxes are collected by EventHub.</p>
          </Card>
          <PaymentHistory b={b} />
          {b.event.coordinator && (
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown mb-xs">Platform Coordinator</h2>
              <p className="font-body text-body-md text-brown-muted">{b.event.coordinator.fullName} oversees this event.</p>
            </Card>
          )}
          <Button variant="outline" icon="support_agent" onClick={() => setReport(true)}>
            Report an issue
          </Button>
        </aside>
      </div>
      {report && <ReportDialog open onClose={() => setReport(false)} kind="ISSUE" targetType="BOOKING" targetId={b.id} subject={b.reference} />}
    </>
  );
}
