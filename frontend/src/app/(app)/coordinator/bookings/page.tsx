'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/ui/Page';
import { PageLoader } from '@/components/ui/States';
import { BookingList } from '@/components/domain/BookingList';

export default function CoordinatorBookingsPage() {
  return (
    <>
      <PageHeader title="Booking Progress" description="Track payment and delivery for every service booked on your events." />
      <Suspense fallback={<PageLoader />}>
        <BookingList basePath="/coordinator/bookings" perspective="staff" />
      </Suspense>
    </>
  );
}
