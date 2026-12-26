import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
}) {
  return (
    <div className="flex flex-col gap-sm mb-xl">
      {breadcrumbs && (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-xs font-body text-body-md text-cream-muted">
            {breadcrumbs.map((b, i) => (
              <li key={i} className="flex items-center gap-xs">
                {i > 0 && <Icon name="chevron_right" className="text-[16px]" />}
                {b.href ? (
                  <Link href={b.href} className="hover:text-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange rounded-sm">
                    {b.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-cream">
                    {b.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-md">
        <div className="min-w-0">
          <h1 className="font-headline text-headline-lg-mobile md:text-headline-lg text-cream break-words">{title}</h1>
          {description && <div className="font-body text-body-lg text-cream-muted mt-xs">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-sm shrink-0">{actions}</div>}
      </div>
    </div>
  );
}

export function StatCard({ label, value, icon, hint, href, tone = 'default' }: { label: string; value: React.ReactNode; icon: string; hint?: string; href?: string; tone?: 'default' | 'attention' }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-sm">
        <span className="font-label text-label-lg text-brown-muted">{label}</span>
        <Icon name={icon} className={cn('text-headline-sm', tone === 'attention' ? 'text-orange' : 'text-burgundy')} />
      </div>
      <span className="font-headline text-headline-md text-brown tabular-nums">{value}</span>
      {hint && <span className="font-body text-label-sm text-brown-muted font-normal">{hint}</span>}
    </>
  );
  const cls = 'bg-cream text-brown rounded-xl border border-cream-border p-lg flex flex-col gap-xs shadow-sm';
  return href ? (
    <Link href={href} className={cn(cls, 'hover:border-burgundy transition-colors duration-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange')}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-md mb-md">
      <h2 className="font-title text-headline-sm text-cream">{children}</h2>
      {action}
    </div>
  );
}
