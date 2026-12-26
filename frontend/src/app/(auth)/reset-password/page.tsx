'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { api } from '@/lib/api';
import { useFormErrors } from '@/lib/hooks';
import { Button, ButtonLink } from '@/components/ui/Button';
import { FormAlert } from '@/components/ui/Field';
import { PageLoader } from '@/components/ui/States';
import { AuthCard, PasswordInput } from '@/components/domain/AuthCard';

function ResetForm() {
  const token = useSearchParams().get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const errors = useFormErrors();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const f: Record<string, string> = {};
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) f.password = 'At least 8 characters with a letter and a number';
    if (confirmPassword !== password) f.confirmPassword = 'Passwords do not match';
    if (Object.keys(f).length) return errors.setFields(f);
    setBusy(true);
    try {
      await api.post('/auth/reset-password', { token, password, confirmPassword });
      setDone(true);
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  if (!token)
    return (
      <AuthCard title="Invalid reset link" description="This link is missing its token. Please request a new reset link.">
        <ButtonLink href="/forgot-password" className="w-full">
          Request New Link
        </ButtonLink>
      </AuthCard>
    );

  return (
    <AuthCard
      title="Choose a new password"
      description="For your security, you'll be signed out of all other devices."
      footer={
        <Link href="/login" className="font-label text-burgundy hover:underline">
          Back to log in
        </Link>
      }
    >
      {done ? (
        <div className="flex flex-col gap-md">
          <FormAlert tone="success" message="Your password has been updated. You can now log in with your new password." />
          <ButtonLink href="/login" className="w-full">
            Log In
          </ButtonLink>
        </div>
      ) : (
        <form onSubmit={submit} noValidate className="flex flex-col gap-md">
          <FormAlert message={errors.general} />
          <PasswordInput label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.fields.password} required />
          <PasswordInput label="Confirm new password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirm(e.target.value)} error={errors.fields.confirmPassword} required />
          <Button type="submit" loading={busy} className="w-full">
            Update Password
          </Button>
        </form>
      )}
    </AuthCard>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <ResetForm />
    </Suspense>
  );
}
