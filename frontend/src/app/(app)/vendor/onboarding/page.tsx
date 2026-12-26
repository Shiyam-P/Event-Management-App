'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDateTime } from '@/lib/format';
import type { Category } from '@/lib/types';
import { cn } from '@/lib/cn';
import { PageHeader } from '@/components/ui/Page';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input, Textarea } from '@/components/ui/Field';
import { ImageUpload, ListInput } from '@/components/ui/Inputs';
import { StatusBadge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { VerificationBanner } from '@/components/domain/VerificationBanner';

interface Profile {
  id: string;
  businessName: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  city: string | null;
  serviceAreas: string[];
  coverImageUrl: string | null;
  portfolioUrls: string[];
  businessPhone: string | null;
  website: string | null;
  yearsInBusiness: number | null;
  maxGuestCapacity: number | null;
  dailyCapacity: number;
  registrationNumber: string | null;
  taxId: string | null;
  serviceTerms: string | null;
  cancellationPolicy: string | null;
  setupRequirements: string | null;
  verificationStatus: string;
  verificationNote: string | null;
  submittedAt: string | null;
  categories: { id: string; name: string }[];
}

type Form = Record<'businessName' | 'tagline' | 'description' | 'city' | 'businessPhone' | 'website' | 'yearsInBusiness' | 'maxGuestCapacity' | 'dailyCapacity' | 'registrationNumber' | 'taxId' | 'serviceTerms' | 'cancellationPolicy' | 'setupRequirements', string> & {
  serviceAreas: string[];
  coverImageUrl: string | null;
  portfolioUrls: string[];
  categoryIds: string[];
};

const toForm = (p: Profile): Form => ({
  businessName: p.businessName,
  tagline: p.tagline ?? '',
  description: p.description ?? '',
  city: p.city ?? '',
  businessPhone: p.businessPhone ?? '',
  website: p.website ?? '',
  yearsInBusiness: p.yearsInBusiness?.toString() ?? '',
  maxGuestCapacity: p.maxGuestCapacity?.toString() ?? '',
  dailyCapacity: String(p.dailyCapacity),
  registrationNumber: p.registrationNumber ?? '',
  taxId: p.taxId ?? '',
  serviceTerms: p.serviceTerms ?? '',
  cancellationPolicy: p.cancellationPolicy ?? '',
  setupRequirements: p.setupRequirements ?? '',
  serviceAreas: p.serviceAreas,
  coverImageUrl: p.coverImageUrl,
  portfolioUrls: p.portfolioUrls,
  categoryIds: p.categories.map((c) => c.id),
});

const nullable = (s: string) => (s.trim() ? s.trim() : null);
const num = (s: string) => (s.trim() ? Number(s) : null);

export default function VendorOnboardingPage() {
  const toast = useToast();
  const { refresh } = useAuth();
  const { data, error, loading, reload, setData } = useApi<{ vendor: Profile }>('/vendor/profile');
  const cats = useApi<{ categories: Category[] }>('/categories');
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const errors = useFormErrors();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data) setForm(toForm(data.vendor));
  }, [data]);

  if (loading || cats.loading || (data && !form)) return <PageLoader />;
  if (error || !data || !form) return <ErrorState error={error} onRetry={reload} />;
  const p = data.vendor;
  const locked = p.verificationStatus === 'PENDING' || p.verificationStatus === 'SUSPENDED';
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => (f ? { ...f, [k]: e.target.value } : f));
  const dirty = JSON.stringify(form) !== JSON.stringify(toForm(p));

  const checklist = [
    { label: 'Business description (30+ characters)', done: form.description.trim().length >= 30 },
    { label: 'City', done: !!form.city.trim() },
    { label: 'At least one service category', done: form.categoryIds.length > 0 },
    { label: 'Business registration number', done: !!form.registrationNumber.trim() },
    { label: 'Cover image', done: !!form.coverImageUrl },
  ];
  const ready = checklist.every((c) => c.done);

  const save = async (): Promise<boolean> => {
    errors.reset();
    const f: Record<string, string> = {};
    if (form.businessName.trim().length < 2) f.businessName = 'Business name is required';
    if (form.businessPhone && !/^\+?[0-9 ()-]{7,20}$/.test(form.businessPhone.trim())) f.businessPhone = 'Enter a valid phone number';
    if (form.website && !/^https?:\/\/\S+\.\S+/.test(form.website.trim())) f.website = 'Enter a valid URL starting with http:// or https://';
    if (form.dailyCapacity && !(Number(form.dailyCapacity) >= 1 && Number(form.dailyCapacity) <= 50)) f.dailyCapacity = 'Between 1 and 50';
    if (Object.keys(f).length) {
      errors.setFields(f);
      return false;
    }
    setBusy(true);
    try {
      const { vendor } = await api.patch<{ vendor: Profile }>('/vendor/profile', {
        businessName: form.businessName.trim(),
        tagline: nullable(form.tagline),
        description: nullable(form.description),
        city: nullable(form.city),
        serviceAreas: form.serviceAreas,
        coverImageUrl: form.coverImageUrl,
        portfolioUrls: form.portfolioUrls,
        businessPhone: nullable(form.businessPhone),
        website: form.website.trim(),
        yearsInBusiness: num(form.yearsInBusiness),
        maxGuestCapacity: num(form.maxGuestCapacity),
        dailyCapacity: Number(form.dailyCapacity) || 1,
        registrationNumber: nullable(form.registrationNumber),
        taxId: nullable(form.taxId),
        serviceTerms: nullable(form.serviceTerms),
        cancellationPolicy: nullable(form.cancellationPolicy),
        setupRequirements: nullable(form.setupRequirements),
        categoryIds: form.categoryIds,
      });
      setData({ vendor });
      refresh();
      toast('Profile saved.', 'success');
      return true;
    } catch (err) {
      errors.capture(err);
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Profile & Verification"
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <StatusBadge status={p.verificationStatus} />
            {p.submittedAt && <span>Submitted {fmtDateTime(p.submittedAt)}</span>}
          </span>
        }
        actions={
          <>
            <Button variant="outline" onClick={save} loading={busy} disabled={!dirty || locked}>
              Save Profile
            </Button>
            {['NOT_STARTED', 'NEEDS_CHANGES', 'REJECTED'].includes(p.verificationStatus) && (
              <Button icon="verified_user" onClick={() => setSubmitOpen(true)} disabled={!ready || busy}>
                Submit for Verification
              </Button>
            )}
          </>
        }
      />
      <VerificationBanner status={p.verificationStatus} note={p.verificationNote} hideCta />
      {locked && p.verificationStatus === 'PENDING' && <p className="font-body text-body-md text-cream-muted -mt-sm mb-lg">Editing is paused while your profile is under review.</p>}
      <div className="mb-lg">
        <FormAlert message={errors.general} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <fieldset disabled={locked} className="xl:col-span-2 flex flex-col gap-lg min-w-0">
          <Card className="p-lg flex flex-col gap-md">
            <CardHeader title="Business details" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
              <Input label="Business name" required value={form.businessName} onChange={set('businessName')} error={errors.fields.businessName} />
              <Input label="Tagline" value={form.tagline} onChange={set('tagline')} maxLength={160} placeholder="e.g. Royal Indian banquets for up to 800 guests" />
            </div>
            <Textarea label="Description" required rows={5} value={form.description} onChange={set('description')} error={errors.fields.description} hint={`${form.description.trim().length}/30 characters minimum`} maxLength={4000} />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-md">
              <Input label="City" required value={form.city} onChange={set('city')} error={errors.fields.city} />
              <Input label="Years in business" type="number" min={0} value={form.yearsInBusiness} onChange={set('yearsInBusiness')} />
              <Input label="Max guest capacity" type="number" min={1} value={form.maxGuestCapacity} onChange={set('maxGuestCapacity')} />
            </div>
            <ListInput label="Service areas" values={form.serviceAreas} onChange={(v) => setForm({ ...form, serviceAreas: v })} placeholder="Add a city or area and press Enter" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-md">
              <Input label="Business phone" type="tel" value={form.businessPhone} onChange={set('businessPhone')} error={errors.fields.businessPhone} hint="Shared with customers after booking confirmation" />
              <Input label="Website" type="url" value={form.website} onChange={set('website')} error={errors.fields.website} />
              <Input label="Bookings per day" type="number" min={1} max={50} value={form.dailyCapacity} onChange={set('dailyCapacity')} error={errors.fields.dailyCapacity} hint="How many events you can serve on one date" />
            </div>
          </Card>

          <Card className="p-lg flex flex-col gap-md">
            <CardHeader title="Service categories" description="You'll receive invitations for these categories and can create packages under them." />
            {errors.fields.categoryIds && <p className="font-body text-label-sm text-error">{errors.fields.categoryIds}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
              {cats.data?.categories.map((c) => {
                const on = form.categoryIds.includes(c.id);
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setForm({ ...form, categoryIds: on ? form.categoryIds.filter((x) => x !== c.id) : [...form.categoryIds, c.id] })}
                    className={cn('flex items-center gap-sm p-md rounded-lg border text-left font-label text-label-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-60', on ? 'border-burgundy bg-burgundy-tint text-burgundy' : 'border-cream-border text-brown hover:border-brown-muted')}
                  >
                    <Icon name={c.icon} />
                    <span className="flex-1">{c.name}</span>
                    <Icon name={on ? 'check_box' : 'check_box_outline_blank'} />
                  </button>
                );
              })}
            </div>
          </Card>

          <Card className="p-lg flex flex-col gap-md">
            <CardHeader title="Images" description="A strong cover image and portfolio help customers choose you." />
            {errors.fields.coverImageUrl && <p className="font-body text-label-sm text-error">{errors.fields.coverImageUrl}</p>}
            <ImageUpload label="Cover image" value={form.coverImageUrl} onChange={(url) => setForm({ ...form, coverImageUrl: url })} />
            <div>
              <span className="font-label text-label-lg text-brown">Portfolio ({form.portfolioUrls.length}/12)</span>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-sm mt-xs">
                {form.portfolioUrls.map((u) => (
                  <li key={u} className="relative aspect-video rounded overflow-hidden border border-cream-border">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="Portfolio item" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => setForm({ ...form, portfolioUrls: form.portfolioUrls.filter((x) => x !== u) })} aria-label="Remove portfolio image" className="absolute top-xs right-xs w-7 h-7 rounded-full bg-cream/90 text-error flex items-center justify-center">
                      <Icon name="close" className="text-[16px]" />
                    </button>
                  </li>
                ))}
              </ul>
              {form.portfolioUrls.length < 12 && (
                <div className="max-w-xs mt-sm">
                  <ImageUpload label="Add portfolio image" value={null} aspect="aspect-[3/1]" onChange={(url) => url && setForm({ ...form, portfolioUrls: [...form.portfolioUrls, url] })} />
                </div>
              )}
            </div>
          </Card>

          <Card className="p-lg flex flex-col gap-md">
            <CardHeader title="Verification details" description="Private — visible only to EventHub administrators." />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
              <Input label="Business registration number" required value={form.registrationNumber} onChange={set('registrationNumber')} error={errors.fields.registrationNumber} />
              <Input label="GST / Tax ID" value={form.taxId} onChange={set('taxId')} />
            </div>
          </Card>

          <Card className="p-lg flex flex-col gap-md">
            <CardHeader title="Policies" description="Shown on your public profile and used as defaults for quotations." />
            <Textarea label="Service terms" value={form.serviceTerms} onChange={set('serviceTerms')} />
            <Textarea label="Cancellation policy" value={form.cancellationPolicy} onChange={set('cancellationPolicy')} />
            <Textarea label="Setup requirements" value={form.setupRequirements} onChange={set('setupRequirements')} placeholder="Power, space, access times…" />
          </Card>
        </fieldset>

        <aside className="flex flex-col gap-lg xl:sticky xl:top-24">
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Verification checklist</h2>
            <ul className="flex flex-col gap-sm">
              {checklist.map((c) => (
                <li key={c.label} className={cn('flex items-center gap-sm font-body text-body-md', c.done ? 'text-success' : 'text-brown-muted')}>
                  <Icon name={c.done ? 'check_circle' : 'radio_button_unchecked'} filled={c.done} className="text-[20px]" />
                  {c.label}
                </li>
              ))}
            </ul>
            {!ready && <p className="font-body text-label-sm text-brown-muted mt-md">Complete every item to submit your profile for verification.</p>}
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={submitOpen}
        onClose={() => setSubmitOpen(false)}
        title="Submit for verification?"
        description="Your profile will be saved and sent to EventHub administrators. Editing is paused while it's under review."
        confirmLabel="Submit"
        onConfirm={async () => {
          if (dirty && !(await save())) throw new Error('Please fix the highlighted fields first.');
          const { vendor } = await api.post<{ vendor: Profile }>('/vendor/profile/submit-verification');
          setData({ vendor });
          refresh();
          toast('Submitted for verification.', 'success');
        }}
      />
    </>
  );
}
