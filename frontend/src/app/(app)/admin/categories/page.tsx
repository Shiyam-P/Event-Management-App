'use client';

import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { PageHeader } from '@/components/ui/Page';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable } from '@/components/ui/DataTable';
import { Checkbox, FormAlert, Input, Textarea } from '@/components/ui/Field';
import { ConfirmDialog, Modal } from '@/components/ui/Modal';
import { Icon } from '@/components/ui/Icon';
import { EmptyState, ErrorState, ListSkeleton } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string;
  isActive: boolean;
  sortOrder: number;
  _count: { vendors: number; serviceRequests: number; packages: number };
}

function CategoryModal({ initial, onClose, onDone }: { initial: AdminCategory | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    icon: initial?.icon ?? 'category',
    sortOrder: String(initial?.sortOrder ?? 0),
    isActive: initial?.isActive ?? true,
  });
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    errors.reset();
    setBusy(true);
    const body = { name: f.name.trim(), description: f.description.trim() || null, icon: f.icon.trim(), sortOrder: Number(f.sortOrder) || 0, isActive: f.isActive };
    try {
      if (initial) await api.patch(`/admin/categories/${initial.id}`, body);
      else await api.post('/admin/categories', body);
      toast(initial ? 'Category updated.' : 'Category created.', 'success');
      onDone();
      onClose();
    } catch (err) {
      errors.capture(err);
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={() => !busy && onClose()} title={initial ? `Edit ${initial.name}` : 'New category'}>
      <form onSubmit={submit} className="flex flex-col gap-md" noValidate>
        <FormAlert message={errors.general} />
        <Input label="Name" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} error={errors.fields.name} maxLength={60} />
        <Textarea label="Description" rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={300} />
        <div className="grid grid-cols-[1fr_auto] gap-md items-end">
          <Input label="Icon" hint="Material Symbols name, e.g. restaurant" value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} error={errors.fields.icon} />
          <span className="w-10 h-10 mb-[22px] rounded-lg bg-burgundy-tint text-burgundy flex items-center justify-center" aria-hidden="true">
            <Icon name={f.icon || 'category'} />
          </span>
        </div>
        <Input label="Sort order" type="number" min={0} max={999} value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: e.target.value })} error={errors.fields.sortOrder} />
        <Checkbox checked={f.isActive} onChange={(e) => setF({ ...f, isActive: e.target.checked })} label="Active — available to customers and vendors" />
        <div className="flex justify-end gap-sm pt-sm">
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" loading={busy}>
            {initial ? 'Save Changes' : 'Create Category'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminCategoriesPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<{ categories: AdminCategory[] }>('/admin/categories');
  const [editing, setEditing] = useState<AdminCategory | null | 'new'>(null);
  const [deleting, setDeleting] = useState<AdminCategory | null>(null);

  return (
    <>
      <PageHeader
        title="Categories"
        description="Service categories drive vendor matching and customer search."
        actions={
          <Button icon="add" onClick={() => setEditing('new')}>
            New Category
          </Button>
        }
      />
      {loading ? (
        <ListSkeleton />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !data.categories.length ? (
        <EmptyState icon="category" title="No categories" description="Create the first service category." />
      ) : (
        <DataTable
          caption="Service categories"
          rows={data.categories}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'name',
              header: 'Category',
              render: (c) => (
                <span className="flex items-center gap-sm">
                  <span className="w-9 h-9 rounded-lg bg-burgundy-tint text-burgundy flex items-center justify-center shrink-0">
                    <Icon name={c.icon} />
                  </span>
                  <span>
                    <span className="block font-label text-label-lg">{c.name}</span>
                    {c.description && <span className="block font-body text-label-sm text-brown-muted line-clamp-1">{c.description}</span>}
                  </span>
                </span>
              ),
            },
            { key: 'status', header: 'Status', render: (c) => <Badge tone={c.isActive ? 'success' : 'neutral'}>{c.isActive ? 'Active' : 'Inactive'}</Badge> },
            { key: 'usage', header: 'Vendors / Requests / Packages', hideOnMobile: true, render: (c) => <span className="font-mono text-mono-md">{c._count.vendors} / {c._count.serviceRequests} / {c._count.packages}</span> },
            { key: 'order', header: 'Order', hideOnMobile: true, render: (c) => c.sortOrder },
          ]}
          actions={(c) => (
            <div className="flex justify-end gap-xs">
              <Button size="sm" variant="ghost-light" icon="edit" onClick={() => setEditing(c)}>
                Edit
              </Button>
              <Button size="sm" variant="ghost-light" className="text-error" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`}>
                Delete
              </Button>
            </div>
          )}
        />
      )}
      {editing && <CategoryModal initial={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onDone={reload} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title={`Delete ${deleting?.name}?`}
        description={
          deleting && deleting._count.vendors + deleting._count.serviceRequests + deleting._count.packages > 0
            ? 'This category is in use, so it will be deactivated instead of deleted. Existing records keep it.'
            : 'This category is unused and will be permanently deleted.'
        }
        confirmLabel="Delete"
        tone="danger"
        onConfirm={async () => {
          const res = await api.delete<{ deactivated?: boolean }>(`/admin/categories/${deleting!.id}`);
          toast(res.deactivated ? 'Category deactivated.' : 'Category deleted.', 'success');
          reload();
        }}
      />
    </>
  );
}
