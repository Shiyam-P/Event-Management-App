'use client';

import { Suspense } from 'react';
import { PageHeader } from '@/components/ui/Page';
import { PageLoader } from '@/components/ui/States';
import { BookingList } from '@/components/domain/BookingList';

export default function VendorBookingsPage() {
  return (
    <>
      <PageHeader title="Bookings" description="Services customers have accepted. Customer contact details unlock once a booking is confirmed." />
      <Suspense fallback={<PageLoader />}>
        <BookingList basePath="/vendor/bookings" perspective="vendor" emptyAction={{ label: 'View invitations', href: '/vendor/invitations' }} />
      </Suspense>
    </>
  );
}
