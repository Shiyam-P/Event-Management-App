import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import { Button, ButtonLink } from './Button';
import type { ApiError } from '@/lib/api';

export function EmptyState({
  icon = 'inbox',
  title,
  description,
  action,
  className,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: { label: string; href?: string; onClick?: () => void };
  className?: string;
}) {
  return (
    <div className={cn('bg-cream text-brown rounded-xl border border-cream-border p-xl md:p-2xl text-center flex flex-col items-center gap-md', className)}>
      <Icon name={icon} className="text-headline-lg text-brown-muted" />
      <h3 className="font-title text-headline-sm text-brown">{title}</h3>
      {description && <p className="font-body text-body-md text-brown-muted max-w-md mx-auto">{description}</p>}
      {action &&
        (action.href ? (
          <ButtonLink href={action.href} variant="secondary">
            {action.label}
          </ButtonLink>
        ) : (
          <Button variant="secondary" onClick={action.onClick}>
            {action.label}
          </Button>
        ))}
    </div>
  );
}

export function ErrorState({ error, onRetry, title, className }: { error?: ApiError | null; onRetry?: () => void; title?: string; className?: string }) {
  const network = error?.code === 'NETWORK';
  const notFound = error?.status === 404;
  return (
    <div role="alert" className={cn('bg-cream text-brown rounded-xl border border-error p-xl md:p-2xl text-center flex flex-col items-center gap-md', className)}>
      <Icon name={network ? 'cloud_off' : notFound ? 'search_off' : 'error'} className="text-headline-lg text-error" />
      <h3 className="font-title text-headline-sm text-brown">{title ?? (network ? 'Unable to connect' : notFound ? 'Not found' : 'Something went wrong')}</h3>
      <p className="font-body text-body-md text-brown-muted max-w-md mx-auto">
        {network ? 'Please check your internet connection.' : (error?.message ?? 'We couldn’t load this right now. Please try again.')}
      </p>
      {onRetry && !notFound && (
        <Button variant="primary" onClick={onRetry} icon="refresh">
          Try Again
        </Button>
      )}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('rounded bg-cream-muted animate-pulse', className)} />;
}

export function CardSkeletonGrid({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-lg" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-cream rounded-xl border border-cream-border overflow-hidden p-lg flex flex-col gap-md">
          <Skeleton className="aspect-video w-full" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="bg-cream rounded-xl border border-cream-border p-lg flex flex-col gap-md" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-md">
          <Skeleton className="h-10 w-10 shrink-0" />
          <div className="flex-1 flex flex-col gap-sm">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StatSkeletonRow({ count = 4 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-md" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="bg-cream rounded-xl border border-cream-border p-lg flex flex-col gap-sm">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

export function PageLoader() {
  return (
    <div className="flex items-center justify-center py-3xl" aria-busy="true" aria-label="Loading">
      <Icon name="progress_activity" className="animate-spin text-headline-lg text-cream-muted" />
    </div>
  );
}
