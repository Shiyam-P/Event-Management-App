import { cn } from '@/lib/cn';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  className?: string;
  /** Hidden in the stacked mobile card layout. */
  hideOnMobile?: boolean;
}

/** Table on desktop, readable stacked cards on small screens. */
export function DataTable<T>({ columns, rows, rowKey, caption, actions }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; caption: string; actions?: (r: T) => React.ReactNode }) {
  return (
    <div className="bg-cream text-brown rounded-xl border border-cream-border overflow-hidden">
      <table className="hidden md:table w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-cream-muted/60 border-b border-cream-border">
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn('px-md py-sm font-label text-label-sm text-brown-muted uppercase tracking-wide', c.className)}>
                {c.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className="px-md py-sm font-label text-label-sm text-brown-muted text-right">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-cream-border last:border-0 hover:bg-cream-surface transition-colors duration-state-change">
              {columns.map((c) => (
                <td key={c.key} className={cn('px-md py-sm font-body text-body-md align-middle', c.className)}>
                  {c.render(r)}
                </td>
              ))}
              {actions && <td className="px-md py-sm text-right whitespace-nowrap">{actions(r)}</td>}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="md:hidden divide-y divide-cream-border" aria-label={caption}>
        {rows.map((r) => (
          <li key={rowKey(r)} className="p-md flex flex-col gap-sm">
            {columns
              .filter((c) => !c.hideOnMobile)
              .map((c) => (
                <div key={c.key} className="flex items-start justify-between gap-md">
                  <span className="font-label text-label-sm text-brown-muted">{c.header}</span>
                  <span className="font-body text-body-md text-right">{c.render(r)}</span>
                </div>
              ))}
            {actions && <div className="flex flex-wrap justify-end gap-sm pt-xs">{actions(r)}</div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
