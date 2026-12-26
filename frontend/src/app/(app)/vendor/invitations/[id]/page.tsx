'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDateTime, money } from '@/lib/format';
import type { Quotation } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Card, CardHeader, DefinitionList } from '@/components/ui/Card';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { FormAlert } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { QuotationCard } from '@/components/domain/QuotationCard';
import { QuotationForm, type VendorPackageOption } from '@/components/domain/QuotationForm';
import { ChatThread } from '@/components/domain/ChatThread';

interface InvitationDetail {
  invitation: {
    id: string;
    status: 'PENDING' | 'QUOTED' | 'DECLINED';
    message: string | null;
    createdAt: string;
    serviceRequest: {
      id: string;
      status: string;
      requirements: string;
      budgetAllocation: number | null;
      guestCount: number | null;
      attachments: string[];
      category: { id: string; name: string; slug: string };
      event: { id: string; title: string; eventType: string; startAt: string; endAt: string; city: string; venueName: string | null; guestCount: number; status: string; coordinator: { id: string; fullName: string } | null };
    };
    quotations: Quotation[];
  };
  packages: VendorPackageOption[];
  conversationId: string | null;
  availability: 'AVAILABLE' | 'BLOCKED' | 'FULL';
}

const OPEN = ['REQUESTED', 'ASSIGNED', 'QUOTED'];
const AVAIL = {
  AVAILABLE: { tone: 'success', icon: 'event_available', label: 'You are available on this date' },
  BLOCKED: { tone: 'error', icon: 'event_busy', label: 'You blocked this date' },
  FULL: { tone: 'warning', icon: 'event_busy', label: 'Your daily capacity is full' },
} as const;

type Action = 'decline' | 'delete' | 'withdraw' | null;

export default function VendorInvitationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useApi<InvitationDetail>(`/vendor/invitations/${id}`);
  const [editing, setEditing] = useState<'create' | 'edit' | 'revise' | null>(null);
  const [action, setAction] = useState<Action>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;

  const { invitation: inv, packages, conversationId, availability } = data;
  const sr = inv.serviceRequest;
  const ev = sr.event;
  const active = inv.quotations.find((q) => ['DRAFT', 'SUBMITTED', 'SHARED', 'ACCEPTED'].includes(q.status));
  const history = inv.quotations.filter((q) => q !== active);
  const open = OPEN.includes(sr.status) && ev.status !== 'CANCELLED';
  const approved = user?.vendorProfile?.verificationStatus === 'APPROVED';
  const guestCount = sr.guestCount ?? ev.guestCount;
  const avail = AVAIL[availability];
  const done = () => {
    setEditing(null);
    reload();
  };

  const submitDraft = async () => {
    if (!active) return;
    setSubmitting(true);
    try {
      await api.post(`/vendor/quotations/${active.id}/submit`);
      toast('Quotation submitted to the coordinator.', 'success');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const quoteActions = (q: Quotation) => {
    if (!open || editing) return undefined;
    if (q.status === 'DRAFT')
      return (
        <>
          <Button size="sm" onClick={submitDraft} loading={submitting} disabled={!approved} icon="send">
            Submit
          </Button>
          <Button size="sm" variant="outline-light" icon="edit" onClick={() => setEditing('edit')}>
            Edit Draft
          </Button>
          <Button size="sm" variant="ghost-light" className="text-error ml-auto" onClick={() => setAction('delete')}>
            Delete Draft
          </Button>
        </>
      );
    if (q.status === 'SUBMITTED' || q.status === 'SHARED')
      return (
        <>
          <Button size="sm" variant="outline-light" icon="edit_note" onClick={() => setEditing('revise')} disabled={!approved}>
            Revise
          </Button>
          <Button size="sm" variant="ghost-light" className="text-error ml-auto" onClick={() => setAction('withdraw')}>
            Withdraw
          </Button>
        </>
      );
    return undefined;
  };

  return (
    <>
      <PageHeader
        title={ev.title}
        description={`${sr.category.name} request · invited ${fmtDateTime(inv.createdAt)}`}
        breadcrumbs={[{ label: 'Invitations', href: '/vendor/invitations' }, { label: sr.category.name }]}
        actions={
          <div className="flex flex-wrap gap-sm">
            <StatusBadge status={inv.status} />
            {!open && <StatusBadge status={ev.status === 'CANCELLED' ? 'CANCELLED' : sr.status} prefix="Request" />}
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          {!approved && <FormAlert tone="warning" message="Your vendor profile must be approved before you can submit quotations. You can still save drafts." />}
          {!open && <FormAlert tone="info" message={ev.status === 'CANCELLED' ? 'This event was cancelled.' : 'This request is no longer accepting quotations.'} />}

          <Card className="p-lg">
            <CardHeader title="Request brief" />
            <DefinitionList
              items={[
                { label: 'Event type', value: ev.eventType },
                { label: 'Date & time', value: `${fmtDateTime(ev.startAt)} – ${new Date(ev.endAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` },
                { label: 'Location', value: [ev.venueName, ev.city].filter(Boolean).join(', ') },
                { label: 'Guests', value: guestCount },
                { label: 'Budget for this service', value: sr.budgetAllocation ? money(sr.budgetAllocation) : 'Not specified' },
                { label: 'Coordinator', value: ev.coordinator?.fullName ?? 'Not assigned' },
              ]}
            />
            <h3 className="font-label text-label-lg text-brown mt-lg mb-xs">Requirements</h3>
            <p className="font-body text-body-md text-brown-muted whitespace-pre-line">{sr.requirements}</p>
            {inv.message && (
              <>
                <h3 className="font-label text-label-lg text-brown mt-lg mb-xs">Message from the coordinator</h3>
                <p className="font-body text-body-md text-brown-muted whitespace-pre-line">{inv.message}</p>
              </>
            )}
            {sr.attachments.length > 0 && (
              <>
                <h3 className="font-label text-label-lg text-brown mt-lg mb-sm">Reference images</h3>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-sm">
                  {sr.attachments.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer" className="aspect-square rounded-lg overflow-hidden bg-cream-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="Customer reference" className="w-full h-full object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              </>
            )}
          </Card>

          {editing ? (
            <QuotationForm
              mode={editing === 'create' ? { kind: 'create', invitationId: inv.id } : { kind: editing, quotation: active! }}
              packages={packages}
              guestCount={guestCount}
              unavailable={availability !== 'AVAILABLE'}
              onDone={done}
              onCancel={() => setEditing(null)}
            />
          ) : active ? (
            <section aria-labelledby="your-quote" className="flex flex-col gap-sm">
              <h2 id="your-quote" className="font-title text-headline-sm text-cream">
                Your quotation
              </h2>
              {active.status === 'SUBMITTED' && <p className="font-body text-body-md text-cream-muted">Submitted — the coordinator will review and share it with the customer.</p>}
              {active.status === 'SHARED' && <p className="font-body text-body-md text-cream-muted">Shared with the customer for review.</p>}
              {active.status === 'ACCEPTED' && (
                <FormAlert tone="success" message="The customer accepted your quotation. A booking has been created." />
              )}
              <QuotationCard q={active} actions={quoteActions(active)} highlight={active.status === 'ACCEPTED'} />
            </section>
          ) : open && inv.status !== 'DECLINED' ? (
            <Card className="p-lg flex flex-col sm:flex-row sm:items-center justify-between gap-md">
              <div>
                <h2 className="font-title text-title-md text-brown">Ready to quote?</h2>
                <p className="font-body text-body-md text-brown-muted">Build an itemized offer{packages.length ? ' or start from one of your packages' : ''}.</p>
              </div>
              <div className="flex gap-sm shrink-0">
                {inv.status === 'PENDING' && (
                  <Button variant="ghost-light" onClick={() => setAction('decline')}>
                    Decline
                  </Button>
                )}
                <Button icon="request_quote" onClick={() => setEditing('create')}>
                  Prepare Quotation
                </Button>
              </div>
            </Card>
          ) : inv.status === 'DECLINED' ? (
            <FormAlert tone="info" message="You declined this invitation." />
          ) : null}

          {history.length > 0 && (
            <section aria-labelledby="quote-history" className="flex flex-col gap-sm">
              <h2 id="quote-history" className="font-title text-title-md text-cream">
                Previous versions
              </h2>
              {history.map((q) => (
                <QuotationCard key={q.id} q={q} />
              ))}
            </section>
          )}
        </div>

        <div className="flex flex-col gap-lg">
          <Card className="p-lg flex flex-col gap-sm">
            <h2 className="font-title text-title-md text-brown">Availability</h2>
            <Badge tone={avail.tone} icon={avail.icon}>
              {avail.label}
            </Badge>
            <ButtonLink href="/vendor/availability" size="sm" variant="outline-light" className="self-start">
              Manage Availability
            </ButtonLink>
          </Card>
          {conversationId ? (
            <Card className="p-0 overflow-hidden">
              <h2 className="font-title text-title-md text-brown px-lg pt-lg">Chat with coordinator</h2>
              <ChatThread conversationId={conversationId} compact className="h-[480px]" />
            </Card>
          ) : (
            <Card className="p-lg">
              <h2 className="font-title text-title-md text-brown mb-xs">Questions?</h2>
              <p className="font-body text-body-md text-brown-muted">A conversation with the coordinator opens once they message you about this request.</p>
            </Card>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={action === 'decline'}
        onClose={() => setAction(null)}
        title="Decline this invitation?"
        description="The coordinator will be notified and may invite another vendor."
        confirmLabel="Decline Invitation"
        tone="danger"
        onConfirm={async () => {
          await api.post(`/vendor/invitations/${inv.id}/decline`);
          toast('Invitation declined.', 'success');
          reload();
        }}
      />
      <ConfirmDialog
        open={action === 'delete'}
        onClose={() => setAction(null)}
        title="Delete this draft?"
        description="The draft quotation will be permanently removed."
        confirmLabel="Delete Draft"
        tone="danger"
        onConfirm={async () => {
          await api.delete(`/vendor/quotations/${active!.id}`);
          toast('Draft deleted.', 'success');
          reload();
        }}
      />
      <ConfirmDialog
        open={action === 'withdraw'}
        onClose={() => setAction(null)}
        title="Withdraw your quotation?"
        description="The coordinator and customer will no longer see this offer. You can prepare a new quotation afterwards while the request is open."
        confirmLabel="Withdraw Quotation"
        tone="danger"
        onConfirm={async () => {
          await api.post(`/vendor/quotations/${active!.id}/withdraw`);
          toast('Quotation withdrawn.', 'success');
          reload();
        }}
      />
    </>
  );
}
