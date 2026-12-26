'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useFormErrors } from '@/lib/hooks';
import { money, priceWithBasis, toDateInput } from '@/lib/format';
import type { PricingBasis, Quotation } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormAlert, Input, Select, Textarea } from '@/components/ui/Field';
import { ListInput } from '@/components/ui/Inputs';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';

export interface VendorPackageOption {
  id: string;
  name: string;
  price: number;
  pricingBasis: PricingBasis;
  inclusions: string[];
  exclusions: string[];
  maxGuests: number | null;
}

type Mode = { kind: 'create'; invitationId: string } | { kind: 'edit'; quotation: Quotation } | { kind: 'revise'; quotation: Quotation };

interface Item {
  description: string;
  quantity: string;
  unitPrice: string;
}

const inDays = (n: number) => toDateInput(new Date(Date.now() + n * 86400000));

export function QuotationForm({ mode, packages, guestCount, defaultCancellation, unavailable, onDone, onCancel }: { mode: Mode; packages: VendorPackageOption[]; guestCount: number; defaultCancellation?: string | null; unavailable?: boolean; onDone: () => void; onCancel?: () => void }) {
  const toast = useToast();
  const q = mode.kind === 'create' ? null : mode.quotation;
  const [f, setF] = useState({
    packageId: q?.package?.id ?? '',
    scope: q?.scope ?? '',
    items: (q?.items.map((i) => ({ description: i.description, quantity: String(i.quantity), unitPrice: String(i.unitPrice) })) ?? [{ description: '', quantity: '1', unitPrice: '' }]) as Item[],
    guestCapacity: q?.guestCapacity?.toString() ?? String(guestCount || ''),
    inclusions: q?.inclusions ?? [],
    exclusions: q?.exclusions ?? [],
    validUntil: q && !q.isExpired ? toDateInput(q.validUntil) : inDays(7),
    advancePercent: String(q?.advancePercent ?? 30),
    paymentSchedule: q?.paymentSchedule ?? '',
    cancellationTerms: q?.cancellationTerms ?? defaultCancellation ?? '',
    availabilityConfirmed: q?.availabilityConfirmed ?? !unavailable,
    notes: q?.notes ?? '',
  });
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const errors = useFormErrors();
  const total = f.items.reduce((s, i) => s + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0);

  const applyPackage = (id: string) => {
    const p = packages.find((x) => x.id === id);
    if (!p) return setF((x) => ({ ...x, packageId: '' }));
    const qty = ['PER_PLATE', 'PER_GUEST'].includes(p.pricingBasis) ? String(guestCount || 1) : '1';
    setF((x) => ({
      ...x,
      packageId: id,
      items: [{ description: p.name, quantity: qty, unitPrice: String(p.price) }],
      inclusions: x.inclusions.length ? x.inclusions : p.inclusions,
      exclusions: x.exclusions.length ? x.exclusions : p.exclusions,
      guestCapacity: p.maxGuests ? String(Math.min(p.maxGuests, Number(x.guestCapacity) || p.maxGuests)) : x.guestCapacity,
    }));
  };

  const setItem = (idx: number, k: keyof Item, v: string) => setF((x) => ({ ...x, items: x.items.map((i, j) => (j === idx ? { ...i, [k]: v } : i)) }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (f.scope.trim().length < 10) e.scope = 'Describe the scope (at least 10 characters)';
    f.items.forEach((i, idx) => {
      if (!i.description.trim()) e[`items.${idx}.description`] = 'Required';
      if (!(Number(i.quantity) > 0)) e[`items.${idx}.quantity`] = 'Must be > 0';
      if (i.unitPrice === '' || Number(i.unitPrice) < 0) e[`items.${idx}.unitPrice`] = 'Required';
    });
    if (!f.items.length) e.items = 'Add at least one line item';
    if (!f.validUntil || new Date(`${f.validUntil}T23:59:59`).getTime() <= Date.now()) e.validUntil = 'Validity must be in the future';
    const adv = Number(f.advancePercent);
    if (!(adv >= 10 && adv <= 100)) e.advancePercent = 'Between 10% and 100%';
    return e;
  };

  const save = async (submit: boolean) => {
    errors.reset();
    const e = validate();
    if (Object.keys(e).length) {
      errors.setFields(e);
      errors.setGeneral('Please fix the highlighted fields.');
      return;
    }
    setBusy(submit ? 'submit' : 'draft');
    const body = {
      packageId: f.packageId || null,
      scope: f.scope.trim(),
      items: f.items.map((i) => ({ description: i.description.trim(), quantity: Number(i.quantity), unitPrice: Number(i.unitPrice) })),
      guestCapacity: f.guestCapacity ? Number(f.guestCapacity) : null,
      inclusions: f.inclusions,
      exclusions: f.exclusions,
      validUntil: new Date(`${f.validUntil}T23:59:59`).toISOString(),
      advancePercent: Number(f.advancePercent),
      paymentSchedule: f.paymentSchedule.trim() || null,
      cancellationTerms: f.cancellationTerms.trim() || null,
      availabilityConfirmed: f.availabilityConfirmed,
      notes: f.notes.trim() || null,
    };
    try {
      if (mode.kind === 'create') await api.post('/vendor/quotations', { ...body, invitationId: mode.invitationId, submit });
      else if (mode.kind === 'edit') {
        await api.patch(`/vendor/quotations/${mode.quotation.id}`, body);
        if (submit) await api.post(`/vendor/quotations/${mode.quotation.id}/submit`);
      } else await api.post(`/vendor/quotations/${mode.quotation.id}/revise`, body);
      toast(mode.kind === 'revise' ? 'Revised quotation submitted.' : submit ? 'Quotation submitted to the coordinator.' : 'Draft saved.', 'success');
      onDone();
    } catch (err) {
      errors.capture(err);
      setBusy(null);
    }
  };

  const fe = errors.fields;
  return (
    <Card className="p-lg flex flex-col gap-md">
      <h2 className="font-title text-headline-sm text-brown">{mode.kind === 'create' ? 'Prepare quotation' : mode.kind === 'edit' ? 'Edit draft quotation' : `Revise quotation (v${(q?.version ?? 1) + 1})`}</h2>
      <FormAlert message={errors.general} />
      {unavailable && <FormAlert tone="warning" message="You're marked unavailable on this event date. Update your availability, or submit with “availability confirmed” unchecked." />}
      {packages.length > 0 && (
        <Select label="Start from a package" hint="Optional — prefills line items" value={f.packageId} onChange={(e) => applyPackage(e.target.value)}>
          <option value="">Custom quotation</option>
          {packages.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {priceWithBasis(p.price, p.pricingBasis)}
            </option>
          ))}
        </Select>
      )}
      <Textarea label="Scope of service" required rows={4} value={f.scope} onChange={(e) => setF((x) => ({ ...x, scope: e.target.value }))} error={fe.scope} placeholder="What exactly you'll deliver, timings, staffing…" />

      <fieldset className="flex flex-col gap-sm">
        <legend className="font-label text-label-lg text-brown mb-xs">Itemized pricing</legend>
        {fe.items && <p className="font-body text-label-sm text-error">{fe.items}</p>}
        <div className="hidden sm:grid grid-cols-12 gap-sm font-label text-label-sm text-brown-muted">
          <span className="col-span-6">Description</span>
          <span className="col-span-2">Qty</span>
          <span className="col-span-3">Unit price (₹)</span>
        </div>
        {f.items.map((i, idx) => (
          <div key={idx} className="grid grid-cols-12 gap-sm items-start">
            <Input aria-label={`Item ${idx + 1} description`} value={i.description} onChange={(e) => setItem(idx, 'description', e.target.value)} error={fe[`items.${idx}.description`]} wrapperClassName="col-span-12 sm:col-span-6" />
            <Input aria-label={`Item ${idx + 1} quantity`} type="number" min={0} step="any" value={i.quantity} onChange={(e) => setItem(idx, 'quantity', e.target.value)} error={fe[`items.${idx}.quantity`]} wrapperClassName="col-span-4 sm:col-span-2" />
            <Input aria-label={`Item ${idx + 1} unit price`} type="number" min={0} step="any" value={i.unitPrice} onChange={(e) => setItem(idx, 'unitPrice', e.target.value)} error={fe[`items.${idx}.unitPrice`]} wrapperClassName="col-span-6 sm:col-span-3" />
            <button type="button" onClick={() => setF((x) => ({ ...x, items: x.items.filter((_, j) => j !== idx) }))} disabled={f.items.length === 1} aria-label={`Remove item ${idx + 1}`} className="col-span-2 sm:col-span-1 h-10 inline-flex items-center justify-center rounded text-brown-muted hover:text-error hover:bg-cream-muted disabled:opacity-30">
              <Icon name="delete" />
            </button>
          </div>
        ))}
        <div className="flex items-center justify-between">
          <Button size="sm" variant="ghost-light" icon="add" onClick={() => setF((x) => ({ ...x, items: [...x.items, { description: '', quantity: '1', unitPrice: '' }] }))} disabled={f.items.length >= 40}>
            Add line item
          </Button>
          <span className="font-label text-label-lg text-brown">
            Total <span className="font-mono text-[20px] ml-sm tabular-nums">{money(total)}</span>
          </span>
        </div>
      </fieldset>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
        <Input label="Guest capacity" type="number" min={1} value={f.guestCapacity} onChange={(e) => setF((x) => ({ ...x, guestCapacity: e.target.value }))} />
        <Input label="Valid until" type="date" min={inDays(1)} required value={f.validUntil} onChange={(e) => setF((x) => ({ ...x, validUntil: e.target.value }))} error={fe.validUntil} />
        <Input label="Advance (%)" type="number" min={10} max={100} required value={f.advancePercent} onChange={(e) => setF((x) => ({ ...x, advancePercent: e.target.value }))} error={fe.advancePercent} hint="Paid to confirm the booking" />
      </div>
      <ListInput label="Included" values={f.inclusions} onChange={(v) => setF((x) => ({ ...x, inclusions: v }))} />
      <ListInput label="Not included" values={f.exclusions} onChange={(v) => setF((x) => ({ ...x, exclusions: v }))} />
      <Textarea label="Payment schedule" rows={2} value={f.paymentSchedule} onChange={(e) => setF((x) => ({ ...x, paymentSchedule: e.target.value }))} placeholder="e.g. 30% to confirm, balance 7 days before the event" />
      <Textarea label="Cancellation terms" rows={2} value={f.cancellationTerms} onChange={(e) => setF((x) => ({ ...x, cancellationTerms: e.target.value }))} />
      <Textarea label="Notes for the coordinator" rows={2} value={f.notes} onChange={(e) => setF((x) => ({ ...x, notes: e.target.value }))} />
      <Checkbox checked={f.availabilityConfirmed} onChange={(e) => setF((x) => ({ ...x, availabilityConfirmed: e.target.checked }))} label="I confirm I'm available on the event date" />

      <div className="flex flex-col-reverse sm:flex-row justify-end gap-sm pt-md border-t border-cream-border">
        {onCancel && (
          <Button variant="ghost-light" onClick={onCancel} disabled={!!busy}>
            Cancel
          </Button>
        )}
        {mode.kind !== 'revise' && (
          <Button variant="outline-light" onClick={() => save(false)} loading={busy === 'draft'} disabled={!!busy}>
            Save Draft
          </Button>
        )}
        <Button onClick={() => save(true)} loading={busy === 'submit'} disabled={!!busy} icon="send">
          {mode.kind === 'revise' ? 'Submit Revision' : 'Submit Quotation'}
        </Button>
      </div>
    </Card>
  );
}
