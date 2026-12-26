import { cn } from '@/lib/cn';

export function Card({ className, children, as: Tag = 'div', ...rest }: React.HTMLAttributes<HTMLElement> & { as?: 'div' | 'section' | 'article' }) {
  return (
    <Tag className={cn('bg-cream text-brown rounded-xl border border-cream-border shadow-sm', className)} {...rest}>
      {children}
    </Tag>
  );
}

export function DarkCard({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn('bg-brown-elevated text-cream rounded-xl border border-brown-muted', className)}>{children}</div>;
}

export function CardHeader({ title, description, action, className }: { title: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-start justify-between gap-md', className)}>
      <div>
        <h2 className="font-title text-headline-sm text-brown">{title}</h2>
        {description && <p className="font-body text-body-md text-brown-muted mt-xs">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function DefinitionList({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <dl className={cn('grid grid-cols-1 sm:grid-cols-2 gap-x-lg gap-y-md', className)}>
      {items.map((i) => (
        <div key={i.label}>
          <dt className="font-label text-label-sm text-brown-muted">{i.label}</dt>
          <dd className="font-body text-body-md text-brown mt-xs break-words">{i.value}</dd>
        </div>
      ))}
    </dl>
  );
}
