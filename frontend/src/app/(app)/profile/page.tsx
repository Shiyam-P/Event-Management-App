'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useApi, useFormErrors } from '@/lib/hooks';
import { fmtDate, fmtDateTime, humanize } from '@/lib/format';
import type { User } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Checkbox, FormAlert, Input } from '@/components/ui/Field';
import { ImageUpload } from '@/components/ui/Inputs';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { ListSkeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { PasswordInput } from '@/components/domain/AuthCard';

function PersonalInfo({ user }: { user: User }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [form, setForm] = useState({ fullName: user.fullName, phone: user.phone ?? '', avatarUrl: user.avatarUrl });
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const dirty = form.fullName !== user.fullName || form.phone !== (user.phone ?? '') || form.avatarUrl !== user.avatarUrl;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const f: Record<string, string> = {};
    if (form.fullName.trim().length < 2) f.fullName = 'Full name is required';
    if (form.phone && !/^\+?[0-9 ()-]{7,20}$/.test(form.phone.trim())) f.phone = 'Enter a valid phone number';
    if (Object.keys(f).length) return errors.setFields(f);
    setBusy(true);
    try {
      const { user: u } = await api.patch<{ user: User }>('/users/me', { fullName: form.fullName.trim(), ...(form.phone ? { phone: form.phone.trim() } : {}), avatarUrl: form.avatarUrl });
      setUser(u);
      toast('Profile updated.', 'success');
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg">
      <CardHeader title="Personal information" description="Your name is shown to coordinators and vendors you work with." />
      <form onSubmit={save} className="grid grid-cols-1 md:grid-cols-3 gap-lg mt-lg">
        <div className="md:col-span-1">
          <ImageUpload label="Profile photo" aspect="aspect-square" value={form.avatarUrl} onChange={(url) => setForm((f) => ({ ...f, avatarUrl: url }))} />
        </div>
        <div className="md:col-span-2 flex flex-col gap-md">
          <FormAlert message={errors.general} />
          <Input label="Full name" required value={form.fullName} onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))} error={errors.fields.fullName} />
          <Input label="Email" value={user.email} disabled hint="Contact support to change your email address" />
          <Input label="Phone" type="tel" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} error={errors.fields.phone} />
          <div className="flex flex-wrap items-center gap-sm">
            <Badge tone="brand" icon="badge">
              {humanize(user.role)}
            </Badge>
            <span className="font-body text-label-sm text-brown-muted">Member since {fmtDate(user.createdAt)}</span>
          </div>
          <Button type="submit" loading={busy} disabled={!dirty} className="self-start">
            Save Changes
          </Button>
        </div>
      </form>
    </Card>
  );
}

function Security() {
  const toast = useToast();
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    const f: Record<string, string> = {};
    if (!form.currentPassword) f.currentPassword = 'Current password is required';
    if (form.newPassword.length < 8 || !/[A-Za-z]/.test(form.newPassword) || !/[0-9]/.test(form.newPassword)) f.newPassword = 'At least 8 characters with a letter and a number';
    if (form.confirmPassword !== form.newPassword) f.confirmPassword = 'Passwords do not match';
    if (Object.keys(f).length) return errors.setFields(f);
    setBusy(true);
    try {
      await api.patch('/auth/password', form);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast('Password changed. Other devices have been signed out.', 'success');
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg">
      <CardHeader title="Password" description="Changing your password signs you out of all other devices." />
      <form onSubmit={save} className="flex flex-col gap-md mt-lg max-w-md">
        <FormAlert message={errors.general} />
        <PasswordInput label="Current password" autoComplete="current-password" value={form.currentPassword} onChange={set('currentPassword')} error={errors.fields.currentPassword} />
        <PasswordInput label="New password" autoComplete="new-password" hint="At least 8 characters with a letter and a number" value={form.newPassword} onChange={set('newPassword')} error={errors.fields.newPassword} />
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={form.confirmPassword} onChange={set('confirmPassword')} error={errors.fields.confirmPassword} />
        <Button type="submit" loading={busy} className="self-start">
          Update Password
        </Button>
      </form>
    </Card>
  );
}

interface Session {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: string;
  lastUsedAt: string;
  current: boolean;
}

function describeAgent(ua: string | null) {
  if (!ua) return 'Unknown device';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return `${browser}${os ? ` on ${os}` : ''}`;
}

function Sessions() {
  const toast = useToast();
  const { data, loading, reload } = useApi<{ sessions: Session[] }>('/auth/sessions');
  const [confirmAll, setConfirmAll] = useState(false);

  const revoke = async (id: string) => {
    try {
      await api.delete(`/auth/sessions/${id}`);
      toast('Device signed out.', 'success');
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  const others = data?.sessions.filter((s) => !s.current).length ?? 0;
  return (
    <Card className="p-lg">
      <CardHeader
        title="Active sessions"
        description="Devices currently signed in to your account."
        action={
          others > 0 ? (
            <Button variant="outline-light" size="sm" onClick={() => setConfirmAll(true)}>
              Sign out other devices
            </Button>
          ) : undefined
        }
      />
      <div className="mt-lg">
        {loading ? (
          <ListSkeleton rows={2} />
        ) : (
          <ul className="divide-y divide-cream-border">
            {data?.sessions.map((s) => (
              <li key={s.id} className="py-sm flex items-center justify-between gap-md">
                <div className="flex items-center gap-sm">
                  <Icon name={/Mobile|Android|iPhone/.test(s.userAgent ?? '') ? 'smartphone' : 'computer'} className="text-brown-muted" />
                  <div>
                    <p className="font-label text-label-lg text-brown">
                      {describeAgent(s.userAgent)} {s.current && <Badge tone="success">This device</Badge>}
                    </p>
                    <p className="font-body text-label-sm text-brown-muted">
                      Last active {fmtDateTime(s.lastUsedAt)}
                      {s.ip ? ` · ${s.ip}` : ''}
                    </p>
                  </div>
                </div>
                {!s.current && (
                  <Button variant="ghost-light" size="sm" onClick={() => revoke(s.id)}>
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title="Sign out other devices?"
        description="Every other device will need to log in again."
        confirmLabel="Sign Out Others"
        onConfirm={async () => {
          await api.post('/auth/logout-others');
          toast('Other devices signed out.', 'success');
          reload();
        }}
      />
    </Card>
  );
}

function Preferences({ user }: { user: User }) {
  const { setUser } = useAuth();
  const toast = useToast();
  const [prefs, setPrefs] = useState({ notifyEmail: user.notifyEmail, notifyInApp: user.notifyInApp, marketingConsent: user.marketingConsent });

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs({ notifyEmail: user.notifyEmail, notifyInApp: user.notifyInApp, marketingConsent: user.marketingConsent });
  }, [user]);

  const toggle = async (k: keyof typeof prefs) => {
    const next = { ...prefs, [k]: !prefs[k] };
    setPrefs(next);
    try {
      const { user: u } = await api.patch<{ user: User }>('/users/me', { [k]: next[k] });
      setUser(u);
      toast('Preferences saved.', 'success');
    } catch (err) {
      setPrefs(prefs);
      toast(errorMessage(err), 'error');
    }
  };

  return (
    <Card className="p-lg">
      <CardHeader title="Notifications & privacy" />
      <div className="flex flex-col gap-md mt-lg">
        <Checkbox checked={prefs.notifyInApp} onChange={() => toggle('notifyInApp')} label="In-app notifications for quotations, bookings, payments and messages" />
        <Checkbox checked={prefs.notifyEmail} onChange={() => toggle('notifyEmail')} label="Email me important booking and payment updates" />
        <Checkbox checked={prefs.marketingConsent} onChange={() => toggle('marketingConsent')} label="Send me occasional offers and planning tips" />
      </div>
    </Card>
  );
}

function DangerZone() {
  const router = useRouter();
  const { logout, setUser } = useAuth();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  const remove = async () => {
    errors.reset();
    if (!password) return errors.setFields({ password: 'Password is required' });
    setBusy(true);
    try {
      await api.delete('/users/me', { password });
      setUser(null);
      router.replace('/');
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <Card className="p-lg">
      <CardHeader title="Account" />
      <div className="flex flex-col sm:flex-row gap-sm mt-lg">
        <Button variant="outline-light" icon="logout" onClick={() => setLogoutOpen(true)}>
          Log out
        </Button>
        <Button variant="ghost-light" icon="delete_forever" className="text-error" onClick={() => setDeleteOpen(true)}>
          Delete account
        </Button>
      </div>
      <ConfirmDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title="Log out?"
        description="You'll need to log in again to manage your events and bookings."
        confirmLabel="Log Out"
        onConfirm={async () => {
          await logout();
          router.replace('/login');
        }}
      />
      <Modal
        open={deleteOpen}
        onClose={busy ? () => undefined : () => setDeleteOpen(false)}
        title="Delete your account?"
        size="sm"
        footer={
          <>
            <Button variant="outline-light" onClick={() => setDeleteOpen(false)} disabled={busy}>
              Keep account
            </Button>
            <Button variant="danger" onClick={remove} loading={busy}>
              Delete Account
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-md">
          <p className="font-body text-body-md text-brown-muted">
            Your personal details will be removed and you&apos;ll be signed out everywhere. Booking and payment records are retained for legal and accounting purposes. You can&apos;t delete your account while you have confirmed or in-progress bookings.
          </p>
          <FormAlert message={errors.general} />
          <PasswordInput label="Confirm with your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.fields.password} />
        </div>
      </Modal>
    </Card>
  );
}

export default function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <>
      <PageHeader title={user.role === 'VENDOR' ? 'Settings' : 'Profile'} description="Manage your personal details, security and preferences." />
      <div className="flex flex-col gap-lg max-w-4xl">
        <PersonalInfo key={user.id} user={user} />
        <Security />
        <Sessions />
        <Preferences user={user} />
        <DangerZone />
      </div>
    </>
  );
}
