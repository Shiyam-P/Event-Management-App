'use client';

import { useApi } from '@/lib/hooks';
import { fmtDateTime, humanize } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';

interface Report {
  id: string;
  kind: string;
  targetType: string;
  targetId: string;
  reason: string;
  details: string | null;
  status: string;
  resolution: string | null;
  createdAt: string;
}

export default function CoordinatorIssuesPage() {
  const { data, error, loading, reload } = useApi<{ reports: Report[] }>('/reports/mine');

  return (
    <>
      <PageHeader title="Issues" description="Issues you've escalated to the EventHub admin team. Raise new issues from an event or booking page." />
      {loading ? (
        <ListSkeleton />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data.reports.length ? (
        <EmptyState icon="task_alt" title="No issues raised" description="Use “Raise Issue” on an event or booking when something needs admin attention." action={{ label: 'View assigned events', href: '/coordinator/events' }} />
      ) : (
        <ul className="flex flex-col gap-md">
          {data.reports.map((r) => (
            <li key={r.id} className="bg-cream text-brown rounded-xl border border-cream-border p-lg">
              <div className="flex flex-wrap items-center justify-between gap-sm">
                <div className="flex flex-wrap items-center gap-sm">
                  <StatusBadge status={r.status} />
                  <span className="font-label text-label-sm text-brown-muted">
                    {humanize(r.kind)} · {humanize(r.targetType)}
                  </span>
                </div>
                <span className="font-body text-label-sm text-brown-muted">{fmtDateTime(r.createdAt)}</span>
              </div>
              <h2 className="font-title text-title-md mt-sm">{r.reason}</h2>
              {r.details && <p className="font-body text-body-md text-brown-muted mt-xs whitespace-pre-line">{r.details}</p>}
              {r.resolution && (
                <div className="mt-md rounded-lg bg-cream-muted p-md">
                  <p className="font-label text-label-sm text-brown">Admin response</p>
                  <p className="font-body text-body-md text-brown-muted mt-xs">{r.resolution}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
