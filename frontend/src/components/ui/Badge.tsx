import { cn } from '@/lib/cn';
import { humanize } from '@/lib/format';
import { Icon } from './Icon';

export type Tone = 'success' | 'warning' | 'error' | 'info' | 'neutral' | 'brand';

const toneClass: Record<Tone, string> = {
  success: 'bg-success-surface text-success',
  warning: 'bg-warning-surface text-warning',
  error: 'bg-error-surface text-error',
  info: 'bg-info-surface text-info',
  neutral: 'bg-cream-muted text-brown',
  brand: 'bg-burgundy-tint text-burgundy',
};

export function Badge({ tone = 'neutral', icon, children, className }: { tone?: Tone; icon?: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-xs px-sm py-xs rounded-full font-label text-label-sm shrink-0 whitespace-nowrap', toneClass[tone], className)}>
      {icon && <Icon name={icon} className="text-label-lg" />}
      <span>{children}</span>
    </span>
  );
}

const STATUS: Record<string, { tone: Tone; icon: string; label?: string }> = {
  // events
  DRAFT: { tone: 'neutral', icon: 'edit_note' },
  PLANNING: { tone: 'info', icon: 'event_note' },
  PARTIALLY_CONFIRMED: { tone: 'warning', icon: 'rule' },
  CONFIRMED: { tone: 'success', icon: 'check_circle' },
  COMPLETED: { tone: 'success', icon: 'task_alt' },
  CANCELLED: { tone: 'error', icon: 'cancel' },
  // requests
  REQUESTED: { tone: 'neutral', icon: 'schedule' },
  ASSIGNED: { tone: 'info', icon: 'group_add', label: 'Vendors invited' },
  QUOTED: { tone: 'brand', icon: 'request_quote' },
  ACCEPTED: { tone: 'success', icon: 'handshake' },
  CLOSED: { tone: 'neutral', icon: 'block' },
  // quotations
  SUBMITTED: { tone: 'info', icon: 'send' },
  SHARED: { tone: 'brand', icon: 'share', label: 'Shared with customer' },
  NOT_SELECTED: { tone: 'neutral', icon: 'do_not_disturb_on', label: 'Not selected' },
  WITHDRAWN: { tone: 'neutral', icon: 'undo' },
  SUPERSEDED: { tone: 'neutral', icon: 'history', label: 'Revised' },
  EXPIRED: { tone: 'error', icon: 'timer_off' },
  // bookings
  PAYMENT_PENDING: { tone: 'warning', icon: 'hourglass_top', label: 'Payment pending' },
  IN_PROGRESS: { tone: 'info', icon: 'pending', label: 'In progress' },
  // payments
  PROCESSING: { tone: 'info', icon: 'progress_activity' },
  PENDING: { tone: 'warning', icon: 'hourglass_top' },
  SUCCESSFUL: { tone: 'success', icon: 'check_circle' },
  FAILED: { tone: 'error', icon: 'error' },
  REFUNDED: { tone: 'info', icon: 'currency_exchange' },
  // invitations / users / vendors
  DECLINED: { tone: 'neutral', icon: 'block' },
  ACTIVE: { tone: 'success', icon: 'check_circle' },
  SUSPENDED: { tone: 'error', icon: 'block' },
  DELETED: { tone: 'neutral', icon: 'delete' },
  NOT_STARTED: { tone: 'neutral', icon: 'radio_button_unchecked', label: 'Not started' },
  APPROVED: { tone: 'success', icon: 'verified' },
  REJECTED: { tone: 'error', icon: 'cancel' },
  NEEDS_CHANGES: { tone: 'warning', icon: 'edit', label: 'Needs changes' },
  // refunds / reports
  NONE: { tone: 'neutral', icon: 'remove', label: 'No refund' },
  NOT_ELIGIBLE: { tone: 'neutral', icon: 'block', label: 'Not eligible' },
  OPEN: { tone: 'warning', icon: 'flag' },
  UNDER_REVIEW: { tone: 'info', icon: 'manage_search', label: 'Under review' },
  RESOLVED: { tone: 'success', icon: 'task_alt' },
  DISMISSED: { tone: 'neutral', icon: 'close' },
};

export function StatusBadge({ status, prefix, className }: { status: string; prefix?: string; className?: string }) {
  const s = STATUS[status] ?? { tone: 'neutral' as Tone, icon: 'info' };
  return (
    <Badge tone={s.tone} icon={s.icon} className={className}>
      {prefix ? `${prefix}: ` : ''}
      {s.label ?? humanize(status)}
    </Badge>
  );
}
