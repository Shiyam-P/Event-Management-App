'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/ui/Page';
import { PageLoader } from '@/components/ui/States';
import { BookingList } from '@/components/domain/BookingList';

export default function AdminBookingsPage() {
  return (
    <>
      <PageHeader title="Bookings" description="Every service booking on the platform. Cancelled bookings with payments need a refund decision." />
      <Suspense fallback={<PageLoader />}>
        <BookingList basePath="/admin/bookings" perspective="staff" />
      </Suspense>
    </>
  );
}
