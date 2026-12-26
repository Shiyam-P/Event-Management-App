'use client';

import { useParams } from 'next/navigation';
import { useApi } from '@/lib/hooks';
import type { ServicePackage } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { PackageForm } from '@/components/domain/PackageForm';

export default function EditPackagePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApi<{ package: ServicePackage }>(`/vendor/packages/${id}`);
  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader title={`Edit ${data.package.name}`} breadcrumbs={[{ label: 'Services & Packages', href: '/vendor/services' }, { label: 'Edit package' }]} />
      <PackageForm initial={data.package} />
    </>
  );
}
