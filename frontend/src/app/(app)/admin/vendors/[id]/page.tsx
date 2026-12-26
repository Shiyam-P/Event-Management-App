'use client';

import { useParams } from 'next/navigation';
import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, priceWithBasis } from '@/lib/format';
import type { PricingBasis, VerificationStatus } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Card, DefinitionList } from '@/components/ui/Card';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Checkbox, FormAlert } from '@/components/ui/Field';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { VendorCover } from '@/components/domain/VendorCard';

interface AdminVendor {
  id: string;
  slug: string;
  businessName: string;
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
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  isFeatured: boolean;
  ratingAvg: number;
  ratingCount: number;
  categories: { id: string; name: string }[];
  packages: { id: string; name: string; price: number; pricingBasis: PricingBasis; isActive: boolean; category: { name: string } }[];
  user: { id: string; fullName: string; email: string; phone: string | null; status: string; createdAt: string };
  _count: { bookings: number; reviews: number };
  reports: number;
}

type Action = 'approve' | 'reject' | 'request_changes' | 'suspend';
const ACTION_COPY: Record<Action, { title: string; label: string; description: string; tone: 'primary' | 'danger' | 'secondary' }> = {
  approve: { title: 'Approve this vendor?', label: 'Approve', description: 'The vendor becomes publicly visible and can receive invitations and submit quotations.', tone: 'primary' },
  request_changes: { title: 'Request changes?', label: 'Request Changes', description: 'The vendor can edit and resubmit their profile. Tell them exactly what to fix.', tone: 'secondary' },
  reject: { title: 'Reject this registration?', label: 'Reject', description: 'The vendor is notified with your reason and is hidden from customers.', tone: 'danger' },
  suspend: { title: 'Suspend this vendor?', label: 'Suspend', description: 'The vendor is hidden from search and cannot quote. Existing bookings are not cancelled automatically.', tone: 'danger' },
};

export default function AdminVendorPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useApi<{ vendor: AdminVendor }>(`/admin/vendors/${id}`);
  const [action, setAction] = useState<Action | null>(null);
  const [featureErr, setFeatureErr] = useState<string | null>(null);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  const v = data.vendor;
  const s = v.verificationStatus;
  const actions: Action[] =
    s === 'PENDING' ? ['approve', 'request_changes', 'reject'] : s === 'APPROVED' ? ['suspend'] : s === 'SUSPENDED' || s === 'REJECTED' ? ['approve'] : s === 'NEEDS_CHANGES' ? ['approve', 'reject'] : [];

  const toggleFeatured = async (isFeatured: boolean) => {
    setFeatureErr(null);
    setData({ vendor: { ...v, isFeatured } });
    try {
      await api.patch(`/admin/vendors/${v.id}/featured`, { isFeatured });
      toast(isFeatured ? 'Vendor featured on the homepage.' : 'Removed from featured.', 'success');
    } catch (err) {
      setFeatureErr(errorMessage(err));
      reload();
    }
  };

  return (
    <>
      <PageHeader
        breadcrumbs={[{ label: 'Vendors', href: '/admin/vendors' }, { label: v.businessName }]}
        title={v.businessName}
        description={
          <span className="flex flex-wrap items-center gap-sm">
            <StatusBadge status={s} />
            {v.isFeatured && <Badge tone="brand" icon="star">Featured</Badge>}
            {v.reports > 0 && <Badge tone="error" icon="flag">{v.reports} report(s)</Badge>}
            {v.submittedAt && <span>Submitted {fmtDate(v.submittedAt)}</span>}
          </span>
        }
        actions={
          <ButtonLink href={`/vendors/${v.slug}`} variant="outline" icon="open_in_new" target="_blank">
            Public profile
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <div className="xl:col-span-2 flex flex-col gap-lg">
          <Card className="overflow-hidden">
            <div className="aspect-[3/1] bg-cream-muted">
              <VendorCover src={v.coverImageUrl} alt={v.businessName} />
            </div>
            <div className="p-lg">
              {v.tagline && <p className="font-title text-title-md text-brown">{v.tagline}</p>}
              <p className="font-body text-body-md text-brown-muted mt-sm whitespace-pre-line">{v.description || 'No description provided.'}</p>
              {v.portfolioUrls.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-sm mt-md">
                  {v.portfolioUrls.map((src) => (
                    <a key={src} href={src} target="_blank" rel="noreferrer" className="aspect-square rounded-lg overflow-hidden bg-cream-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={src} alt="Portfolio" className="w-full h-full object-cover" loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-headline-sm text-brown mb-md">Business & verification details</h2>
            <DefinitionList
              items={[
                { label: 'Categories', value: v.categories.map((c) => c.name).join(', ') || '—' },
                { label: 'City', value: v.city ?? '—' },
                { label: 'Service areas', value: v.serviceAreas.join(', ') || '—' },
                { label: 'Registration number', value: v.registrationNumber ?? '—' },
                { label: 'Tax ID / GSTIN', value: v.taxId ?? '—' },
                { label: 'Business phone', value: v.businessPhone ?? '—' },
                { label: 'Website', value: v.website ? <a href={v.website} target="_blank" rel="noreferrer" className="text-burgundy hover:underline break-all">{v.website}</a> : '—' },
                { label: 'Years in business', value: v.yearsInBusiness ?? '—' },
                { label: 'Max guests', value: v.maxGuestCapacity ?? '—' },
                { label: 'Bookings per day', value: v.dailyCapacity },
              ]}
            />
          </Card>
          <Card className="p-lg flex flex-col gap-md">
            <h2 className="font-title text-headline-sm text-brown">Policies</h2>
            {[
              ['Service terms', v.serviceTerms],
              ['Cancellation policy', v.cancellationPolicy],
              ['Setup requirements', v.setupRequirements],
            ].map(([label, text]) => (
              <div key={label}>
                <h3 className="font-label text-label-lg text-brown">{label}</h3>
                <p className="font-body text-body-md text-brown-muted mt-xs whitespace-pre-line">{text || '—'}</p>
              </div>
            ))}
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-headline-sm text-brown mb-md">Packages ({v.packages.length})</h2>
            {v.packages.length ? (
              <ul className="divide-y divide-cream-border">
                {v.packages.map((p) => (
                  <li key={p.id} className="py-sm flex flex-wrap items-center justify-between gap-sm">
                    <span>
                      <span className="font-label text-label-lg text-brown">{p.name}</span>
                      <span className="font-body text-label-sm text-brown-muted"> · {p.category.name}</span>
                    </span>
                    <span className="flex items-center gap-sm">
                      <span className="font-mono text-mono-md">{priceWithBasis(p.price, p.pricingBasis)}</span>
                      {!p.isActive && <Badge tone="neutral">Hidden</Badge>}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-body text-body-md text-brown-muted">No packages yet.</p>
            )}
          </Card>
        </div>
        <aside className="flex flex-col gap-lg">
          <Card className="p-lg flex flex-col gap-md">
            <h2 className="font-title text-title-md text-brown">Verification</h2>
            {v.verificationNote && <FormAlert tone="warning" message={`Last note: ${v.verificationNote}`} />}
            {s === 'NOT_STARTED' && <p className="font-body text-body-md text-brown-muted">The vendor hasn&apos;t submitted their profile for verification yet.</p>}
            {v.approvedAt && <p className="font-body text-label-sm text-brown-muted">Approved {fmtDate(v.approvedAt)}</p>}
            <div className="flex flex-col gap-sm">
              {actions.map((a) => (
                <Button key={a} variant={a === 'approve' ? 'primary' : a === 'request_changes' ? 'secondary' : 'outline-light'} className={a === 'reject' || a === 'suspend' ? 'text-error' : undefined} onClick={() => setAction(a)}>
                  {ACTION_COPY[a].label}
                </Button>
              ))}
            </div>
            <div className="pt-md border-t border-cream-border">
              <Checkbox checked={v.isFeatured} disabled={s !== 'APPROVED'} onChange={(e) => toggleFeatured(e.target.checked)} label="Feature on the homepage" />
              {s !== 'APPROVED' && <p className="font-body text-label-sm text-brown-muted mt-xs">Only approved vendors can be featured.</p>}
              <FormAlert message={featureErr} />
            </div>
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Account</h2>
            <DefinitionList
              items={[
                { label: 'Owner', value: v.user.fullName },
                { label: 'Email', value: v.user.email },
                { label: 'Phone', value: v.user.phone ?? '—' },
                { label: 'Account status', value: <StatusBadge status={v.user.status} /> },
                { label: 'Joined', value: fmtDate(v.user.createdAt) },
                { label: 'Bookings', value: v._count.bookings },
                { label: 'Rating', value: v.ratingCount ? `★ ${Number(v.ratingAvg).toFixed(1)} (${v.ratingCount})` : 'No reviews' },
              ]}
            />
          </Card>
        </aside>
      </div>
      {action && (
        <ConfirmDialog
          open
          onClose={() => setAction(null)}
          title={ACTION_COPY[action].title}
          description={ACTION_COPY[action].description}
          confirmLabel={ACTION_COPY[action].label}
          tone={ACTION_COPY[action].tone}
          reason={action === 'approve' ? undefined : { label: 'Note to the vendor', required: true }}
          onConfirm={async (note) => {
            await api.post(`/admin/vendors/${v.id}/verification`, { action, note: note || undefined });
            toast(`Vendor ${action === 'approve' ? 'approved' : action === 'request_changes' ? 'asked for changes' : action === 'reject' ? 'rejected' : 'suspended'}.`, 'success');
            reload();
          }}
        />
      )}
    </>
  );
}
