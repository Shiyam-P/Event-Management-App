'use client';

import { useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { priceWithBasis } from '@/lib/format';
import type { ServicePackage } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/Modal';
import { CardSkeletonGrid, EmptyState, ErrorState } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { VendorCover } from '@/components/domain/VendorCard';

export default function VendorServicesPage() {
  const toast = useToast();
  const { data, error, loading, reload, setData } = useApi<{ packages: ServicePackage[] }>('/vendor/packages');
  const [deleting, setDeleting] = useState<ServicePackage | null>(null);

  const toggle = async (p: ServicePackage) => {
    setData((d) => (d ? { packages: d.packages.map((x) => (x.id === p.id ? { ...x, isActive: !p.isActive } : x)) } : d));
    try {
      await api.patch(`/vendor/packages/${p.id}`, { isActive: !p.isActive });
      toast(p.isActive ? 'Package hidden from your profile.' : 'Package is now visible.', 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
      reload();
    }
  };

  return (
    <>
      <PageHeader
        title="Services & Packages"
        description="Packages appear on your public profile and can be attached to quotations."
        actions={
          <ButtonLink href="/vendor/services/new" icon="add">
            New Package
          </ButtonLink>
        }
      />
      {loading ? (
        <CardSkeletonGrid />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.packages.length ? (
        <EmptyState icon="inventory_2" title="No packages yet" description="Create your first package so customers can see your starting prices." action={{ label: 'Create Package', href: '/vendor/services/new' }} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-lg">
          {data.packages.map((p) => (
            <article key={p.id} className="bg-cream text-brown rounded-xl border border-cream-border overflow-hidden flex flex-col">
              <div className="aspect-video bg-cream-muted">
                <VendorCover src={p.imageUrl} alt={p.name} icon="inventory_2" />
              </div>
              <div className="p-lg flex flex-col gap-sm flex-1">
                <div className="flex items-start justify-between gap-sm">
                  <span className="font-label text-label-sm text-burgundy">{p.category.name}</span>
                  <Badge tone={p.isActive ? 'success' : 'neutral'} icon={p.isActive ? 'visibility' : 'visibility_off'}>
                    {p.isActive ? 'Active' : 'Hidden'}
                  </Badge>
                </div>
                <h2 className="font-title text-title-md">{p.name}</h2>
                <p className="font-mono text-mono-md">{priceWithBasis(p.price, p.pricingBasis)}</p>
                {p.description && <p className="font-body text-body-md text-brown-muted line-clamp-2">{p.description}</p>}
                <p className="font-body text-label-sm text-brown-muted mt-auto">Used in {p._count?.quotations ?? 0} quotation(s)</p>
              </div>
              <div className="px-lg pb-lg flex flex-wrap gap-sm">
                <ButtonLink href={`/vendor/services/${p.id}/edit`} size="sm" variant="outline-light" icon="edit">
                  Edit
                </ButtonLink>
                <Button size="sm" variant="ghost-light" onClick={() => toggle(p)}>
                  {p.isActive ? 'Hide' : 'Show'}
                </Button>
                <Button size="sm" variant="ghost-light" className="text-error ml-auto" icon="delete" onClick={() => setDeleting(p)}>
                  Delete
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete “${deleting?.name}”?`}
        description="The package is removed from your profile. Existing quotations that reference it are not affected."
        confirmLabel="Delete Package"
        tone="danger"
        onConfirm={async () => {
          await api.delete(`/vendor/packages/${deleting!.id}`);
          toast('Package deleted.', 'success');
          reload();
        }}
      />
    </>
  );
}
