import Link from 'next/link';

export function Logo({ href = '/', size = 'md' }: { href?: string; size?: 'md' | 'sm' }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange rounded-sm px-xs py-xs shrink-0"
      aria-label="EventHub home"
    >
      <span
        className={
          size === 'md'
            ? 'inline-flex items-center justify-center w-8 h-8 rounded bg-burgundy text-cream font-display text-title-md'
            : 'inline-flex items-center justify-center w-7 h-7 rounded bg-burgundy text-cream font-display text-label-lg'
        }
      >
        E
      </span>
      <span className={size === 'md' ? 'font-title text-headline-sm text-cream tracking-tight' : 'font-title text-title-md text-cream'}>EventHub</span>
    </Link>
  );
}
