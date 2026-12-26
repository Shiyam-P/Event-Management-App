'use client';

import { useParams } from 'next/navigation';
import { StaffEventWorkspace } from '@/components/domain/StaffEventWorkspace';

export default function CoordinatorEventPage() {
  const { id } = useParams<{ id: string }>();
  return <StaffEventWorkspace eventId={id} staff="coordinator" />;
}
