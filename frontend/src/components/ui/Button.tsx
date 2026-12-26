import Link from 'next/link';
import { forwardRef } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'outline-light' | 'ghost' | 'ghost-light' | 'danger';
type Size = 'sm' | 'md';

const base =
  'inline-flex items-center justify-center gap-sm rounded font-label transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 disabled:opacity-50 disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:pointer-events-none select-none';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-orange hover:bg-orange-hover active:bg-orange-hover text-on-orange focus-visible:ring-cream',
  secondary: 'bg-burgundy hover:bg-burgundy-hover active:bg-burgundy-hover text-cream focus-visible:ring-orange',
  outline: 'border border-brown-muted text-cream hover:bg-brown-elevated focus-visible:ring-orange',
  'outline-light': 'border border-brown-muted text-brown hover:bg-cream-muted focus-visible:ring-burgundy',
  ghost: 'text-cream hover:bg-brown-elevated focus-visible:ring-orange',
  'ghost-light': 'text-brown hover:bg-cream-muted focus-visible:ring-burgundy',
  danger: 'bg-error hover:bg-[#93000A] text-on-error focus-visible:ring-orange',
};

const sizes: Record<Size, string> = {
  sm: 'px-md py-xs text-label-sm min-h-[32px]',
  md: 'px-lg py-sm text-label-lg min-h-[40px]',
};

export function buttonClass(variant: ButtonVariant = 'primary', size: Size = 'md', className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: Size;
  loading?: boolean;
  icon?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Icon name="progress_activity" className="animate-spin text-[18px]" /> : icon ? <Icon name={icon} className="text-[18px]" /> : null}
      {children}
    </button>
  );
});

interface ButtonLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  variant?: ButtonVariant;
  size?: Size;
  icon?: string;
}

export function ButtonLink({ href, variant = 'primary', size = 'md', icon, className, children, ...rest }: ButtonLinkProps) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} className="text-[18px]" />}
      {children}
    </Link>
  );
}
