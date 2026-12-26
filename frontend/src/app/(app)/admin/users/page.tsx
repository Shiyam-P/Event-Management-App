'use client';

import Link from 'next/link';
import { useState } from 'react';
import { api, errorMessage, qs } from '@/lib/api';
import { useApi, useDebounced, useFormErrors } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, fmtDateTime, humanize, money } from '@/lib/format';
import type { Paginated, Role } from '@/lib/types';
import { PageHeader } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { StatusBadge, Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { FormAlert, Input, Select } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Pagination } from '@/components/ui/Navigation';
import { DefinitionList } from '@/components/ui/Card';
import { EmptyState, ErrorState, ListSkeleton, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: Role;
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED';
  createdAt: string;
  lastLoginAt: string | null;
  bookings: number;
  assignedEvents: number;
}

interface UserDetail extends Omit<UserRow, 'bookings' | 'assignedEvents'> {
  vendorProfile: { id: string; businessName: string; verificationStatus: string } | null;
  customerEvents: { id: string; title: string; status: string; startAt: string }[];
  customerBookings: { id: string; reference: string; status: string; totalAmount: number }[];
  coordinatedEvents: { id: string; title: string; status: string; startAt: string }[];
}

function CreateStaffModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const blank = { fullName: '', email: '', phone: '', role: 'COORDINATOR', password: '' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    setBusy(true);
    try {
      await api.post('/admin/users', { ...f, phone: f.phone.trim() || undefined });
      toast(`${humanize(f.role)} account created.`, 'success');
      setF(blank);
      onDone();
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => !busy && onClose()} title="Create staff account" description="Coordinators manage events and vendor matching. Admins have full platform access.">
      <form id="create-staff" onSubmit={submit} className="flex flex-col gap-md" noValidate>
        <FormAlert message={errors.general} />
        <Select label="Role" value={f.role} onChange={set('role')}>
          <option value="COORDINATOR">Platform Coordinator</option>
          <option value="ADMIN">Admin</option>
        </Select>
        <Input label="Full name" required value={f.fullName} onChange={set('fullName')} error={errors.fields.fullName} autoComplete="off" />
        <Input label="Email" type="email" required value={f.email} onChange={set('email')} error={errors.fields.email} autoComplete="off" />
        <Input label="Phone" type="tel" value={f.phone} onChange={set('phone')} error={errors.fields.phone} />
        <Input label="Temporary password" type="password" required minLength={8} value={f.password} onChange={set('password')} error={errors.fields.password} hint="At least 8 characters. Share it securely; they can change it from their profile." autoComplete="new-password" />
        <div className="flex justify-end gap-sm pt-sm">
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            Create Account
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function UserDetailModal({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { data, error, loading, reload } = useApi<{ user: UserDetail }>(`/admin/users/${userId}`);
  const [contact, setContact] = useState<{ email: string; phone: string | null } | null>(null);
  const [revealErr, setRevealErr] = useState<string | null>(null);
  const u = data?.user;

  const reveal = async () => {
    setRevealErr(null);
    try {
      setContact(await api.get<{ email: string; phone: string | null }>(`/admin/users/${userId}/contact`));
    } catch (err) {
      setRevealErr(errorMessage(err));
    }
  };

  return (
    <Modal open onClose={onClose} title={u?.fullName ?? 'User'} size="lg">
      {loading ? (
        <PageLoader />
      ) : error || !u ? (
        <ErrorState error={error} onRetry={reload} />
      ) : (
        <div className="flex flex-col gap-lg">
          <DefinitionList
            items={[
              { label: 'Role', value: humanize(u.role) },
              { label: 'Status', value: <StatusBadge status={u.status} /> },
              { label: 'Email', value: contact?.email ?? u.email },
              { label: 'Phone', value: (contact ? contact.phone : u.phone) ?? '—' },
              { label: 'Joined', value: fmtDate(u.createdAt) },
              { label: 'Last login', value: u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Never' },
            ]}
          />
          {!contact && (
            <div className="flex flex-col gap-xs">
              <Button size="sm" variant="outline-light" icon="visibility" onClick={reveal} className="self-start">
                Reveal contact details
              </Button>
              <p className="font-body text-label-sm text-brown-muted">Revealing personal data is recorded in the audit log.</p>
              <FormAlert message={revealErr} />
            </div>
          )}
          {u.vendorProfile && (
            <p className="font-body text-body-md">
              Vendor profile:{' '}
              <Link href={`/admin/vendors/${u.vendorProfile.id}`} className="text-burgundy hover:underline">
                {u.vendorProfile.businessName}
              </Link>{' '}
              <StatusBadge status={u.vendorProfile.verificationStatus} />
            </p>
          )}
          {[
            { title: 'Events', items: u.customerEvents.map((e) => ({ id: e.id, href: `/admin/events/${e.id}`, label: e.title, meta: fmtDate(e.startAt), status: e.status })) },
            { title: 'Coordinated events', items: u.coordinatedEvents.map((e) => ({ id: e.id, href: `/admin/events/${e.id}`, label: e.title, meta: fmtDate(e.startAt), status: e.status })) },
            { title: 'Bookings', items: u.customerBookings.map((b) => ({ id: b.id, href: `/admin/bookings/${b.id}`, label: b.reference, meta: money(b.totalAmount), status: b.status })) },
          ]
            .filter((s) => s.items.length)
            .map((s) => (
              <section key={s.title}>
                <h3 className="font-label text-label-lg text-brown mb-xs">{s.title}</h3>
                <ul className="divide-y divide-cream-border">
                  {s.items.map((i) => (
                    <li key={i.id}>
                      <Link href={i.href} className="py-xs flex items-center justify-between gap-sm hover:text-burgundy">
                        <span className="font-body text-body-md">
                          {i.label} <span className="text-brown-muted">· {i.meta}</span>
                        </span>
                        <StatusBadge status={i.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
    </Modal>
  );
}

export default function AdminUsersPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const dq = useDebounced(q);
  const { data, error, loading, reload } = useApi<{ users: UserRow[]; meta: Paginated }>(`/admin/users${qs({ q: dq, role, status, page, limit: 15 })}`);
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const [acting, setActing] = useState<{ user: UserRow; action: 'suspend' | 'activate' | 'delete' } | null>(null);

  return (
    <>
      <PageHeader
        title="Users & Roles"
        description="Contact details are masked by default. Revealing them is audited."
        actions={
          <Button icon="person_add" onClick={() => setCreating(true)}>
            Create Staff Account
          </Button>
        }
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-md mb-lg">
        <Input icon="search" type="search" aria-label="Search users" placeholder="Search name or email" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        <Select aria-label="Filter by role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}>
          <option value="">All roles</option>
          <option value="CUSTOMER">Customers</option>
          <option value="VENDOR">Vendors</option>
          <option value="COORDINATOR">Coordinators</option>
          <option value="ADMIN">Admins</option>
        </Select>
        <Select aria-label="Filter by status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Active & suspended</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="DELETED">Deleted</option>
        </Select>
      </div>
      {loading && !data ? (
        <ListSkeleton />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data?.users.length ? (
        <EmptyState icon="group_off" title="No users found" description="Try a different search or filter." />
      ) : (
        <>
          <DataTable
            caption="Users"
            rows={data.users}
            rowKey={(u) => u.id}
            columns={[
              {
                key: 'name',
                header: 'User',
                render: (u) => (
                  <button type="button" onClick={() => setViewing(u.id)} className="text-left hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy rounded-sm">
                    <span className="block font-label text-label-lg">{u.fullName}</span>
                    <span className="block font-body text-label-sm text-brown-muted">{u.email}</span>
                  </button>
                ),
              },
              { key: 'role', header: 'Role', render: (u) => <Badge tone={u.role === 'ADMIN' ? 'brand' : 'neutral'}>{humanize(u.role)}</Badge> },
              { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
              { key: 'activity', header: 'Activity', hideOnMobile: true, render: (u) => (u.role === 'COORDINATOR' ? `${u.assignedEvents} events` : u.role === 'ADMIN' ? '—' : `${u.bookings} bookings`) },
              { key: 'login', header: 'Last login', hideOnMobile: true, render: (u) => (u.lastLoginAt ? fmtDate(u.lastLoginAt) : 'Never') },
            ]}
            actions={(u) =>
              u.id === me?.id || u.status === 'DELETED' ? (
                <span className="font-body text-label-sm text-brown-muted">{u.id === me?.id ? 'You' : ''}</span>
              ) : (
                <div className="flex justify-end gap-xs">
                  <Button size="sm" variant="ghost-light" onClick={() => setActing({ user: u, action: u.status === 'ACTIVE' ? 'suspend' : 'activate' })}>
                    {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                  </Button>
                  <Button size="sm" variant="ghost-light" className="text-error" onClick={() => setActing({ user: u, action: 'delete' })} aria-label={`Delete ${u.fullName}`}>
                    Delete
                  </Button>
                </div>
              )
            }
          />
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
      <CreateStaffModal open={creating} onClose={() => setCreating(false)} onDone={reload} />
      {viewing && <UserDetailModal userId={viewing} onClose={() => setViewing(null)} />}
      <ConfirmDialog
        open={!!acting}
        onClose={() => setActing(null)}
        title={acting ? `${humanize(acting.action)} ${acting.user.fullName}?` : ''}
        description={
          acting?.action === 'suspend'
            ? 'They will be signed out everywhere and cannot log in until reactivated.'
            : acting?.action === 'activate'
              ? 'They will be able to sign in again.'
              : 'Personal data is anonymised and all sessions are revoked. Bookings and records are retained for compliance. This cannot be undone.'
        }
        confirmLabel={acting ? humanize(acting.action) : ''}
        tone={acting?.action === 'activate' ? 'primary' : 'danger'}
        reason={acting?.action === 'suspend' ? { label: 'Reason', required: false } : undefined}
        onConfirm={async (reason) => {
          const a = acting!;
          if (a.action === 'delete') await api.delete(`/admin/users/${a.user.id}`);
          else await api.patch(`/admin/users/${a.user.id}/status`, { status: a.action === 'suspend' ? 'SUSPENDED' : 'ACTIVE', reason: reason || undefined });
          toast(`${a.user.fullName} ${a.action === 'delete' ? 'deleted' : a.action === 'suspend' ? 'suspended' : 'reactivated'}.`, 'success');
          reload();
        }}
      />
    </>
  );
}
