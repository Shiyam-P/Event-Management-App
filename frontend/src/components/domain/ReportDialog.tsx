'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useFormErrors } from '@/lib/hooks';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FormAlert, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';

type Kind = 'REPORT' | 'ISSUE' | 'DISPUTE';
type Target = 'VENDOR' | 'PACKAGE' | 'BOOKING' | 'EVENT';

const REASONS: Record<Kind, string[]> = {
  REPORT: ['Misleading information', 'Inappropriate content', 'Suspected fraud', 'Asked to pay outside EventHub', 'Other'],
  ISSUE: ['Vendor not responding', 'Service quality concern', 'Schedule change', 'Payment problem', 'Other'],
  DISPUTE: ['Service not delivered', 'Service not as quoted', 'Refund disagreement', 'Overcharged', 'Other'],
};

const TITLES: Record<Kind, string> = { REPORT: 'Report', ISSUE: 'Report an issue', DISPUTE: 'Raise a dispute' };

export function ReportDialog({ open, onClose, kind = 'REPORT', targetType, targetId, subject }: { open: boolean; onClose: () => void; kind?: Kind; targetType: Target; targetId: string; subject: string }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const toast = useToast();

  const submit = async () => {
    errors.reset();
    if (!reason) return errors.setFields({ reason: 'Choose a reason' });
    if (reason === 'Other' && details.trim().length < 10) return errors.setFields({ details: 'Please describe the problem (at least 10 characters)' });
    setBusy(true);
    try {
      await api.post('/reports', { kind, targetType, targetId, reason, details: details.trim() || undefined });
      toast('Thanks — our team will review this and follow up.', 'success');
      setReason('');
      setDetails('');
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={`${TITLES[kind]}: ${subject}`}
      description="Reports are reviewed by EventHub administrators. Your identity is not shared with the vendor."
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button variant={kind === 'REPORT' ? 'danger' : 'primary'} onClick={submit} loading={busy}>
            Submit
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <Select label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={errors.fields.reason} required>
          <option value="">Select a reason</option>
          {REASONS[kind].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
        <Textarea label="Details" hint="Include dates, amounts and anything that helps us investigate." value={details} onChange={(e) => setDetails(e.target.value)} error={errors.fields.details} maxLength={2000} />
      </div>
    </Modal>
  );
}

/** Button that opens the report dialog, sending anonymous users to log in first. */
export function ReportButton(props: Omit<Parameters<typeof ReportDialog>[0], 'open' | 'onClose'> & { label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon="flag"
        className={props.className}
        onClick={() => (user ? setOpen(true) : router.push(`/login?next=${encodeURIComponent(pathname)}`))}
      >
        {props.label ?? 'Report'}
      </Button>
      <ReportDialog {...props} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
