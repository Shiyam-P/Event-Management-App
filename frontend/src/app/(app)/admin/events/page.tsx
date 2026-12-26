'use client';

import { PageHeader } from '@/components/ui/Page';
import { StaffEventList } from '@/components/domain/StaffEventList';

export default function AdminEventsPage() {
  return (
    <>
      <PageHeader title="Events" description="All submitted events. Open an event to assign or reassign its coordinator, or cancel it." />
      <StaffEventList basePath="/admin/events" allowUnassigned />
    </>
  );
}
