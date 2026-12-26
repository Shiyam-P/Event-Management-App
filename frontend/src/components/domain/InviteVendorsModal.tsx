'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, qs } from '@/lib/api';
import { useApi, useDebounced, useFormErrors } from '@/lib/hooks';
import { cn } from '@/lib/cn';
import { priceWithBasis } from '@/lib/format';
import type { PricingBasis } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Checkbox, FormAlert, Input, Textarea } from '@/components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

interface Match {
  id: string;
  slug: string;
  businessName: string;
  city: string | null;
  maxGuestCapacity: number | null;
  startingPrice: number | null;
  startingPriceBasis: PricingBasis | null;
  ratingAvg: number;
  ratingCount: number;
  availability: 'AVAILABLE' | 'BLOCKED' | 'FULL';
  capacityFits: boolean;
  invitationStatus: string | null;
  preferred: boolean;
  servesCity: boolean;
}

const MAX = 10;

export function InviteVendorsModal({ requestId, categoryName, city, open, onClose, onDone }: { requestId: string; categoryName: string; city: string; open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const dq = useDebounced(q);
  const dcity = useDebounced(cityFilter);
  const { data, error, loading, reload } = useApi<{ vendors: Match[]; guests: number }>(
    open ? `/coordinator/requests/${requestId}/matches${qs({ q: dq, city: dcity, onlyAvailable: String(onlyAvailable) })}` : null,
  );

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else if (n.size < MAX) n.add(id);
      return n;
    });

  const close = () => {
    if (busy) return;
    setSelected(new Set());
    setMessage('');
    errors.reset();
    onClose();
  };

  const invite = async () => {
    errors.reset();
    setBusy(true);
    try {
      const res = await api.post<{ invited: number; skipped: number }>(`/coordinator/requests/${requestId}/invitations`, { vendorIds: [...selected], message: message.trim() || undefined });
      toast(`${res.invited} vendor${res.invited === 1 ? '' : 's'} invited${res.skipped ? ` (${res.skipped} already invited)` : ''}.`, 'success');
      setBusy(false);
      setSelected(new Set());
      setMessage('');
      onDone();
      onClose();
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title={`Invite ${categoryName} vendors`}
      description={`Approved vendors offering ${categoryName.toLowerCase()}. Preferred and local vendors are listed first.`}
      footer={
        <>
          <span className="mr-auto font-body text-label-sm text-brown-muted">
            {selected.size} of {MAX} selected
          </span>
          <Button variant="outline-light" onClick={close} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={invite} loading={busy} disabled={!selected.size} icon="send">
            Send Invitations
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general || errors.fields.vendorIds} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
          <Input icon="search" type="search" aria-label="Search vendors" placeholder="Search by name" value={q} onChange={(e) => setQ(e.target.value)} />
          <Input icon="location_on" aria-label="Filter by city" placeholder={`City (event in ${city})`} value={cityFilter} onChange={(e) => setCityFilter(e.target.value)} />
        </div>
        <Checkbox checked={onlyAvailable} onChange={(e) => setOnlyAvailable(e.target.checked)} label="Only show vendors available on the event date" />

        {loading && !data ? (
          <ListSkeleton rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : !data?.vendors.length ? (
          <EmptyState icon="person_search" title="No matching vendors" description="Try clearing filters or including unavailable vendors." />
        ) : (
          <ul className="flex flex-col gap-sm max-h-[44vh] overflow-y-auto pr-xs" aria-label="Matching vendors">
            {data.vendors.map((v) => {
              const invited = !!v.invitationStatus;
              const checked = selected.has(v.id);
              return (
                <li
                  key={v.id}
                  className={cn(
                    'flex items-start gap-md p-md rounded-lg border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-burgundy',
                    invited ? 'bg-cream-muted border-cream-border' : checked ? 'border-burgundy bg-burgundy-tint' : 'border-cream-border hover:border-brown-muted',
                  )}
                >
                  <label className={cn('flex flex-1 min-w-0 items-start gap-md', invited ? 'cursor-not-allowed' : 'cursor-pointer')}>
                    <input
                      type="checkbox"
                      className="mt-xs h-4 w-4 accent-burgundy"
                      checked={checked || invited}
                      disabled={invited || (!checked && selected.size >= MAX)}
                      onChange={() => toggle(v.id)}
                    />
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-xs">
                        <span className="font-label text-label-lg text-brown">{v.businessName}</span>
                        {v.preferred && (
                          <Badge tone="brand" icon="star">
                            Customer preferred
                          </Badge>
                        )}
                        {invited && <StatusBadge status={v.invitationStatus!} prefix="Invite" />}
                      </span>
                      <span className="block font-body text-label-sm text-brown-muted mt-xs">
                        {v.city ?? '—'}
                        {v.startingPrice ? ` · from ${priceWithBasis(v.startingPrice, v.startingPriceBasis)}` : ''}
                        {v.ratingCount ? ` · ★ ${Number(v.ratingAvg).toFixed(1)} (${v.ratingCount})` : ''}
                        {v.maxGuestCapacity ? ` · up to ${v.maxGuestCapacity} guests` : ''}
                      </span>
                      <span className="flex flex-wrap gap-xs mt-xs">
                        <Badge tone={v.availability === 'AVAILABLE' ? 'success' : 'warning'} icon={v.availability === 'AVAILABLE' ? 'event_available' : 'event_busy'}>
                          {v.availability === 'AVAILABLE' ? 'Available' : v.availability === 'FULL' ? 'Fully booked' : 'Date blocked'}
                        </Badge>
                        {!v.capacityFits && (
                          <Badge tone="warning" icon="groups">
                            Below {data.guests} guests
                          </Badge>
                        )}
                        {!v.servesCity && (
                          <Badge tone="neutral" icon="location_off">
                            Outside {city}
                          </Badge>
                        )}
                      </span>
                    </span>
                  </label>
                  <Link href={`/vendors/${v.slug}`} target="_blank" className="font-label text-label-sm text-burgundy hover:underline shrink-0" aria-label={`${v.businessName} profile (opens in new tab)`}>
                    Profile
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Textarea label="Message to vendors" hint="Optional — shown with the invitation" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} />
      </div>
    </Modal>
  );
}
