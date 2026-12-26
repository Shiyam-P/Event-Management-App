'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useFormErrors } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { FormAlert, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

const NEXT: Record<string, { value: string; label: string } | undefined> = {
  CONFIRMED: { value: 'IN_PROGRESS', label: 'Mark service as in progress' },
  IN_PROGRESS: { value: 'COMPLETED', label: 'Mark service as completed' },
};

/** Posts a delivery note; vendors may also advance CONFIRMED → IN_PROGRESS → COMPLETED. */
export function BookingUpdateForm({
  bookingId,
  status,
  serviceDate,
  canAdvance,
  onDone,
}: {
  bookingId: string;
  status: string;
  serviceDate?: string;
  canAdvance: boolean;
  onDone: () => void;
}) {
  const toast = useToast();
  const [note, setNote] = useState('');
  const [advance, setAdvance] = useState('');
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const errors = useFormErrors();
  const next = canAdvance ? NEXT[status] : undefined;

  if (!['CONFIRMED', 'IN_PROGRESS'].includes(status)) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    setStale(false);
    if (note.trim().length < 2) return errors.setFields({ note: 'Add a short update note' });
    setBusy(true);
    try {
      await api.post(`/bookings/${bookingId}/updates`, { note: note.trim(), status: advance || undefined, expectedStatus: status });
      toast(advance === 'COMPLETED' ? 'Service marked as completed.' : advance ? 'Service marked as in progress.' : 'Update posted.', 'success');
      setNote('');
      setAdvance('');
      onDone();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STALE_UPDATE') setStale(true);
      else errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg no-print">
      <form onSubmit={submit} className="flex flex-col gap-md" noValidate>
        <h2 className="font-title text-headline-sm text-brown">Post an update</h2>
        {stale && (
          <div className="flex flex-col sm:flex-row sm:items-center gap-sm">
            <FormAlert tone="warning" message="This booking changed since you opened it. Reload to see the latest status before updating." />
            <Button size="sm" variant="outline-light" onClick={onDone} className="shrink-0">
              Reload
            </Button>
          </div>
        )}
        <FormAlert message={errors.general} />
        {next && (
          <Select label="Progress" value={advance} onChange={(e) => setAdvance(e.target.value)}>
            <option value="">Note only — keep status</option>
            <option value={next.value}>{next.label}</option>
          </Select>
        )}
        {advance === 'COMPLETED' && serviceDate && new Date(serviceDate) > new Date() && (
          <FormAlert
            tone="warning"
            message={`The service date is ${fmtDate(serviceDate)}. Only mark it completed once you have delivered — the customer is then invited to review your service.`}
          />
        )}
        <Textarea label="Update note" required rows={3} value={note} onChange={(e) => setNote(e.target.value)} error={errors.fields.note} maxLength={1000} placeholder="e.g. Setup team arrives at the venue at 3 PM" />
        <Button type="submit" loading={busy} className="self-start" icon="send">
          {advance === 'COMPLETED' ? 'Complete Service' : advance ? 'Start Service' : 'Post Update'}
        </Button>
      </form>
    </Card>
  );
}
