'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';
import { PageHeader } from '@/components/ui/Page';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/Badge';
import { ErrorState, PageLoader } from '@/components/ui/States';
import { useToast } from '@/components/ui/Toast';
import { MonthCalendar, isoDayKey } from '@/components/domain/MonthCalendar';

interface Availability {
  blocked: { id: string; date: string; reason: string | null }[];
  bookings: { id: string; reference: string; serviceDate: string; status: string; event: { title: string } }[];
  dailyCapacity: number;
}

const dayLabel = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export default function AvailabilityPage() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<Availability>('/vendor/availability');
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const blockedMap = useMemo(() => new Map((data?.blocked ?? []).map((b) => [isoDayKey(b.date), b])), [data]);
  const booked = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of data?.bookings ?? []) m.set(isoDayKey(b.serviceDate), (m.get(isoDayKey(b.serviceDate)) ?? 0) + 1);
    return m;
  }, [data]);

  if (loading) return <PageLoader />;
  if (error || !data) return <ErrorState error={error} onRetry={reload} />;

  const sel = selected ? blockedMap.get(selected) : undefined;
  const selBookings = selected ? data.bookings.filter((b) => isoDayKey(b.serviceDate) === selected) : [];

  const block = async () => {
    setBusy(true);
    try {
      await api.post('/vendor/availability', { date: selected, reason: reason.trim() || undefined });
      toast(`${fmtDate(selected!)} marked unavailable.`, 'success');
      setSelected(null);
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const unblock = async (id: string) => {
    setBusy(true);
    try {
      await api.delete(`/vendor/availability/${id}`);
      toast('Date is available again.', 'success');
      setSelected(null);
      reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Availability" description={`Block dates you can't serve. You accept up to ${data.dailyCapacity} booking(s) per day — change this in your profile.`} />
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-xl items-start">
        <Card className="xl:col-span-2 p-lg">
          <p className="font-body text-body-md text-brown-muted mb-md">Select a date to block or unblock it. Customers can&apos;t accept quotations for blocked or fully booked dates.</p>
          <MonthCalendar blocked={new Set(blockedMap.keys())} booked={booked} capacity={data.dailyCapacity} onSelect={(k) => { setSelected(k); setReason(''); }} selected={selected ? new Set([selected]) : undefined} />
        </Card>
        <div className="flex flex-col gap-lg">
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Blocked dates</h2>
            {data.blocked.length ? (
              <ul className="divide-y divide-cream-border">
                {data.blocked.map((b) => (
                  <li key={b.id} className="py-sm flex items-center justify-between gap-sm">
                    <div>
                      <p className="font-label text-label-lg text-brown">{fmtDate(b.date, { timeZone: 'UTC', weekday: 'short' })}</p>
                      {b.reason && <p className="font-body text-label-sm text-brown-muted">{b.reason}</p>}
                    </div>
                    <Button size="sm" variant="ghost-light" onClick={() => unblock(b.id)} disabled={busy}>
                      Unblock
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-body text-body-md text-brown-muted">No blocked dates.</p>
            )}
          </Card>
          <Card className="p-lg">
            <h2 className="font-title text-title-md text-brown mb-md">Upcoming bookings</h2>
            {data.bookings.length ? (
              <ul className="divide-y divide-cream-border">
                {data.bookings.map((b) => (
                  <li key={b.id} className="py-sm">
                    <Link href={`/vendor/bookings/${b.id}`} className="flex items-center justify-between gap-sm hover:text-burgundy">
                      <span>
                        <span className="block font-label text-label-lg">{fmtDate(b.serviceDate)}</span>
                        <span className="block font-body text-label-sm text-brown-muted">{b.event.title}</span>
                      </span>
                      <StatusBadge status={b.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="font-body text-body-md text-brown-muted">No upcoming bookings.</p>
            )}
          </Card>
        </div>
      </div>

      <Modal
        open={!!selected}
        onClose={() => !busy && setSelected(null)}
        title={selected ? dayLabel(selected) : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline-light" onClick={() => setSelected(null)} disabled={busy}>
              Close
            </Button>
            {sel ? (
              <Button onClick={() => unblock(sel.id)} loading={busy}>
                Mark Available
              </Button>
            ) : (
              <Button variant="secondary" onClick={block} loading={busy}>
                Block Date
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-col gap-md">
          {selBookings.length > 0 && (
            <div className="rounded-lg bg-cream-muted p-md">
              <p className="font-label text-label-sm text-brown mb-xs">
                {selBookings.length} of {data.dailyCapacity} booking slot(s) used
              </p>
              <ul className="font-body text-body-md text-brown-muted">
                {selBookings.map((b) => (
                  <li key={b.id}>
                    {b.reference} · {b.event.title}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {sel ? (
            <p className="font-body text-body-md text-brown-muted">This date is blocked{sel.reason ? `: ${sel.reason}` : '.'}</p>
          ) : (
            <>
              <p className="font-body text-body-md text-brown-muted">Blocking this date stops new acceptances for it. Existing bookings are not affected.</p>
              <Input label="Reason" hint="Optional, only visible to you" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
            </>
          )}
        </div>
      </Modal>
    </>
  );
}
