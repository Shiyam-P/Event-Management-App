'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { ROLE_HOME, useAuth } from '@/lib/auth';
import { useFormErrors } from '@/lib/hooks';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormAlert, Input } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { PageLoader } from '@/components/ui/States';
import { AuthCard, PasswordInput, safeNext } from '@/components/domain/AuthCard';

type Role = 'CUSTOMER' | 'VENDOR';

function validate(f: Record<string, string>, role: Role, terms: boolean) {
  const e: Record<string, string> = {};
  if (f.fullName.trim().length < 2) e.fullName = 'Full name is required';
  if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!/^\+?[0-9 ()-]{7,20}$/.test(f.phone.trim())) e.phone = 'Enter a valid phone number';
  if (role === 'VENDOR' && f.businessName.trim().length < 2) e.businessName = 'Business name is required for vendor accounts';
  if (f.password.length < 8) e.password = 'Password must contain at least 8 characters';
  else if (!/[A-Za-z]/.test(f.password) || !/[0-9]/.test(f.password)) e.password = 'Password must include a letter and a number';
  if (f.confirmPassword !== f.password) e.confirmPassword = 'Passwords do not match';
  if (!terms) e.acceptTerms = 'You must accept the terms to continue';
  return e;
}

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const { user, loading, register } = useAuth();
  const [role, setRole] = useState<Role>(params.get('role') === 'VENDOR' ? 'VENDOR' : 'CUSTOMER');
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', businessName: '', password: '', confirmPassword: '' });
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  useEffect(() => {
    if (!loading && user) router.replace(ROLE_HOME[user.role]);
  }, [loading, user, router]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const v = validate(form, role, terms);
    if (Object.keys(v).length) {
      errors.setFields(v);
      errors.setGeneral('Please fix the highlighted fields.');
      return;
    }
    setBusy(true);
    try {
      const u = await register({ ...form, role, businessName: role === 'VENDOR' ? form.businessName : undefined, acceptTerms: true });
      router.replace(u.role === 'VENDOR' ? '/vendor/onboarding' : (next ?? ROLE_HOME[u.role]));
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  if (loading || user) return <PageLoader />;

  return (
    <AuthCard
      title="Create your account"
      description="One account to plan events or offer your services."
      footer={
        <>
          Already have an account?{' '}
          <Link href={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-label text-burgundy hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-md">
        <fieldset>
          <legend className="font-label text-label-lg text-brown mb-xs">I want to</legend>
          <div className="grid grid-cols-2 gap-sm" role="radiogroup">
            {(
              [
                ['CUSTOMER', 'Plan an event', 'celebration'],
                ['VENDOR', 'Offer services', 'storefront'],
              ] as const
            ).map(([value, label, icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={role === value}
                onClick={() => setRole(value)}
                className={cn(
                  'flex items-center gap-sm p-md rounded-lg border text-left font-label text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy',
                  role === value ? 'border-burgundy bg-burgundy-tint text-burgundy' : 'border-cream-border text-brown hover:border-brown-muted',
                )}
              >
                <Icon name={icon} />
                {label}
              </button>
            ))}
          </div>
        </fieldset>
        <FormAlert message={errors.general} />
        <Input label="Full name" autoComplete="name" value={form.fullName} onChange={set('fullName')} error={errors.fields.fullName} required />
        {role === 'VENDOR' && (
          <Input label="Business name" autoComplete="organization" value={form.businessName} onChange={set('businessName')} error={errors.fields.businessName} required />
        )}
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.fields.email} required />
        <Input label="Phone number" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={form.phone} onChange={set('phone')} error={errors.fields.phone} required />
        <PasswordInput
          label="Password"
          autoComplete="new-password"
          hint="At least 8 characters with a letter and a number"
          value={form.password}
          onChange={set('password')}
          error={errors.fields.password}
          required
        />
        <PasswordInput label="Confirm password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.fields.confirmPassword} required />
        <Checkbox
          checked={terms}
          onChange={(e) => setTerms(e.target.checked)}
          error={errors.fields.acceptTerms}
          label={
            <>
              I agree to the EventHub{' '}
              <Link href="/terms" className="text-burgundy hover:underline">
                Terms of Service
              </Link>{' '}
              and{' '}
              <Link href="/privacy" className="text-burgundy hover:underline">
                Privacy Policy
              </Link>
              .
            </>
          }
        />
        <Button type="submit" loading={busy} className="w-full">
          {role === 'VENDOR' ? 'Create Vendor Account' : 'Create Account'}
        </Button>
      </form>
    </AuthCard>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <RegisterForm />
    </Suspense>
  );
}
