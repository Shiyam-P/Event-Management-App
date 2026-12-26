'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useFormErrors } from '@/lib/hooks';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input } from '@/components/ui/Field';
import { AuthCard } from '@/components/domain/AuthCard';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ message: string; devResetUrl?: string } | null>(null);
  const errors = useFormErrors();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return errors.setFields({ email: 'Enter a valid email address' });
    setBusy(true);
    try {
      setSent(await api.post<{ message: string; devResetUrl?: string }>('/auth/forgot-password', { email: email.trim() }));
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      title="Reset your password"
      description="Enter the email you registered with and we'll send you a reset link."
      footer={
        <Link href="/login" className="font-label text-burgundy hover:underline">
          Back to log in
        </Link>
      }
    >
      {sent ? (
        <div className="flex flex-col gap-md">
          <FormAlert tone="success" message={sent.message} />
          {sent.devResetUrl && (
            <div className="rounded-lg bg-cream-muted p-md font-body text-body-md">
              <p className="font-label text-label-sm text-brown">Development mode: no email provider is configured.</p>
              <a href={sent.devResetUrl} className="text-burgundy hover:underline break-all">
                Open reset link
              </a>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-md">
          <FormAlert message={errors.general} />
          <Input label="Email" type="email" autoComplete="email" icon="mail" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.fields.email} required />
          <Button type="submit" loading={busy} className="w-full">
            Send Reset Link
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
