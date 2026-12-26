'use client';

import { fmtDate, fmtDateTime, humanize, money } from '@/lib/format';
import { Card, DefinitionList } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { QuotationItems } from './QuotationCard';
import { METHOD_LABEL, type BookingDetail } from './BookingDetailTypes';

export function BookingServiceCard({ b }: { b: BookingDetail }) {
  return (
    <Card className="p-lg">
      <h2 className="font-title text-headline-sm text-brown mb-md">Service details</h2>
      <DefinitionList
        items={[
          { label: 'Service', value: b.serviceRequest.category.name },
          { label: 'Service date', value: fmtDateTime(b.event.startAt) },
          { label: 'Event', value: `${b.event.title} (${b.event.eventType})` },
          { label: 'Venue', value: [b.event.venueName, b.event.address, b.event.city].filter(Boolean).join(', ') },
          { label: 'Guests', value: b.quotation.guestCapacity ? `Up to ${b.quotation.guestCapacity} (event: ${b.event.guestCount})` : b.event.guestCount },
          { label: 'Coordinator', value: b.event.coordinator?.fullName ?? '—' },
          { label: 'Booked on', value: fmtDate(b.createdAt) },
          { label: 'Quotation', value: `${b.quotation.reference} · v${b.quotation.version}` },
        ]}
      />
    </Card>
  );
}

export function BookingQuotationCard({ b }: { b: BookingDetail }) {
  const q = b.quotation;
  return (
    <Card className="p-lg flex flex-col gap-md">
      <h2 className="font-title text-headline-sm text-brown">Accepted scope</h2>
      <p className="font-body text-body-md text-brown-muted whitespace-pre-line">{q.scope}</p>
      <QuotationItems q={q} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        {q.inclusions.length > 0 && (
          <div>
            <h3 className="font-label text-label-sm text-brown mb-xs">Included</h3>
            <ul className="flex flex-col gap-xs font-body text-body-md">
              {q.inclusions.map((i) => (
                <li key={i} className="flex gap-xs">
                  <Icon name="check" className="text-success text-[18px]" />
                  {i}
                </li>
              ))}
            </ul>
          </div>
        )}
        {q.exclusions.length > 0 && (
          <div>
            <h3 className="font-label text-label-sm text-brown mb-xs">Not included</h3>
            <ul className="flex flex-col gap-xs font-body text-body-md text-brown-muted">
              {q.exclusions.map((i) => (
                <li key={i} className="flex gap-xs">
                  <Icon name="close" className="text-[18px]" />
                  {i}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {(q.paymentSchedule || q.cancellationTerms || b.vendor.cancellationPolicy) && (
        <div className="flex flex-col gap-sm pt-md border-t border-cream-border">
          {q.paymentSchedule && (
            <p className="font-body text-body-md">
              <span className="font-label text-brown">Payment schedule: </span>
              <span className="text-brown-muted">{q.paymentSchedule}</span>
            </p>
          )}
          {(q.cancellationTerms || b.vendor.cancellationPolicy) && (
            <p className="font-body text-body-md">
              <span className="font-label text-brown">Cancellation terms: </span>
              <span className="text-brown-muted">{q.cancellationTerms ?? b.vendor.cancellationPolicy}</span>
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

export function PaymentHistory({ b, linkPayments }: { b: BookingDetail; linkPayments?: boolean }) {
  return (
    <Card className="p-lg">
      <h2 className="font-title text-headline-sm text-brown mb-md">Payments</h2>
      {!b.payments.length ? (
        <p className="font-body text-body-md text-brown-muted">No payments yet.</p>
      ) : (
        <ul className="divide-y divide-cream-border">
          {b.payments.map((p) => (
            <li key={p.id} className="py-sm flex flex-wrap items-center justify-between gap-sm">
              <div>
                <p className="font-label text-label-lg text-brown">
                  {humanize(p.kind)} · {METHOD_LABEL[p.method] ?? p.method}
                </p>
                <p className="font-body text-label-sm text-brown-muted">
                  <span className="font-mono">{p.transactionRef}</span> · {fmtDateTime(p.createdAt)}
                </p>
                {p.failureReason && <p className="font-body text-label-sm text-error mt-xs">{p.failureReason}</p>}
              </div>
              <div className="flex items-center gap-sm">
                <span className="font-mono text-mono-md tabular-nums">{money(p.amount)}</span>
                <StatusBadge status={p.status} />
                {linkPayments && ['PROCESSING', 'PENDING'].includes(p.status) && (
                  <a href={`/customer/payments/${p.id}`} className="font-label text-label-sm text-burgundy hover:underline">
                    Open
                  </a>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ContactCard({ title, name, email, phone, revealed, note }: { title: string; name: string; email: string; phone: string | null; revealed: boolean; note?: string }) {
  return (
    <Card className="p-lg">
      <h2 className="font-title text-title-md text-brown mb-sm">{title}</h2>
      <p className="font-label text-label-lg text-brown">{name}</p>
      <ul className="flex flex-col gap-xs mt-sm font-body text-body-md text-brown-muted">
        <li className="flex items-center gap-xs">
          <Icon name="mail" className="text-[18px]" />
          {revealed ? (
            <a href={`mailto:${email}`} className="text-burgundy hover:underline break-all">
              {email}
            </a>
          ) : (
            email
          )}
        </li>
        {phone && (
          <li className="flex items-center gap-xs">
            <Icon name="call" className="text-[18px]" />
            {revealed ? (
              <a href={`tel:${phone}`} className="text-burgundy hover:underline">
                {phone}
              </a>
            ) : (
              phone
            )}
          </li>
        )}
      </ul>
      {!revealed && (
        <p className="font-body text-label-sm text-brown-muted mt-sm flex items-start gap-xs">
          <Icon name="lock" className="text-[16px]" />
          {note ?? 'Full contact details are shared once the booking is confirmed.'}
        </p>
      )}
    </Card>
  );
}
