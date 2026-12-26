'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDateTime, money } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input } from '@/components/ui/Field';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { PriceBreakdown, computeBreakdown } from '@/components/domain/PriceBreakdown';

interface Settings {
  platformFeePercent: number;
  taxPercent: number;
  supportEmail: string;
  quotationValidDays: number;
  updatedAt: string;
}

const toForm = (s: Settings) => ({
  platformFeePercent: String(s.platformFeePercent),
  taxPercent: String(s.taxPercent),
  supportEmail: s.supportEmail,
  quotationValidDays: String(s.quotationValidDays),
});

export default function AdminSettingsPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ settings: Settings }>('/admin/settings');
  const [f, setF] = useState<ReturnType<typeof toForm> | null>(null);
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (data) setF(toForm(data.settings));
  }, [data]);

  if (loading || (data && !f)) return <PageLoader />;
  if (error || !data || !f) return <ErrorState error={error} onRetry={reload} />;

  const dirty = JSON.stringify(f) !== JSON.stringify(toForm(data.settings));
  const preview = computeBreakdown(100000, 30, { platformFeePercent: Number(f.platformFeePercent) || 0, taxPercent: Number(f.taxPercent) || 0 });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    setBusy(true);
    try {
      await api.patch('/admin/settings', {
        platformFeePercent: Number(f.platformFeePercent),
        taxPercent: Number(f.taxPercent),
        supportEmail: f.supportEmail.trim(),
        quotationValidDays: Number(f.quotationValidDays),
      });
      toast('Settings saved. New bookings use the updated rates.', 'success');
      reload();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Platform Settings" description={`Last updated ${fmtDateTime(data.settings.updatedAt)}`} />
      <form onSubmit={save} noValidate className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <Card className="xl:col-span-2 p-lg flex flex-col gap-md">
          <FormAlert message={errors.general} />
          <h2 className="font-title text-headline-sm text-brown">Fees & taxes</h2>
          <p className="font-body text-body-md text-brown-muted">Applied when a customer accepts a quotation. Existing bookings keep the amounts agreed at acceptance.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <Input label="Platform fee (%)" type="number" min={0} max={50} step="0.01" value={f.platformFeePercent} onChange={set('platformFeePercent')} error={errors.fields.platformFeePercent} />
            <Input label="Tax (%)" type="number" min={0} max={50} step="0.01" value={f.taxPercent} onChange={set('taxPercent')} error={errors.fields.taxPercent} hint="Applied to service price + platform fee" />
          </div>
          <h2 className="font-title text-headline-sm text-brown mt-md">Operations</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <Input label="Default quotation validity (days)" type="number" min={1} max={90} value={f.quotationValidDays} onChange={set('quotationValidDays')} error={errors.fields.quotationValidDays} />
            <Input label="Support email" type="email" value={f.supportEmail} onChange={set('supportEmail')} error={errors.fields.supportEmail} />
          </div>
          <div className="flex justify-end gap-sm pt-md border-t border-cream-border">
            <Button variant="outline-light" onClick={() => setF(toForm(data.settings))} disabled={!dirty || busy}>
              Reset
            </Button>
            <Button type="submit" loading={busy} disabled={!dirty}>
              Save Settings
            </Button>
          </div>
        </Card>
        <Card className="p-lg">
          <h2 className="font-title text-title-md text-brown">Preview</h2>
          <p className="font-body text-label-sm text-brown-muted mb-md">A {money(100000)} quotation with 30% advance</p>
          <PriceBreakdown b={preview} />
        </Card>
      </form>
    </>
  );
}
