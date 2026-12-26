'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { BASIS_LABEL } from '@/lib/format';
import type { PricingBasis, ServicePackage } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Checkbox, FormAlert, Input, Select, Textarea } from '@/components/ui/Field';
import { ImageUpload, ListInput } from '@/components/ui/Inputs';
import { PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

export function PackageForm({ initial }: { initial?: ServicePackage }) {
  const router = useRouter();
  const toast = useToast();
  const profile = useApi<{ vendor: { categories: { id: string; name: string }[] } }>('/vendor/profile');
  const [f, setF] = useState({
    categoryId: initial?.category.id ?? '',
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    price: initial ? String(initial.price) : '',
    pricingBasis: (initial?.pricingBasis ?? 'PER_EVENT') as PricingBasis,
    minGuests: initial?.minGuests?.toString() ?? '',
    maxGuests: initial?.maxGuests?.toString() ?? '',
    inclusions: initial?.inclusions ?? [],
    exclusions: initial?.exclusions ?? [],
    highlights: initial?.highlights ?? [],
    imageUrl: initial?.imageUrl ?? null,
    isActive: initial?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  if (profile.loading) return <PageLoader />;
  const categories = profile.data?.vendor.categories ?? [];

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const v: Record<string, string> = {};
    if (!f.categoryId) v.categoryId = 'Category is required';
    if (f.name.trim().length < 3) v.name = 'Package name is required';
    if (!(Number(f.price) > 0)) v.price = 'Price must be greater than 0';
    if (f.minGuests && f.maxGuests && Number(f.minGuests) > Number(f.maxGuests)) v.maxGuests = 'Maximum guests must be at least the minimum';
    if (Object.keys(v).length) return errors.setFields(v);
    setBusy(true);
    const body = {
      categoryId: f.categoryId,
      name: f.name.trim(),
      description: f.description.trim() || null,
      price: Number(f.price),
      pricingBasis: f.pricingBasis,
      minGuests: f.minGuests ? Number(f.minGuests) : null,
      maxGuests: f.maxGuests ? Number(f.maxGuests) : null,
      inclusions: f.inclusions,
      exclusions: f.exclusions,
      highlights: f.highlights,
      imageUrl: f.imageUrl,
      isActive: f.isActive,
    };
    try {
      if (initial) await api.patch(`/vendor/packages/${initial.id}`, body);
      else await api.post('/vendor/packages', body);
      toast(initial ? 'Package updated.' : 'Package created.', 'success');
      router.push('/vendor/services');
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
      <Card className="xl:col-span-2 p-lg flex flex-col gap-md">
        <FormAlert message={errors.general} />
        {!categories.length && (
          <FormAlert tone="warning" message="Add at least one service category to your profile before creating packages." />
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          <Select label="Category" required value={f.categoryId} onChange={set('categoryId')} error={errors.fields.categoryId}>
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Input label="Package name" required value={f.name} onChange={set('name')} error={errors.fields.name} maxLength={120} />
        </div>
        <Textarea label="Description" value={f.description} onChange={set('description')} maxLength={3000} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
          <Input label="Starting price (₹)" type="number" min={1} required value={f.price} onChange={set('price')} error={errors.fields.price} />
          <Select label="Pricing basis" value={f.pricingBasis} onChange={set('pricingBasis')}>
            {(Object.keys(BASIS_LABEL) as PricingBasis[]).map((b) => (
              <option key={b} value={b}>
                Per {BASIS_LABEL[b]}
              </option>
            ))}
          </Select>
          <Input label="Minimum guests" type="number" min={1} value={f.minGuests} onChange={set('minGuests')} />
          <Input label="Maximum guests" type="number" min={1} value={f.maxGuests} onChange={set('maxGuests')} error={errors.fields.maxGuests} />
        </div>
        <ListInput label="Included" values={f.inclusions} onChange={(v) => setF({ ...f, inclusions: v })} placeholder="e.g. 2 live counters" />
        <ListInput label="Not included" values={f.exclusions} onChange={(v) => setF({ ...f, exclusions: v })} placeholder="e.g. Crockery rental" />
        <ListInput label="Highlights" values={f.highlights} onChange={(v) => setF({ ...f, highlights: v })} placeholder="e.g. Jain menu available" />
      </Card>
      <div className="flex flex-col gap-lg">
        <Card className="p-lg flex flex-col gap-md">
          <ImageUpload label="Package image" value={f.imageUrl} onChange={(url) => setF({ ...f, imageUrl: url })} />
          <Checkbox checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} label="Active — visible on your public profile" />
        </Card>
        <div className="flex flex-col gap-sm">
          <Button type="submit" loading={busy}>
            {initial ? 'Save Changes' : 'Create Package'}
          </Button>
          <ButtonLink href="/vendor/services" variant="outline">
            Cancel
          </ButtonLink>
        </div>
      </div>
    </form>
  );
}
