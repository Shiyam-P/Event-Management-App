import { forwardRef, useId } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

export const inputClass = (error?: string | null, extra?: string) =>
  cn(
    'w-full rounded border bg-cream-surface px-md py-sm font-body text-body-md text-brown placeholder:text-brown-muted focus:outline-none focus:ring-2 disabled:bg-cream-muted disabled:cursor-not-allowed',
    error ? 'border-error focus:border-error focus:ring-error' : 'border-cream-border focus:border-burgundy focus:ring-burgundy',
    extra,
  );

interface FieldShellProps {
  label?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  id: string;
  children: React.ReactNode;
  className?: string;
}

export function FieldShell({ label, hint, error, required, id, children, className }: FieldShellProps) {
  return (
    <div className={cn('flex flex-col gap-xs w-full', className)}>
      {label && (
        <label htmlFor={id} className="font-label text-label-lg text-brown">
          {label}
          {required && <span className="text-error" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="flex items-center gap-xs font-body text-label-sm text-error">
          <Icon name="error" className="text-[14px]" />
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="font-body text-label-sm text-brown-muted font-normal">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  icon?: string;
  endAdornment?: React.ReactNode;
  wrapperClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, icon, endAdornment, id, className, wrapperClassName, required, ...rest },
  ref,
) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
      <div className="relative flex items-center">
        {icon && <Icon name={icon} className="absolute left-md text-brown-muted pointer-events-none" />}
        <input
          ref={ref}
          id={fieldId}
          required={required}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
          className={inputClass(error, cn(!!icon && 'pl-2xl', !!endAdornment && 'pr-2xl', className))}
          {...rest}
        />
        {endAdornment && <div className="absolute right-xs top-1/2 -translate-y-1/2 flex items-center">{endAdornment}</div>}
      </div>
    </FieldShell>
  );
});

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  wrapperClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, id, className, wrapperClassName, required, children, ...rest },
  ref,
) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
      <select
        ref={ref}
        id={fieldId}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        className={inputClass(error, className)}
        {...rest}
      >
        {children}
      </select>
    </FieldShell>
  );
});

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string | null;
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { label, hint, error, id, className, wrapperClassName, required, rows = 4, ...rest },
  ref,
) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <FieldShell label={label} hint={hint} error={error} required={required} id={fieldId} className={wrapperClassName}>
      <textarea
        ref={ref}
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={inputClass(error, cn('resize-y', className))}
        {...rest}
      />
    </FieldShell>
  );
});

interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode;
  error?: string | null;
}

export function Checkbox({ label, error, id, className, ...rest }: CheckboxProps) {
  const auto = useId();
  const fieldId = id ?? auto;
  return (
    <div className={cn('flex flex-col gap-xs', className)}>
      <label htmlFor={fieldId} className="inline-flex items-start gap-sm cursor-pointer font-body text-body-md text-brown">
        <input
          id={fieldId}
          type="checkbox"
          aria-invalid={!!error || undefined}
          className="mt-[2px] h-4 w-4 rounded-sm border-brown-muted text-burgundy focus:ring-burgundy"
          {...rest}
        />
        <span>{label}</span>
      </label>
      {error && (
        <p role="alert" className="flex items-center gap-xs font-body text-label-sm text-error">
          <Icon name="error" className="text-[14px]" />
          {error}
        </p>
      )}
    </div>
  );
}

export function FormAlert({ message, tone = 'error' }: { message?: string | null; tone?: 'error' | 'success' | 'info' | 'warning' }) {
  if (!message) return null;
  const styles = {
    error: 'bg-error-surface text-error border-error/30',
    success: 'bg-success-surface text-success border-success/30',
    info: 'bg-info-surface text-info border-info/30',
    warning: 'bg-warning-surface text-warning border-warning/30',
  }[tone];
  const icon = { error: 'error', success: 'check_circle', info: 'info', warning: 'warning' }[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('flex items-start gap-sm rounded border px-md py-sm font-body text-body-md', styles)}>
      <Icon name={icon} className="text-[18px] mt-[1px] shrink-0" />
      <span>{message}</span>
    </div>
  );
}
