import type { Metadata } from 'next';
import { LegalPage } from '@/components/domain/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy — EventHub' };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      sections={[
        ['What we collect', 'Account details (name, email, phone), event details you submit, quotations, bookings, payment status and messages exchanged on the platform. Card and bank details are handled by our payment provider and never stored by EventHub.'],
        ['How we use it', 'To match your event requirements with suitable vendors, process bookings and payments, send service notifications, and keep the marketplace safe.'],
        ['Who can see your contact details', 'Vendors see only the event information needed to quote. Your phone number and email are shared with a vendor only after that vendor’s booking is confirmed. Administrators see masked contact details unless they explicitly reveal them, which is recorded in an audit log.'],
        ['Your choices', 'You can update your profile, notification preferences and marketing consent at any time from your profile settings, sign out of other devices, and delete your account when you have no active bookings.'],
        ['Security', 'Passwords are hashed, sessions use secure HTTP-only cookies, and sensitive administrative actions are audited.'],
      ]}
    />
  );
}
