'use client';

import { useParams } from 'next/navigation';
import { StaffBookingView } from '@/components/domain/StaffBookingView';

export default function AdminBookingPage() {
  const { id } = useParams<{ id: string }>();
  return <StaffBookingView bookingId={id} staff="admin" />;
}
