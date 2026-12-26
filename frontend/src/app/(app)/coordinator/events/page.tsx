'use client';

import { PageHeader } from '@/components/ui/Page';
import { StaffEventList } from '@/components/domain/StaffEventList';

export default function CoordinatorEventsPage() {
  return (
    <>
      <PageHeader title="Assigned Events" description="Events you coordinate. Invite vendors per service and share quotations with customers." />
      <StaffEventList basePath="/coordinator/events" />
    </>
  );
}
