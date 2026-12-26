'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, fmtDateTime, fmtTime, money } from '@/lib/format';
import type { Quotation } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Card, DefinitionList } from '@/components/ui/Card';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { FormAlert, Select } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { QuotationCard } from './QuotationCard';
import { InviteVendorsModal } from './InviteVendorsModal';
import { AddServiceModal, EditServiceModal } from './EventForms';
import { ChatThread } from './ChatThread';
import { ReportDialog } from './ReportDialog';
import type { EventDetail, EventRequest } from './EventDetailTypes';

type Staff = 'coordinator' | 'admin';
const OPEN = ['REQUESTED', 'ASSIGNED', 'QUOTED'];

function RequestPanel({ r, event, staff, onChange }: { r: EventRequest; event: EventDetail; staff: Staff; onChange: () => void }) {
  const toast = useToast();
  const [inviting, setInviting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [sharing, setSharing] = useState<string | null>(null);
  const open = OPEN.includes(r.status) && event.status !== 'CANCELLED';
  const live = r.quotations.filter((q) => ['SUBMITTED', 'SHARED', 'ACCEPTED'].includes(q.status));
  const others = r.quotations.filter((q) => !live.includes(q));
  const lowest = live.filter((q) => !q.isExpired).reduce<Quotation | null>((m, q) => (!m || q.amount < m.amount ? q : m), null);
  const toShare = r.quotations.filter((q) => q.status === 'SUBMITTED' && !q.isExpired).length;

  const share = async (q: Quotation) => {
    setSharing(q.id);
    try {
      await api.post(`/quotations/${q.id}/share`);
      toast(`${q.vendor.businessName}'s quotation shared with the customer.`, 'success');
      onChange();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSharing(null);
    }
  };

  return (
    <Card as="section" className="p-lg flex flex-col gap-md" aria-labelledby={`req-${r.id}`}>
      <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-sm">
        <div className="flex items-start gap-md">
          <span className="w-10 h-10 rounded-lg bg-burgundy-tint text-burgundy flex items-center justify-center shrink-0">
            <Icon name={r.category.icon} />
          </span>
          <div>
            <h2 id={`req-${r.id}`} className="font-title text-headline-sm text-brown">
              {r.category.name}
            </h2>
            <div className="flex flex-wrap items-center gap-xs mt-xs">
              <StatusBadge status={r.status} />
              {toShare > 0 && (
                <Badge tone="warning" icon="share">
                  {toShare} to share
                </Badge>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-sm">
          {open && staff === 'coordinator' && (
            <Button size="sm" variant="ghost-light" icon="edit" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          {open && (
            <Button size="sm" icon="person_add" onClick={() => setInviting(true)}>
              Invite Vendors
            </Button>
          )}
        </div>
      </header>

      <DefinitionList
        items={[
          { label: 'Budget', value: r.budgetAllocation ? money(r.budgetAllocation) : 'Not specified' },
          { label: 'Guests', value: r.guestCount ?? event.guestCount },
          { label: 'Preferred vendor', value: r.preferredVendor ? <Link href={`/vendors/${r.preferredVendor.slug}`} className="text-burgundy hover:underline">{r.preferredVendor.businessName}</Link> : 'None' },
        ]}
      />
      <p className="font-body text-body-md text-brown-muted whitespace-pre-line">{r.requirements}</p>
      {r.attachments.length > 0 && (
        <div className="flex flex-wrap gap-sm">
          {r.attachments.map((src) => (
            <a key={src} href={src} target="_blank" rel="noreferrer" className="w-16 h-16 rounded-lg overflow-hidden bg-cream-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="Customer reference" className="w-full h-full object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}

      <div>
        <h3 className="font-label text-label-lg text-brown mb-sm">Invitations ({r.invitations?.length ?? 0})</h3>
        {r.invitations?.length ? (
          <ul className="flex flex-wrap gap-sm">
            {r.invitations.map((i) => (
              <li key={i.id} className="inline-flex items-center gap-sm rounded-full border border-cream-border pl-md pr-xs py-xs">
                <Link href={`/vendors/${i.vendor.slug}`} className="font-label text-label-sm text-brown hover:text-burgundy">
                  {i.vendor.businessName}
                </Link>
                <StatusBadge status={i.status} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="font-body text-body-md text-brown-muted">{open ? 'No vendors invited yet. Invite matching vendors to start receiving quotations.' : 'No invitations.'}</p>
        )}
      </div>

      {live.length > 0 && (
        <div className="flex flex-col gap-sm">
          <h3 className="font-label text-label-lg text-brown">Quotations</h3>
          {live.map((q) => (
            <QuotationCard
              key={q.id}
              q={q}
              lowest={live.length > 1 && lowest?.id === q.id}
              highlight={q.status === 'ACCEPTED'}
              actions={
                q.status === 'SUBMITTED' && !q.isExpired && open ? (
                  <Button size="sm" icon="share" onClick={() => share(q)} loading={sharing === q.id}>
                    Share with Customer
                  </Button>
                ) : q.status === 'SUBMITTED' && q.isExpired ? (
                  <span className="font-body text-label-sm text-warning">Expired — ask the vendor to revise</span>
                ) : undefined
              }
            />
          ))}
        </div>
      )}
      {others.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer font-label text-label-sm text-brown-muted hover:text-brown">{others.length} closed or draft quotation(s)</summary>
          <div className="flex flex-col gap-sm mt-sm">
            {others.map((q) => (
              <QuotationCard key={q.id} q={q} />
            ))}
          </div>
        </details>
      )}

      {r.bookings.length > 0 && (
        <div>
          <h3 className="font-label text-label-lg text-brown mb-sm">Bookings</h3>
          <ul className="divide-y divide-cream-border">
            {r.bookings.map((b) => (
              <li key={b.id}>
                <Link href={`/${staff}/bookings/${b.id}`} className="py-sm flex flex-wrap items-center justify-between gap-sm hover:text-burgundy">
                  <span>
                    <span className="font-mono text-mono-md">{b.reference}</span>
                    <span className="font-body text-body-md text-brown-muted"> · {b.vendor.businessName}</span>
                  </span>
                  <span className="flex items-center gap-sm">
                    <span className="font-mono text-label-sm text-brown-muted">
                      {money(b.amountPaid)} / {money(b.totalAmount)}
                    </span>
                    <StatusBadge status={b.status} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <InviteVendorsModal requestId={r.id} categoryName={r.category.name} city={event.city} open={inviting} onClose={() => setInviting(false)} onDone={onChange} />
      {editing && <EditServiceModal request={r} open onClose={() => setEditing(false)} onSaved={onChange} />}
    </Card>
  );
}

function AdminControls({ event, onChange }: { event: EventDetail; onChange: () => void }) {
  const toast = useToast();
  const { data } = useApi<{ coordinators: { id: string; fullName: string; activeEvents: number }[] }>('/admin/coordinators');
  const [coordinatorId, setCoordinatorId] = useState(event.coordinator?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const active = !['DRAFT', 'CANCELLED', 'COMPLETED'].includes(event.status);

  const assign = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.post(`/admin/events/${event.id}/assign`, { coordinatorId });
      toast('Coordinator assigned.', 'success');
      onChange();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg flex flex-col gap-md">
      <h2 className="font-title text-title-md text-brown">Admin controls</h2>
      {active ? (
        <>
          <Select label={event.coordinator ? 'Reassign coordinator' : 'Assign coordinator'} value={coordinatorId} onChange={(e) => setCoordinatorId(e.target.value)}>
            <option value="">Select coordinator</option>
            {data?.coordinators.map((c) => (
              <option key={c.id} value={c.id}>
                {c.fullName} — {c.activeEvents} active
              </option>
            ))}
          </Select>
          <FormAlert message={error} />
          <Button size="sm" onClick={assign} loading={busy} disabled={!coordinatorId || coordinatorId === event.coordinator?.id} className="self-start">
            {event.coordinator ? 'Reassign' : 'Assign'}
          </Button>
        </>
      ) : (
        <p className="font-body text-body-md text-brown-muted">Coordinators can only be assigned to active events.</p>
      )}
      {!['CANCELLED', 'COMPLETED'].includes(event.status) && (
        <Button size="sm" variant="ghost-light" className="text-error self-start" icon="cancel" onClick={() => setCancelOpen(true)}>
          Cancel event
        </Button>
      )}
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this event?"
        description="All active bookings are cancelled. Paid bookings get a refund request that you review under Bookings. The customer, vendors and coordinator are notified."
        confirmLabel="Cancel Event"
        cancelLabel="Keep event"
        tone="danger"
        reason={{ label: 'Reason', required: true }}
        onConfirm={async (reason) => {
          await api.post(`/events/${event.id}/cancel`, { reason });
          toast('Event cancelled.', 'success');
          onChange();
        }}
      />
    </Card>
  );
}

export function StaffEventWorkspace({ eventId, staff }: { eventId: string; staff: Staff }) {
  const { data, error, loading, reload } = useApi<{ event: EventDetail }>(`/events/${eventId}`);
  const [adding, setAdding] = useState(false);
  const [issue, setIssue] = useState(false);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const e = data.event;
  const requests = e.requests.filter((r) => r.status !== 'CANCELLED');
  const cancelled = e.requests.filter((r) => r.status === 'CANCELLED');
  const editable = !['CANCELLED', 'COMPLETED'].includes(e.status);

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: staff === 'admin' ? 'Events' : 'Assigned Events', href: `/${staff}/events` }, { label: e.title }]}
        title={e.title}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <StatusBadge status={e.status} />
            <span>
              {e.eventType} · {fmtDate(e.startAt)} {fmtTime(e.startAt)} · {e.city}
            </span>
          </span>
        }
        actions={
          <>
            {staff === 'coordinator' && editable && (
              <Button variant="outline" icon="add" onClick={() => setAdding(true)}>
                Add Service
              </Button>
            )}
            {staff === 'coordinator' && (
              <Button variant="outline" icon="report" onClick={() => setIssue(true)}>
                Raise Issue
              </Button>
            )}
          </>
        }
      />
      {e.status === 'CANCELLED' && (
        <div className="mb-lg">
          <FormAlert tone="error" message={`Cancelled ${e.cancelledAt ? fmtDate(e.cancelledAt) : ''}${e.cancelReason ? ` — ${e.cancelReason}` : ''}`} />
        </div>
      )}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          {requests.length ? (
            requests.map((r) => <RequestPanel key={r.id} r={r} event={e} staff={staff} onChange={reload} />)
          ) : (
            <Card className="p-lg">
              <p className="font-body text-body-md text-brown-muted">No active service requests on this event.</p>
            </Card>
          )}
          {cancelled.length > 0 && <p className="font-body text-label-sm text-cream-muted">{cancelled.map((r) => r.category.name).join(', ')} — cancelled by the customer.</p>}
        </div>
        <aside className="flex flex-col gap-lg">
          {staff === 'admin' && <AdminControls event={e} onChange={reload} />}
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Event details</h2>
            <DefinitionList
              items={[
                { label: 'Customer', value: e.customer.fullName },
                { label: 'Contact', value: `${e.customer.email}${e.customer.phone ? ` · ${e.customer.phone}` : ''}` },
                { label: 'Date', value: `${fmtDateTime(e.startAt)}${e.endAt ? ` – ${fmtTime(e.endAt)}` : ''}` },
                { label: 'Venue', value: [e.venueName, e.address, e.city].filter(Boolean).join(', ') },
                { label: 'Guests', value: e.guestCount },
                { label: 'Total budget', value: money(e.budget) },
                { label: 'Coordinator', value: e.coordinator?.fullName ?? 'Unassigned' },
              ]}
            />
            {e.description && <p className="font-body text-body-md text-brown-muted mt-md whitespace-pre-line">{e.description}</p>}
          </Card>
          {e.conversationId ? (
            <Card className="p-0 overflow-hidden">
              <h2 className="font-title text-title-md text-brown px-lg pt-lg">Chat with customer</h2>
              <ChatThread conversationId={e.conversationId} compact className="h-[480px]" />
            </Card>
          ) : staff === 'coordinator' ? (
            <Card className="p-lg">
              <p className="font-body text-body-md text-brown-muted">The customer conversation opens once you&apos;re assigned to this event.</p>
            </Card>
          ) : null}
          {staff === 'coordinator' && (
            <ButtonLink href="/coordinator/bookings" variant="outline" icon="book_online">
              All booking progress
            </ButtonLink>
          )}
        </aside>
      </div>
      {adding && <AddServiceModal eventId={e.id} existing={requests.map((r) => r.category.id)} open onClose={() => setAdding(false)} onSaved={reload} />}
      {issue && <ReportDialog open onClose={() => setIssue(false)} kind="ISSUE" targetType="EVENT" targetId={e.id} subject={e.title} />}
    </>
  );
}
