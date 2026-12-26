'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Field';

export function AuthCard({ title, description, children, footer }: { title: string; description?: React.ReactNode; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="bg-cream text-brown rounded-xl border border-cream-border p-lg md:p-xl shadow-sm">
      <h1 className="font-headline text-headline-md text-brown">{title}</h1>
      {description && <p className="font-body text-body-md text-brown-muted mt-xs">{description}</p>}
      <div className="mt-lg">{children}</div>
      {footer && <div className="mt-lg pt-md border-t border-cream-border font-body text-body-md text-brown-muted text-center">{footer}</div>}
    </div>
  );
}

export function PasswordInput({ className, ...props }: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false);
  return (
    <Input
      {...props}
      type={show ? 'text' : 'password'}
      className={className}
      endAdornment={
        <button
          type="button"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? 'Hide password' : 'Show password'}
          aria-pressed={show}
          className="inline-flex items-center justify-center w-8 h-8 rounded text-brown-muted hover:text-brown focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          <Icon name={show ? 'visibility_off' : 'visibility'} className="text-[20px] leading-none" />
        </button>
      }
    />
  );
}

/** Only allow same-origin relative redirects. */
export function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : null;
}
