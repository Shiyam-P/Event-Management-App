'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/ui/Page';
import { PageLoader } from '@/components/ui/States';
import { BookingList } from '@/components/domain/BookingList';

export default function CustomerBookingsPage() {
  return (
    <>
      <PageHeader title="Bookings" description="Each service is booked, paid and tracked independently." />
      <Suspense fallback={<PageLoader />}>
        <BookingList basePath="/customer/bookings" perspective="customer" emptyAction={{ label: 'View my events', href: '/customer/events' }} />
      </Suspense>
    </>
  );
}
