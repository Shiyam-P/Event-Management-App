'use client';

import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi, useDebounced } from '@/lib/hooks';
import { fmtDateTime, humanize } from '@/lib/format';
import type { Paginated } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { DataTable } from '@/components/ui/DataTable';
import { Input } from '@/components/ui/Field';
import { Pagination } from '@/components/ui/Navigation';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';

interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
  actor: { fullName: string; role: string } | null;
}

export default function AdminAuditLogPage() {
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const da = useDebounced(action);
  const { data, error, loading, reload } = useApi<{ logs: AuditLog[]; meta: Paginated }>(`/admin/audit-logs${qs({ action: da, page, limit: 25 })}`);

  return (
    <>
      <PageHeader title="Audit Log" description="Sensitive and administrative actions, newest first." />
      <div className="mb-lg">
        <Input icon="search" type="search" aria-label="Filter by action" placeholder="Filter by action, e.g. vendor. or refund" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} wrapperClassName="sm:w-80" />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.logs.length ? (
        <EmptyState icon="history" title="No audit entries" description={da ? 'No actions match this filter.' : 'Administrative actions will be recorded here.'} />
      ) : (
        <>
          <DataTable
            caption="Audit log"
            rows={data.logs}
            rowKey={(l) => l.id}
            columns={[
              { key: 'time', header: 'Time', render: (l) => <span className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</span> },
              { key: 'actor', header: 'Actor', render: (l) => (l.actor ? `${l.actor.fullName} (${humanize(l.actor.role)})` : 'System') },
              { key: 'action', header: 'Action', render: (l) => <code className="font-mono text-label-sm bg-cream-muted px-xs rounded">{l.action}</code> },
              { key: 'entity', header: 'Entity', hideOnMobile: true, render: (l) => <span className="font-body text-label-sm">{l.entityType}{l.entityId ? ` · ${l.entityId.slice(0, 10)}…` : ''}</span> },
              {
                key: 'meta',
                header: 'Details',
                hideOnMobile: true,
                render: (l) =>
                  l.metadata && Object.keys(l.metadata).length ? (
                    <span className="font-mono text-[11px] text-brown-muted break-all line-clamp-2" title={JSON.stringify(l.metadata)}>
                      {Object.entries(l.metadata)
                        .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
                        .join(' · ')}
                    </span>
                  ) : (
                    '—'
                  ),
              },
            ]}
          />
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
