'use client';

import Link from 'next/link';
import { useState } from 'react';
import { qs } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, money, timeAgo } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { StatusBadge } from '@/components/ui/Badge';
import { Tabs } from '@/components/ui/Navigation';
import { Icon } from '@/components/ui/Icon';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';

interface InvitationItem {
  id: string;
  status: string;
  createdAt: string;
  message: string | null;
  serviceRequest: {
    id: string;
    status: string;
    requirements: string;
    budgetAllocation: number | null;
    guestCount: number | null;
    category: { name: string };
    event: { title: string; eventType: string; startAt: string; city: string; guestCount: number; status: string };
  };
  quotations: { id: string; status: string; amount: number; version: number }[];
}

export default function VendorInvitationsPage() {
  const [status, setStatus] = useState<'PENDING' | 'QUOTED' | 'DECLINED' | ''>('PENDING');
  const { data, error, loading, reload } = useApi<{ invitations: InvitationItem[] }>(`/vendor/invitations${qs({ status })}`);

  return (
    <>
      <PageHeader title="Invitations" description="Platform Coordinators invite you to quote for event services that match your categories." />
      <div className="mb-lg">
        <Tabs
          tabs={[
            { value: 'PENDING', label: 'Awaiting response' },
            { value: 'QUOTED', label: 'Quoted' },
            { value: 'DECLINED', label: 'Declined' },
            { value: '', label: 'All' },
          ]}
          value={status}
          onChange={setStatus}
        />
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.invitations.length ? (
        <EmptyState icon="mail" title={status === 'PENDING' ? 'No invitations awaiting response' : 'No invitations here'} description="Keep your profile, categories and availability up to date to be matched with more events." />
      ) : (
        <div className="flex flex-col gap-md">
          {data.invitations.map((i) => {
            const sr = i.serviceRequest;
            const live = i.quotations.find((q) => ['DRAFT', 'SUBMITTED', 'SHARED', 'ACCEPTED'].includes(q.status));
            const closed = ['ACCEPTED', 'CANCELLED', 'CLOSED'].includes(sr.status) && !live;
            return (
              <Link key={i.id} href={`/vendor/invitations/${i.id}`} className="bg-cream text-brown rounded-xl border border-cream-border p-lg flex flex-col md:flex-row gap-md hover:border-burgundy transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-sm">
                    <span className="font-label text-label-sm text-burgundy">{sr.category.name}</span>
                    <StatusBadge status={i.status} />
                    {live && <StatusBadge status={live.status} prefix="Quote" />}
                    {closed && <StatusBadge status="CLOSED" />}
                  </div>
                  <h2 className="font-title text-title-md mt-xs">{sr.event.title}</h2>
                  <p className="font-body text-body-md text-brown-muted mt-xs">
                    {sr.event.eventType} · {fmtDate(sr.event.startAt)} · {sr.event.city} · {sr.guestCount ?? sr.event.guestCount} guests
                  </p>
                  <p className="font-body text-body-md text-brown-muted mt-sm line-clamp-2">{sr.requirements}</p>
                </div>
                <div className="flex md:flex-col md:items-end justify-between gap-xs shrink-0 font-body text-label-sm text-brown-muted">
                  {sr.budgetAllocation && <span>Budget {money(sr.budgetAllocation)}</span>}
                  {live && <span className="font-mono text-mono-md text-brown">{money(live.amount)}</span>}
                  <span>Invited {timeAgo(i.createdAt)}</span>
                  <span className="inline-flex items-center gap-xs text-burgundy font-label">
                    {i.status === 'PENDING' && !live ? 'Prepare quotation' : 'Open'} <Icon name="arrow_forward" className="text-[16px]" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
