'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDateTime, money } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { Button, ButtonLink } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/Badge';
import { Card, DefinitionList } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { FormAlert } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { ChatThread } from '@/components/domain/ChatThread';
import { AddServiceModal, EditEventModal, EditServiceModal } from '@/components/domain/EventForms';
import type { EventDetail, EventRequest } from '@/components/domain/EventDetailTypes';

const REQUEST_HINT: Record<string, string> = {
  REQUESTED: 'Waiting for your coordinator to invite vendors.',
  ASSIGNED: 'Vendors have been invited and are preparing quotations.',
  QUOTED: 'Quotations are being reviewed by your coordinator.',
  ACCEPTED: 'You accepted a quotation for this service.',
  CANCELLED: 'This service request was cancelled.',
  CLOSED: 'This service request is closed.',
};

function ServiceCard({ r, editable, onEdit, onCancel }: { r: EventRequest; editable: boolean; onEdit: () => void; onCancel: () => void }) {
  const shared = r.quotations.filter((q) => ['SHARED', 'ACCEPTED'].includes(q.status));
  const b = r.activeBooking;
  return (
    <Card as="article" className="p-lg flex flex-col gap-md">
      <header className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex items-center gap-sm">
          <span className="w-10 h-10 rounded-lg bg-burgundy-tint text-burgundy flex items-center justify-center">
            <Icon name={r.category.icon} />
          </span>
          <div>
            <h3 className="font-title text-title-md text-brown">{r.category.name}</h3>
            <p className="font-body text-label-sm text-brown-muted">
              {r.status === 'QUOTED' && shared.length && !b
                ? `${shared.length} quotation${shared.length === 1 ? '' : 's'} ready for you to compare.`
                : REQUEST_HINT[r.status]}
            </p>
          </div>
        </div>
        <StatusBadge status={b?.status === 'PAYMENT_PENDING' ? 'PAYMENT_PENDING' : r.status === 'ACCEPTED' && b ? b.status : r.status} />
      </header>
      <p className="font-body text-body-md text-brown-muted line-clamp-3 whitespace-pre-line">{r.requirements}</p>
      <div className="flex flex-wrap gap-md font-body text-label-sm text-brown-muted">
        {r.budgetAllocation && <span>Budget {money(r.budgetAllocation)}</span>}
        {r.guestCount && <span>{r.guestCount} guests</span>}
        {r.preferredVendor && (
          <span>
            Preferred:{' '}
            <Link href={`/vendors/${r.preferredVendor.slug}`} className="text-burgundy hover:underline">
              {r.preferredVendor.businessName}
            </Link>
          </span>
        )}
        {r.attachments.length > 0 && <span>{r.attachments.length} attachment(s)</span>}
      </div>
      {b && (
        <div className="rounded-lg bg-cream-surface border border-cream-border p-md flex flex-wrap items-center justify-between gap-sm">
          <div>
            <p className="font-label text-label-lg text-brown">{b.vendor.businessName}</p>
            <p className="font-body text-label-sm text-brown-muted">
              {b.reference} · {money(b.totalAmount)} · paid {money(b.amountPaid)}
            </p>
          </div>
          <ButtonLink href={`/customer/bookings/${b.id}`} size="sm" variant={b.status === 'PAYMENT_PENDING' ? 'primary' : 'outline-light'}>
            {b.status === 'PAYMENT_PENDING' ? 'Complete Payment' : 'View Booking'}
          </ButtonLink>
        </div>
      )}
      <div className="flex flex-wrap gap-sm pt-sm border-t border-cream-border">
        {r.status !== 'CANCELLED' && (
          <ButtonLink href={`/customer/requests/${r.id}/quotations`} size="sm" variant={shared.length && !b ? 'secondary' : 'outline-light'} icon="compare_arrows">
            {shared.length ? `Compare quotations (${shared.length})` : 'Quotations'}
          </ButtonLink>
        )}
        {editable && ['REQUESTED', 'ASSIGNED', 'QUOTED'].includes(r.status) && (
          <Button size="sm" variant="ghost-light" icon="edit" onClick={onEdit}>
            Edit requirements
          </Button>
        )}
        {editable && !b && !['CANCELLED', 'CLOSED', 'ACCEPTED'].includes(r.status) && (
          <Button size="sm" variant="ghost-light" icon="close" onClick={onCancel} className="text-error">
            Remove service
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function CustomerEventPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ event: EventDetail }>(`/events/${id}`);
  const [modal, setModal] = useState<null | 'edit' | 'add' | 'cancel' | 'delete' | 'submit'>(null);
  const [editing, setEditing] = useState<EventRequest | null>(null);
  const [cancelling, setCancelling] = useState<EventRequest | null>(null);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const e = data.event;
  const closed = ['CANCELLED', 'COMPLETED'].includes(e.status);
  const active = e.requests.filter((r) => r.status !== 'CANCELLED');
  const bookings = e.requests.map((r) => r.activeBooking).filter(Boolean) as NonNullable<EventRequest['activeBooking']>[];
  const committed = bookings.reduce((s, b) => s + b.totalAmount, 0);
  const paid = bookings.reduce((s, b) => s + b.amountPaid, 0);
  const lockDate = bookings.length > 0;

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'My Events', href: '/customer/events' }, { label: e.title }]}
        title={e.title}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <StatusBadge status={e.status} />
            <span>
              {e.eventType} · {fmtDateTime(e.startAt)} · {e.city}
            </span>
          </span>
        }
        actions={
          <>
            {!closed && (
              <Button variant="outline" icon="edit" onClick={() => setModal('edit')}>
                Edit details
              </Button>
            )}
            {e.status === 'DRAFT' && (
              <>
                <Button variant="ghost" icon="delete" onClick={() => setModal('delete')}>
                  Delete draft
                </Button>
                <Button icon="send" onClick={() => setModal('submit')}>
                  Submit Requirements
                </Button>
              </>
            )}
            {!closed && e.status !== 'DRAFT' && (
              <Button variant="ghost" icon="event_busy" onClick={() => setModal('cancel')}>
                Cancel event
              </Button>
            )}
          </>
        }
      />

      {e.status === 'CANCELLED' && <FormAlert tone="error" message={`This event was cancelled${e.cancelReason ? `: ${e.cancelReason}` : '.'}`} />}
      {e.status === 'DRAFT' && <FormAlert tone="info" message="This event is a draft. Submit your requirements so a Platform Coordinator can start inviting vendors." />}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl mt-lg">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          <div className="flex items-center justify-between gap-md">
            <h2 className="font-title text-headline-sm text-cream">Services ({active.length})</h2>
            {!closed && (
              <Button variant="secondary" size="sm" icon="add" onClick={() => setModal('add')}>
                Add Service
              </Button>
            )}
          </div>
          {e.requests.length ? (
            e.requests.map((r) => <ServiceCard key={r.id} r={r} editable={!closed} onEdit={() => setEditing(r)} onCancel={() => setCancelling(r)} />)
          ) : (
            <Card className="p-xl text-center">
              <p className="font-body text-body-md text-brown-muted">No services yet. Add the services this event needs.</p>
            </Card>
          )}

          {e.conversationId ? (
            <section>
              <h2 className="font-title text-headline-sm text-cream mb-md">Messages with your coordinator</h2>
              <ChatThread conversationId={e.conversationId} compact />
            </section>
          ) : (
            e.status !== 'DRAFT' && (
              <FormAlert tone="info" message="A messaging thread opens as soon as a Platform Coordinator is assigned to your event." />
            )
          )}
        </div>

        <aside className="flex flex-col gap-lg">
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Event details</h2>
            <DefinitionList
              className="sm:grid-cols-1"
              items={[
                { label: 'Date & time', value: `${fmtDateTime(e.startAt)}${e.endAt ? ` – ${fmtDateTime(e.endAt)}` : ''}` },
                { label: 'Location', value: [e.venueName, e.address, e.city].filter(Boolean).join(', ') },
                { label: 'Guests', value: e.guestCount },
                ...(e.description ? [{ label: 'Description', value: e.description }] : []),
              ]}
            />
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Budget</h2>
            <dl className="flex flex-col gap-sm font-body text-body-md">
              <div className="flex justify-between">
                <dt className="text-brown-muted">Expected budget</dt>
                <dd className="font-mono">{money(e.budget)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-brown-muted">Booked services</dt>
                <dd className="font-mono">{money(committed)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-brown-muted">Paid so far</dt>
                <dd className="font-mono text-success">{money(paid)}</dd>
              </div>
            </dl>
            <div className="h-2 rounded-full bg-cream-muted mt-md overflow-hidden" role="progressbar" aria-label="Budget committed" aria-valuenow={Math.round((committed / e.budget) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div className={committed > e.budget ? 'h-full bg-error' : 'h-full bg-burgundy'} style={{ width: `${Math.min((committed / e.budget) * 100, 100)}%` }} />
            </div>
            {committed > e.budget && <p className="font-body text-label-sm text-error mt-xs">Booked services exceed your expected budget.</p>}
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-sm">Platform Coordinator</h2>
            {e.coordinator ? (
              <div className="flex items-center gap-md">
                <span className="w-10 h-10 rounded-full bg-burgundy text-cream flex items-center justify-center font-label">{e.coordinator.fullName[0]}</span>
                <div>
                  <p className="font-label text-label-lg text-brown">{e.coordinator.fullName}</p>
                  <p className="font-body text-label-sm text-brown-muted">Invites vendors and shares quotations</p>
                </div>
              </div>
            ) : (
              <p className="font-body text-body-md text-brown-muted">{e.status === 'DRAFT' ? 'Assigned after you submit requirements.' : 'A coordinator will be assigned shortly.'}</p>
            )}
          </Card>
        </aside>
      </div>

      <EditEventModal event={e} open={modal === 'edit'} onClose={() => setModal(null)} onSaved={reload} lockDate={lockDate} />
      <AddServiceModal eventId={e.id} existing={active.map((r) => r.category.id)} open={modal === 'add'} onClose={() => setModal(null)} onSaved={reload} />
      {editing && <EditServiceModal request={editing} open onClose={() => setEditing(null)} onSaved={reload} />}

      <ConfirmDialog
        open={!!cancelling}
        onClose={() => setCancelling(null)}
        title={`Remove ${cancelling?.category.name ?? 'service'}?`}
        description="Pending quotations for this service will be closed. Other services in your event are not affected."
        confirmLabel="Remove Service"
        tone="danger"
        onConfirm={async () => {
          await api.post(`/requests/${cancelling!.id}/cancel`);
          toast('Service removed.', 'success');
          reload();
        }}
      />
      <ConfirmDialog
        open={modal === 'submit'}
        onClose={() => setModal(null)}
        title="Submit requirements?"
        description="A Platform Coordinator will be assigned to invite vendors and share quotations with you."
        confirmLabel="Submit"
        onConfirm={async () => {
          await api.post(`/events/${e.id}/submit`);
          toast('Requirements submitted.', 'success');
          reload();
        }}
      />
      <ConfirmDialog
        open={modal === 'delete'}
        onClose={() => setModal(null)}
        title="Delete this draft?"
        description="The draft and its services will be permanently deleted."
        confirmLabel="Delete Draft"
        tone="danger"
        onConfirm={async () => {
          await api.delete(`/events/${e.id}`);
          toast('Draft deleted.', 'success');
          router.replace('/customer/events');
        }}
      />
      <ConfirmDialog
        open={modal === 'cancel'}
        onClose={() => setModal(null)}
        title="Cancel this event?"
        description={
          <>
            All open service requests will be closed and active bookings cancelled.
            {bookings.some((b) => b.amountPaid > 0) && ' Paid bookings will be submitted for refund review according to each vendor’s accepted terms.'} This cannot be undone.
          </>
        }
        confirmLabel="Cancel Event"
        cancelLabel="Keep event"
        tone="danger"
        reason={{ label: 'Reason for cancelling', required: true }}
        onConfirm={async (reason) => {
          const res = await api.post<{ outcomes: { reference: string; vendor: string; refundStatus: string }[] }>(`/events/${e.id}/cancel`, { reason });
          const refunds = res.outcomes.filter((o) => o.refundStatus === 'REQUESTED').length;
          toast(`Event cancelled.${refunds ? ` ${refunds} refund request(s) submitted.` : ''}`, 'success');
          reload();
        }}
      />
    </>
  );
}
