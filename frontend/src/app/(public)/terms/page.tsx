import type { Metadata } from 'next';
import { LegalPage } from '@/components/domain/LegalPage';

export const metadata: Metadata = { title: 'Terms of Service — EventHub' };

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      sections={[
        ['Marketplace role', 'EventHub connects customers with independent vendors. Each vendor is responsible for the services described in its accepted quotation. EventHub Platform Coordinators facilitate vendor selection and communication but do not deliver services.'],
        ['Accounts', 'You must provide accurate information and keep your password confidential. You are responsible for activity under your account. Vendor accounts must pass verification before receiving invitations or appearing in search.'],
        ['Quotations and bookings', 'A booking is created only when a customer accepts a shared, unexpired quotation. Each service booking is independent: confirming or cancelling one service does not affect the others in the same event.'],
        ['Payments and refunds', 'Payments are processed through our payment provider. A booking is confirmed only after successful payment confirmation. Refund eligibility follows the cancellation terms in the accepted quotation and is reviewed by EventHub administrators.'],
        ['Reviews and conduct', 'Only customers with completed bookings may review a vendor. Harassment, fraudulent listings, off-platform payment requests and misleading reviews are prohibited and may lead to suspension.'],
        ['Disputes', 'Report issues or disputes from the booking page. EventHub reviews reports and may mediate, but final service obligations remain between the customer and vendor.'],
      ]}
    />
  );
}
