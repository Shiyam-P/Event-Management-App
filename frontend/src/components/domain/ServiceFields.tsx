'use client';

import { useApi } from '@/lib/hooks';
import type { VendorCard } from '@/lib/types';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { ImageUpload } from '@/components/ui/Inputs';
import { Icon } from '@/components/ui/Icon';

export interface ServiceDraft {
  categoryId: string;
  requirements: string;
  budgetAllocation: string;
  guestCount: string;
  preferredVendorId: string;
  attachments: string[];
}

export const emptyService = (categoryId: string): ServiceDraft => ({
  categoryId,
  requirements: '',
  budgetAllocation: '',
  guestCount: '',
  preferredVendorId: '',
  attachments: [],
});

export function serviceErrors(s: ServiceDraft) {
  const e: Record<string, string> = {};
  if (s.requirements.trim().length < 10) e.requirements = 'Describe your requirements (at least 10 characters)';
  if (s.budgetAllocation && !(Number(s.budgetAllocation) > 0)) e.budgetAllocation = 'Budget must be greater than 0';
  if (s.guestCount && !(Number.isInteger(Number(s.guestCount)) && Number(s.guestCount) > 0)) e.guestCount = 'Guest count must be a whole number greater than 0';
  return e;
}

export function servicePayload(s: ServiceDraft) {
  return {
    categoryId: s.categoryId,
    requirements: s.requirements.trim(),
    budgetAllocation: s.budgetAllocation ? Number(s.budgetAllocation) : null,
    guestCount: s.guestCount ? Number(s.guestCount) : null,
    preferredVendorId: s.preferredVendorId || null,
    attachments: s.attachments,
  };
}

export function ServiceFields({
  value,
  onChange,
  categorySlug,
  errors = {},
  prefix = '',
}: {
  value: ServiceDraft;
  onChange: (v: ServiceDraft) => void;
  categorySlug?: string;
  errors?: Record<string, string>;
  prefix?: string;
}) {
  const vendors = useApi<{ vendors: VendorCard[] }>(categorySlug ? `/vendors?category=${categorySlug}&limit=50&sort=rating` : null);
  const set = (k: keyof ServiceDraft, v: string | string[]) => onChange({ ...value, [k]: v });
  const err = (k: string) => errors[`${prefix}${k}`];

  return (
    <div className="flex flex-col gap-md">
      <Textarea
        label="Requirements"
        required
        rows={4}
        placeholder="Describe what you need: style, quantities, timings, dietary needs, special requests…"
        value={value.requirements}
        onChange={(e) => set('requirements', e.target.value)}
        error={err('requirements')}
        maxLength={4000}
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <Input label="Budget for this service (₹)" type="number" min={1} inputMode="decimal" hint="Optional" value={value.budgetAllocation} onChange={(e) => set('budgetAllocation', e.target.value)} error={err('budgetAllocation')} />
        <Input label="Guests for this service" type="number" min={1} inputMode="numeric" hint="Leave blank to use the event guest count" value={value.guestCount} onChange={(e) => set('guestCount', e.target.value)} error={err('guestCount')} />
      </div>
      <Select label="Preferred vendor" hint="Optional — your coordinator will still compare alternatives" value={value.preferredVendorId} onChange={(e) => set('preferredVendorId', e.target.value)}>
        <option value="">No preference</option>
        {vendors.data?.vendors.map((v) => (
          <option key={v.id} value={v.id}>
            {v.businessName}
            {v.city ? ` — ${v.city}` : ''}
          </option>
        ))}
      </Select>
      <div className="flex flex-col gap-sm">
        <span className="font-label text-label-lg text-brown">Reference images</span>
        <span className="font-body text-label-sm text-brown-muted -mt-xs">Optional · up to 5 images (mood boards, menus, layouts)</span>
        {value.attachments.length > 0 && (
          <ul className="grid grid-cols-3 sm:grid-cols-5 gap-sm">
            {value.attachments.map((url) => (
              <li key={url} className="relative aspect-square rounded overflow-hidden border border-cream-border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="Attachment preview" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => set('attachments', value.attachments.filter((a) => a !== url))}
                  aria-label="Remove attachment"
                  className="absolute top-xs right-xs w-7 h-7 rounded-full bg-cream/90 text-error flex items-center justify-center hover:bg-cream"
                >
                  <Icon name="close" className="text-[16px]" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {value.attachments.length < 5 && (
          <div className="max-w-xs">
            <ImageUpload label="Add image" value={null} aspect="aspect-[3/1]" onChange={(url) => url && set('attachments', [...value.attachments, url])} />
          </div>
        )}
      </div>
    </div>
  );
}
