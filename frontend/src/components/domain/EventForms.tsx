'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useApi, useFormErrors } from '@/lib/hooks';
import { toLocalInput } from '@/lib/format';
import type { Category } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { FormAlert, Input, Select, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toast';
import { EVENT_TYPES } from './EventBits';
import { ServiceFields, emptyService, serviceErrors, servicePayload, type ServiceDraft } from './ServiceFields';
import type { EventDetail, EventRequest } from './EventDetailTypes';

export function EditEventModal({ event, open, onClose, onSaved, lockDate }: { event: EventDetail; open: boolean; onClose: () => void; onSaved: () => void; lockDate: boolean }) {
  const init = () => ({
    title: event.title,
    eventType: event.eventType,
    description: event.description ?? '',
    startAt: toLocalInput(event.startAt),
    endAt: event.endAt ? toLocalInput(event.endAt) : '',
    venueName: event.venueName ?? '',
    address: event.address,
    city: event.city,
    guestCount: String(event.guestCount),
    budget: String(event.budget),
  });
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const toast = useToast();

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setF(init());
      errors.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async () => {
    errors.reset();
    const e: Record<string, string> = {};
    if (!f.title.trim()) e.title = 'Event title is required';
    if (!lockDate && (!f.startAt || new Date(f.startAt).getTime() <= Date.now())) e.startAt = 'Event date must be in the future';
    if (f.endAt && new Date(f.endAt) <= new Date(f.startAt)) e.endAt = 'End time must be after the start time';
    if (f.address.trim().length < 5) e.address = 'Address is required';
    if (f.city.trim().length < 2) e.city = 'City is required';
    if (!(Number(f.guestCount) > 0)) e.guestCount = 'Guest count must be greater than 0';
    if (!(Number(f.budget) > 0)) e.budget = 'Budget must be greater than 0';
    if (Object.keys(e).length) return errors.setFields(e);
    setBusy(true);
    try {
      await api.patch(`/events/${event.id}`, {
        title: f.title.trim(),
        eventType: f.eventType,
        description: f.description.trim() || null,
        ...(lockDate ? {} : { startAt: new Date(f.startAt).toISOString() }),
        endAt: f.endAt ? new Date(f.endAt).toISOString() : null,
        venueName: f.venueName.trim() || null,
        address: f.address.trim(),
        city: f.city.trim(),
        guestCount: Number(f.guestCount),
        budget: Number(f.budget),
      });
      toast('Event details updated.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Edit event details"
      size="lg"
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Save Changes
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <Input label="Event title" required value={f.title} onChange={set('title')} error={errors.fields.title} />
          <Select label="Event type" value={f.eventType} onChange={set('eventType')}>
            {[...new Set([f.eventType, ...EVENT_TYPES])].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
          <Input label="Starts" type="datetime-local" value={f.startAt} onChange={set('startAt')} error={errors.fields.startAt} disabled={lockDate} hint={lockDate ? 'Date is locked while service bookings exist' : undefined} />
          <Input label="Ends" type="datetime-local" value={f.endAt} onChange={set('endAt')} error={errors.fields.endAt} />
          <Input label="Venue name" value={f.venueName} onChange={set('venueName')} />
          <Input label="City" required value={f.city} onChange={set('city')} error={errors.fields.city} />
        </div>
        <Textarea label="Address" required rows={2} value={f.address} onChange={set('address')} error={errors.fields.address} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
          <Input label="Guests" type="number" min={1} value={f.guestCount} onChange={set('guestCount')} error={errors.fields.guestCount} />
          <Input label="Budget (₹)" type="number" min={1} value={f.budget} onChange={set('budget')} error={errors.fields.budget} />
        </div>
        <Textarea label="Description" value={f.description} onChange={set('description')} />
      </div>
    </Modal>
  );
}

export function AddServiceModal({ eventId, existing, open, onClose, onSaved }: { eventId: string; existing: string[]; open: boolean; onClose: () => void; onSaved: () => void }) {
  const cats = useApi<{ categories: Category[] }>(open ? '/categories' : null);
  const [svc, setSvc] = useState<ServiceDraft>(emptyService(''));
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const toast = useToast();
  const available = (cats.data?.categories ?? []).filter((c) => !existing.includes(c.id));

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSvc(emptyService(''));
      errors.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    errors.reset();
    const e = serviceErrors(svc);
    if (!svc.categoryId) e.categoryId = 'Choose a service category';
    if (Object.keys(e).length) return errors.setFields(e);
    setBusy(true);
    try {
      await api.post(`/events/${eventId}/requests`, servicePayload(svc));
      toast('Service added to your event.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title="Add a service"
      description="Your coordinator will invite matching vendors for this service."
      size="lg"
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Add Service
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <Select label="Service category" required value={svc.categoryId} onChange={(e) => setSvc({ ...svc, categoryId: e.target.value, preferredVendorId: '' })} error={errors.fields.categoryId}>
          <option value="">Select a service</option>
          {available.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        {svc.categoryId && <ServiceFields value={svc} onChange={setSvc} errors={errors.fields} categorySlug={cats.data?.categories.find((c) => c.id === svc.categoryId)?.slug} />}
      </div>
    </Modal>
  );
}

export function EditServiceModal({ request, open, onClose, onSaved }: { request: EventRequest; open: boolean; onClose: () => void; onSaved: () => void }) {
  const init = (): ServiceDraft => ({
    categoryId: request.category.id,
    requirements: request.requirements,
    budgetAllocation: request.budgetAllocation ? String(request.budgetAllocation) : '',
    guestCount: request.guestCount ? String(request.guestCount) : '',
    preferredVendorId: request.preferredVendor?.id ?? '',
    attachments: request.attachments,
  });
  const [svc, setSvc] = useState<ServiceDraft>(init);
  const [busy, setBusy] = useState(false);
  const errors = useFormErrors();
  const toast = useToast();

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSvc(init());
      errors.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const save = async () => {
    errors.reset();
    const e = serviceErrors(svc);
    if (Object.keys(e).length) return errors.setFields(e);
    setBusy(true);
    try {
      const { categoryId, ...payload } = servicePayload(svc);
      void categoryId;
      await api.patch(`/requests/${request.id}`, payload);
      toast('Requirements updated.', 'success');
      onSaved();
      onClose();
    } catch (err) {
      errors.capture(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={`Edit ${request.category.name} requirements`}
      size="lg"
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <FormAlert message={errors.general} />
        <ServiceFields value={svc} onChange={setSvc} errors={errors.fields} categorySlug={request.category.slug} />
      </div>
    </Modal>
  );
}
