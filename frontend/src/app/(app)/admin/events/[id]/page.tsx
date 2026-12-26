'use client';

import { useParams } from 'next/navigation';
import { StaffEventWorkspace } from '@/components/domain/StaffEventWorkspace';

export default function AdminEventPage() {
  const { id } = useParams<{ id: string }>();
  return <StaffEventWorkspace eventId={id} staff="admin" />;
}
