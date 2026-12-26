'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { useFormErrors } from '@/lib/hooks';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input } from '@/components/ui/Field';
import { PageLoader } from '@/components/ui/States';
import { AuthCard, PasswordInput, safeNext } from '@/components/domain/AuthCard';

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { user, loading, login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  useEffect(() => {
    if (!loading && user) router.replace(next ?? ROLE_HOME[user.role]);
  }, [loading, user, next, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const fields: Record<string, string> = {};
    if (!email.trim()) fields.email = 'Email is required';
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) fields.email = 'Enter a valid email address';
    if (!password) fields.password = 'Password is required';
    if (Object.keys(fields).length) return errors.setFields(fields);
    setBusy(true);
    try {
      const u = await login(email.trim(), password);
      router.replace(next ?? ROLE_HOME[u.role]);
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  if (loading || user) return <PageLoader />;

  return (
    <AuthCard
      title="Welcome back"
      description="Log in to manage your events, quotations and bookings."
      footer={
        <>
          New to EventHub?{' '}
          <Link href={`/register${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-label text-burgundy hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <Input label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.fields.email} required />
        <PasswordInput label="Password" autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.fields.password} required />
        <div className="flex justify-end -mt-xs">
          <Link href="/forgot-password" className="font-label text-label-sm text-burgundy hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" loading={busy} className="w-full">
          Log In
        </Button>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <LoginForm />
    </Suspense>
  );
}
