'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDateTime, money } from '@/lib/format';
import type { Category } from '@/lib/types';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input, Select, Textarea } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { EVENT_TYPES } from '@/components/domain/EventBits';
import { ServiceFields, emptyService, serviceErrors, servicePayload, type ServiceDraft } from '@/components/domain/ServiceFields';

const STEPS = ['Event basics', 'Date & time', 'Location', 'Guests & budget', 'Services', 'Requirements', 'Review'];
const STORAGE_KEY = 'eh:new-event';

interface Form {
  title: string;
  eventType: string;
  description: string;
  startAt: string;
  endAt: string;
  venueName: string;
  address: string;
  city: string;
  guestCount: string;
  budget: string;
  services: ServiceDraft[];
}

const EMPTY: Form = { title: '', eventType: '', description: '', startAt: '', endAt: '', venueName: '', address: '', city: '', guestCount: '', budget: '', services: [] };

/** One hour from now, formatted for a datetime-local input in the user's timezone. */
function earliestStartLocal() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setSeconds(0, 0);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function stepErrors(step: number, f: Form): Record<string, string> {
  const e: Record<string, string> = {};
  if (step === 0) {
    if (!f.title.trim()) e.title = 'Event title is required';
    if (!f.eventType) e.eventType = 'Choose an event type';
  }
  if (step === 1) {
    if (!f.startAt) e.startAt = 'Choose the event date and start time';
    else if (new Date(f.startAt).getTime() <= Date.now()) e.startAt = 'Event date must be in the future';
    if (f.endAt && f.startAt && new Date(f.endAt) <= new Date(f.startAt)) e.endAt = 'End time must be after the start time';
  }
  if (step === 2) {
    if (f.address.trim().length < 5) e.address = 'Address is required';
    if (f.city.trim().length < 2) e.city = 'City is required';
  }
  if (step === 3) {
    if (!(Number.isInteger(Number(f.guestCount)) && Number(f.guestCount) > 0)) e.guestCount = 'Guest count must be greater than 0';
    if (!(Number(f.budget) > 0)) e.budget = 'Expected budget must be greater than 0';
  }
  if (step === 4 && !f.services.length) e.services = 'Select at least one service';
  if (step === 5) f.services.forEach((s, i) => Object.entries(serviceErrors(s)).forEach(([k, v]) => (e[`services.${i}.${k}`] = v)));
  return e;
}

function NewEventWizard() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const cats = useApi<{ categories: Category[] }>('/categories');
  const vendorSlug = params.get('vendor');
  const preVendor = useApi<{ vendor: { id: string; businessName: string; categories: { id: string }[] } }>(vendorSlug ? `/vendors/${vendorSlug}` : null);

  const [step, setStep] = useState(0);
  const [form, setForm] = useState<Form>(EMPTY);
  const [restored, setRestored] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'submit' | null>(null);
  const errors = useFormErrors();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Restore an unsaved local draft once, then apply any vendor/category prefill.
  useEffect(() => {
    if (restored) return;
    if (vendorSlug && preVendor.loading) return;
    let next = EMPTY;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) next = { ...EMPTY, ...JSON.parse(saved) };
    } catch {
      /* ignore corrupt local draft */
    }
    const categoryId = params.get('category') ?? preVendor.data?.vendor.categories[0]?.id;
    if (categoryId) {
      const existing = next.services.find((s) => s.categoryId === categoryId);
      const svc = existing ?? emptyService(categoryId);
      if (preVendor.data) svc.preferredVendorId = preVendor.data.vendor.id;
      next = { ...next, services: existing ? next.services.map((s) => (s.categoryId === categoryId ? svc : s)) : [...next.services, svc] };
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm(next);
    setRestored(true);
  }, [restored, vendorSlug, preVendor.loading, preVendor.data, params]);

  useEffect(() => {
    if (restored) localStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  }, [form, restored]);

  useEffect(() => {
    const dirty = JSON.stringify(form) !== JSON.stringify(EMPTY);
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty && !busy) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [form, busy]);

  const catById = useMemo(() => new Map((cats.data?.categories ?? []).map((c) => [c.id, c])), [cats.data]);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const [minStart] = useState(earliestStartLocal);

  const go = (target: number) => {
    errors.reset();
    if (target > step) {
      for (let s = step; s < target; s++) {
        const e = stepErrors(s, form);
        if (Object.keys(e).length) {
          setStep(s);
          errors.setFields(e);
          return;
        }
      }
    }
    setStep(target);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const toggleService = (id: string) => {
    set('services', form.services.some((s) => s.categoryId === id) ? form.services.filter((s) => s.categoryId !== id) : [...form.services, emptyService(id)]);
  };

  const save = async (submit: boolean) => {
    errors.reset();
    const upTo = submit ? 6 : 4;
    for (let s = 0; s < upTo; s++) {
      if (!submit && s === 4) break;
      const e = stepErrors(s, form);
      if (Object.keys(e).length) {
        setStep(s);
        errors.setFields(e);
        errors.setGeneral(submit ? 'Please complete the highlighted fields before submitting.' : 'Complete the event basics, date, location, guests and budget to save a draft.');
        return;
      }
    }
    const servicesForDraft = submit ? form.services : form.services.filter((s) => !Object.keys(serviceErrors(s)).length);
    setBusy(submit ? 'submit' : 'draft');
    try {
      const { event } = await api.post<{ event: { id: string } }>('/events', {
        title: form.title.trim(),
        eventType: form.eventType,
        description: form.description.trim() || null,
        startAt: new Date(form.startAt).toISOString(),
        endAt: form.endAt ? new Date(form.endAt).toISOString() : null,
        venueName: form.venueName.trim() || null,
        address: form.address.trim(),
        city: form.city.trim(),
        guestCount: Number(form.guestCount),
        budget: Number(form.budget),
        services: servicesForDraft.map(servicePayload),
        submit,
      });
      localStorage.removeItem(STORAGE_KEY);
      toast(submit ? 'Requirements submitted. A coordinator will be assigned shortly.' : 'Draft saved.', 'success');
      router.replace(`/customer/events/${event.id}`);
    } catch (err) {
      errors.capture(err);
      setBusy(null);
    }
  };

  if (cats.loading || !restored) return <PageLoader />;
  if (cats.error) return <ErrorState error={cats.error} onRetry={cats.reload} />;

  const f = errors.fields;
  const totalAllocated = form.services.reduce((s, x) => s + (Number(x.budgetAllocation) || 0), 0);

  return (
    <>
      <PageHeader title="Create event" breadcrumbs={[{ label: 'My Events', href: '/customer/events' }, { label: 'New event' }]} description="Tell us about your event and the services you need. Your progress is saved on this device." />

      <ol className="flex gap-xs overflow-x-auto pb-sm mb-lg" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label} className="shrink-0">
            <button
              type="button"
              onClick={() => go(i)}
              aria-current={i === step ? 'step' : undefined}
              className={cn(
                'flex items-center gap-xs px-md py-xs rounded-full border font-label text-label-sm transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange',
                i === step ? 'bg-orange text-on-orange border-orange' : i < step ? 'border-success text-cream bg-success/20' : 'border-brown-muted text-cream-muted hover:text-cream',
              )}
            >
              <span className="font-mono">{i < step ? '✓' : i + 1}</span> {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-xl items-start">
        <section className="lg:col-span-2 bg-cream text-brown rounded-xl border border-cream-border p-lg md:p-xl shadow-sm">
          <h2 ref={headingRef} tabIndex={-1} className="font-title text-headline-sm text-brown mb-xs focus:outline-none">
            {STEPS[step]}
          </h2>
          <p className="font-body text-body-md text-brown-muted mb-lg">
            Step {step + 1} of {STEPS.length}
          </p>
          <div className="mb-md">
            <FormAlert message={errors.general} />
          </div>

          {step === 0 && (
            <div className="flex flex-col gap-md">
              <Input label="Event title" required placeholder="e.g. Aisha & Kabir Wedding Reception" value={form.title} onChange={(e) => set('title', e.target.value)} error={f.title} maxLength={140} />
              <Select label="Event type" required value={form.eventType} onChange={(e) => set('eventType', e.target.value)} error={f.eventType}>
                <option value="">Select event type</option>
                {EVENT_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </Select>
              <Textarea label="Description" hint="Optional — theme, schedule, anything vendors should know" value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} />
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <Input label="Starts" type="datetime-local" required min={minStart} value={form.startAt} onChange={(e) => set('startAt', e.target.value)} error={f.startAt} />
              <Input label="Ends" type="datetime-local" hint="Optional" min={form.startAt || minStart} value={form.endAt} onChange={(e) => set('endAt', e.target.value)} error={f.endAt} />
              <p className="sm:col-span-2 font-body text-label-sm text-brown-muted">Times are in India Standard Time (Asia/Kolkata).</p>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-md">
              <Input label="Venue name" hint="Optional — leave blank if you need a venue" value={form.venueName} onChange={(e) => set('venueName', e.target.value)} maxLength={160} />
              <Textarea label="Address" required rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} error={f.address} maxLength={300} />
              <Input label="City" required value={form.city} onChange={(e) => set('city', e.target.value)} error={f.city} maxLength={80} />
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
              <Input label="Expected guests" type="number" min={1} inputMode="numeric" required value={form.guestCount} onChange={(e) => set('guestCount', e.target.value)} error={f.guestCount} />
              <Input label="Expected total budget (₹)" type="number" min={1} inputMode="decimal" required value={form.budget} onChange={(e) => set('budget', e.target.value)} error={f.budget} />
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-md">
              <p className="font-body text-body-md text-brown-muted">Select every service your event needs. Each service is quoted, accepted and booked independently.</p>
              {f.services && (
                <p role="alert" className="font-body text-label-sm text-error">
                  {f.services}
                </p>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm" role="group" aria-label="Services">
                {cats.data?.categories.map((c) => {
                  const on = form.services.some((s) => s.categoryId === c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleService(c.id)}
                      className={cn(
                        'flex items-start gap-md p-md rounded-lg border text-left transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy',
                        on ? 'border-burgundy bg-burgundy-tint' : 'border-cream-border hover:border-brown-muted',
                      )}
                    >
                      <Icon name={c.icon} className={on ? 'text-burgundy' : 'text-brown-muted'} />
                      <span className="flex-1">
                        <span className="block font-label text-label-lg text-brown">{c.name}</span>
                        <span className="block font-body text-label-sm text-brown-muted mt-xs">{c.description}</span>
                      </span>
                      <Icon name={on ? 'check_box' : 'check_box_outline_blank'} className={on ? 'text-burgundy' : 'text-brown-muted'} />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="flex flex-col gap-xl">
              {!form.services.length && <p className="font-body text-body-md text-brown-muted">Go back and select at least one service.</p>}
              {form.services.map((s, i) => {
                const c = catById.get(s.categoryId);
                return (
                  <fieldset key={s.categoryId} className="flex flex-col gap-md pb-xl border-b border-cream-border last:border-0 last:pb-0">
                    <legend className="flex items-center gap-sm font-title text-title-md text-brown mb-md">
                      <Icon name={c?.icon ?? 'category'} className="text-burgundy" /> {c?.name ?? 'Service'}
                    </legend>
                    <ServiceFields
                      value={s}
                      categorySlug={c?.slug}
                      prefix={`services.${i}.`}
                      errors={f}
                      onChange={(v) => set('services', form.services.map((x, j) => (j === i ? v : x)))}
                    />
                  </fieldset>
                );
              })}
            </div>
          )}

          {step === 6 && (
            <div className="flex flex-col gap-lg">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-md font-body text-body-md">
                {(
                  [
                    ['Event', `${form.title} (${form.eventType})`, 0],
                    ['Date & time', `${fmtDateTime(form.startAt)}${form.endAt ? ` – ${fmtDateTime(form.endAt)}` : ''}`, 1],
                    ['Location', [form.venueName, form.address, form.city].filter(Boolean).join(', '), 2],
                    ['Guests & budget', `${form.guestCount} guests · ${money(Number(form.budget))}`, 3],
                  ] as const
                ).map(([label, value, s]) => (
                  <div key={label} className="rounded-lg bg-cream-surface border border-cream-border p-md">
                    <dt className="flex items-center justify-between font-label text-label-sm text-brown-muted">
                      {label}
                      <button type="button" onClick={() => go(s)} className="text-burgundy hover:underline">
                        Edit
                      </button>
                    </dt>
                    <dd className="mt-xs text-brown">{value}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <h3 className="flex items-center justify-between font-title text-title-md text-brown mb-sm">
                  Services ({form.services.length})
                  <button type="button" onClick={() => go(5)} className="font-label text-label-sm text-burgundy hover:underline">
                    Edit
                  </button>
                </h3>
                <ul className="flex flex-col gap-sm">
                  {form.services.map((s) => (
                    <li key={s.categoryId} className="rounded-lg border border-cream-border p-md">
                      <p className="font-label text-label-lg text-brown flex items-center gap-xs">
                        <Icon name={catById.get(s.categoryId)?.icon ?? 'category'} className="text-burgundy text-[18px]" />
                        {catById.get(s.categoryId)?.name}
                        {s.budgetAllocation && <span className="ml-auto font-mono text-mono-md">{money(Number(s.budgetAllocation))}</span>}
                      </p>
                      <p className="font-body text-body-md text-brown-muted mt-xs line-clamp-3">{s.requirements}</p>
                    </li>
                  ))}
                </ul>
                {totalAllocated > Number(form.budget) && <FormAlert tone="warning" message={`Service budgets (${money(totalAllocated)}) exceed your total budget of ${money(Number(form.budget))}.`} />}
              </div>
              <FormAlert tone="info" message="After you submit, a Platform Coordinator is assigned to invite matching vendors and share their quotations with you." />
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row justify-between gap-sm mt-xl pt-lg border-t border-cream-border">
            <Button variant="ghost-light" onClick={() => go(step - 1)} disabled={step === 0 || !!busy} icon="arrow_back">
              Back
            </Button>
            <div className="flex flex-col-reverse sm:flex-row gap-sm">
              <Button variant="outline-light" onClick={() => save(false)} loading={busy === 'draft'} disabled={!!busy}>
                Save Draft
              </Button>
              {step < STEPS.length - 1 ? (
                <Button onClick={() => go(step + 1)} disabled={!!busy}>
                  Continue
                </Button>
              ) : (
                <Button onClick={() => save(true)} loading={busy === 'submit'} disabled={!!busy}>
                  Submit Requirements
                </Button>
              )}
            </div>
          </div>
        </section>

        <aside className="bg-brown-elevated text-cream rounded-xl border border-brown-muted p-lg flex flex-col gap-md lg:sticky lg:top-24">
          <h2 className="font-title text-title-md">Summary</h2>
          {preVendor.data && (
            <p className="font-body text-body-md text-cream-muted">
              Preferred vendor: <span className="text-cream">{preVendor.data.vendor.businessName}</span>
            </p>
          )}
          <dl className="flex flex-col gap-sm font-body text-body-md">
            <div className="flex justify-between gap-md">
              <dt className="text-cream-muted">Event</dt>
              <dd className="text-right truncate">{form.title || '—'}</dd>
            </div>
            <div className="flex justify-between gap-md">
              <dt className="text-cream-muted">Date</dt>
              <dd className="text-right">{form.startAt ? fmtDateTime(form.startAt) : '—'}</dd>
            </div>
            <div className="flex justify-between gap-md">
              <dt className="text-cream-muted">City</dt>
              <dd className="text-right">{form.city || '—'}</dd>
            </div>
            <div className="flex justify-between gap-md">
              <dt className="text-cream-muted">Guests</dt>
              <dd className="text-right font-mono">{form.guestCount || '—'}</dd>
            </div>
            <div className="flex justify-between gap-md">
              <dt className="text-cream-muted">Budget</dt>
              <dd className="text-right font-mono">{form.budget ? money(Number(form.budget)) : '—'}</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-xs">
            {form.services.map((s) => (
              <span key={s.categoryId} className="inline-flex items-center gap-xs px-sm py-xs rounded-full bg-brown text-cream font-label text-label-sm">
                <Icon name={catById.get(s.categoryId)?.icon ?? 'category'} className="text-[14px]" />
                {catById.get(s.categoryId)?.name}
              </span>
            ))}
          </div>
          <button
            type="button"
            className="self-start font-label text-label-sm text-cream-muted hover:text-cream underline"
            onClick={() => {
              if (confirm('Clear this form and start over?')) {
                localStorage.removeItem(STORAGE_KEY);
                setForm(EMPTY);
                setStep(0);
                errors.reset();
              }
            }}
          >
            Start over
          </button>
        </aside>
      </div>
    </>
  );
}

export default function NewEventPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <NewEventWizard />
    </Suspense>
  );
}
