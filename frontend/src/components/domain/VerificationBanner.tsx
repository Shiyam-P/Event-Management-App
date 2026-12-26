import { FormAlert } from '@/components/ui/Field';
import { ButtonLink } from '@/components/ui/Button';

const COPY: Record<string, { tone: 'info' | 'warning' | 'error' | 'success'; text: string; cta?: string }> = {
  NOT_STARTED: { tone: 'info', text: 'Complete your business profile and submit it for verification to start receiving event invitations.', cta: 'Complete profile' },
  PENDING: { tone: 'info', text: 'Your profile is under review. We’ll notify you once an administrator has verified your business.' },
  NEEDS_CHANGES: { tone: 'warning', text: 'An administrator requested changes to your profile.', cta: 'Update profile' },
  REJECTED: { tone: 'error', text: 'Your verification was not approved.', cta: 'Review profile' },
  SUSPENDED: { tone: 'error', text: 'Your vendor account is suspended. Contact support for help.' },
};

export function VerificationBanner({ status, note, hideCta }: { status: string; note?: string | null; hideCta?: boolean }) {
  const c = COPY[status];
  if (!c) return null;
  return (
    <div className="flex flex-col gap-sm mb-lg">
      <FormAlert tone={c.tone} message={`${c.text}${note ? ` Note from EventHub: “${note}”` : ''}`} />
      {c.cta && !hideCta && (
        <ButtonLink href="/vendor/onboarding" size="sm" variant="secondary" className="self-start">
          {c.cta}
        </ButtonLink>
      )}
    </div>
  );
}
