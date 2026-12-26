'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, qs } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDateTime, humanize } from '@/lib/format';
import type { Paginated } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { FormAlert, Select, Textarea } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { FilterChips, Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

type ReportStatus = 'OPEN' | 'UNDER_REVIEW' | 'RESOLVED' | 'DISMISSED';
interface ReportRow {
  id: string;
  kind: 'REPORT' | 'ISSUE' | 'DISPUTE';
  targetType: 'VENDOR' | 'PACKAGE' | 'BOOKING' | 'EVENT';
  targetId: string;
  reason: string;
  details: string | null;
  status: ReportStatus;
  resolution: string | null;
  createdAt: string;
  resolvedAt: string | null;
  reporter: { fullName: string; role: string };
  assignee: { fullName: string } | null;
}

const TARGET_HREF: Partial<Record<ReportRow['targetType'], (id: string) => string>> = {
  VENDOR: (id) => `/admin/vendors/${id}`,
  BOOKING: (id) => `/admin/bookings/${id}`,
  EVENT: (id) => `/admin/events/${id}`,
};

function ReviewModal({ r, onClose, onDone }: { r: ReportRow; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [status, setStatus] = useState<ReportStatus>(r.status === 'OPEN' ? 'UNDER_REVIEW' : r.status);
  const [resolution, setResolution] = useState(r.resolution ?? '');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const href = TARGET_HREF[r.targetType]?.(r.targetId);

  const save = async () => {
    errors.reset();
    if (['RESOLVED', 'DISMISSED'].includes(status) && resolution.trim().length < 3) return errors.setFields({ resolution: 'Explain the outcome to the reporter' });
    setBusy(true);
    try {
      await api.patch(`/admin/reports/${r.id}`, { status, resolution: resolution.trim() || undefined });
      toast('Report updated.', 'success');
      onDone();
      onClose();
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title={r.reason}
      description={`${humanize(r.kind)} on ${humanize(r.targetType).toLowerCase()} · by ${r.reporter.fullName} (${humanize(r.reporter.role)}) · ${fmtDateTime(r.createdAt)}`}
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Close
          </Button>
          <Button onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        {r.details ? <p className="font-body text-body-md text-brown whitespace-pre-line">{r.details}</p> : <p className="font-body text-body-md text-brown-muted">No additional details.</p>}
        {href && (
          <Link href={href} className="self-start inline-flex items-center gap-xs font-label text-label-lg text-burgundy hover:underline">
            Open reported {humanize(r.targetType).toLowerCase()}
          </Link>
        )}
        <Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as ReportStatus)}>
          <option value="OPEN">Open</option>
          <option value="UNDER_REVIEW">Under review</option>
          <option value="RESOLVED">Resolved</option>
          <option value="DISMISSED">Dismissed</option>
        </Select>
        <Textarea label="Resolution" hint="Sent to the reporter when resolved or dismissed" rows={3} value={resolution} onChange={(e) => setResolution(e.target.value)} error={errors.fields.resolution} maxLength={1000} />
      </div>
    </Modal>
  );
}

export default function AdminReportsPage() {
  const [status, setStatus] = useState<ReportStatus | ''>('OPEN');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, loading, reload } = useApi<{ reports: ReportRow[]; meta: Paginated }>(`/admin/reports${qs({ status, kind, page, limit: 15 })}`);
  const [open, setOpen] = useState<ReportRow | null>(null);

  return (
    <>
      <PageHeader title="Reports & Disputes" description="Customer reports, coordinator and vendor issues, and payment disputes." />
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-md mb-lg">
        <FilterChips
          label="Filter by status"
          options={[
            { value: 'OPEN', label: 'Open' },
            { value: 'UNDER_REVIEW', label: 'Under review' },
            { value: 'RESOLVED', label: 'Resolved' },
            { value: 'DISMISSED', label: 'Dismissed' },
            { value: '', label: 'All' },
          ]}
          value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
        />
        <Select aria-label="Filter by type" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} wrapperClassName="lg:w-56">
          <option value="">All types</option>
          <option value="REPORT">Reports</option>
          <option value="ISSUE">Issues</option>
          <option value="DISPUTE">Disputes</option>
        </Select>
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.reports.length ? (
        <EmptyState icon="task_alt" title="Nothing here" description={status === 'OPEN' ? 'No open reports — all caught up.' : 'No reports match these filters.'} />
      ) : (
        <>
          <ul className="flex flex-col gap-md">
            {data.reports.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpen(r)} className="w-full text-left bg-cream text-brown rounded-xl border border-cream-border p-lg hover:border-burgundy transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange">
                  <span className="flex flex-wrap items-center justify-between gap-sm">
                    <span className="flex flex-wrap items-center gap-sm">
                      <StatusBadge status={r.status} />
                      <Badge tone={r.kind === 'DISPUTE' ? 'error' : r.kind === 'ISSUE' ? 'warning' : 'neutral'}>{humanize(r.kind)}</Badge>
                      <span className="font-label text-label-sm text-brown-muted">{humanize(r.targetType)}</span>
                    </span>
                    <span className="font-body text-label-sm text-brown-muted">{fmtDateTime(r.createdAt)}</span>
                  </span>
                  <span className="block font-title text-title-md mt-sm">{r.reason}</span>
                  {r.details && <span className="block font-body text-body-md text-brown-muted mt-xs line-clamp-2">{r.details}</span>}
                  <span className="block font-body text-label-sm text-brown-muted mt-sm">
                    By {r.reporter.fullName} ({humanize(r.reporter.role)}){r.assignee ? ` · handled by ${r.assignee.fullName}` : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
      {open && <ReviewModal r={open} onClose={() => setOpen(null)} onDone={reload} />}
    </>
  );
}
