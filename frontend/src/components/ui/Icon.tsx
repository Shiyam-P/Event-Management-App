import { cn } from '@/lib/cn';

export function Icon({ name, className, filled }: { name: string; className?: string; filled?: boolean }) {
  return (
    <span className={cn('material-symbols-outlined', filled && 'filled', className)} aria-hidden="true">
      {name}
    </span>
  );
}
