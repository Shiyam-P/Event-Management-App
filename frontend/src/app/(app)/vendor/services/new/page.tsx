'use client';

import { PageHeader } from '@/components/ui/Page';
import { PackageForm } from '@/components/domain/PackageForm';

export default function NewPackagePage() {
  return (
    <>
      <PageHeader title="New package" breadcrumbs={[{ label: 'Services & Packages', href: '/vendor/services' }, { label: 'New package' }]} />
      <PackageForm />
    </>
  );
}
