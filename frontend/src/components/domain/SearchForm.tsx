'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import type { Category } from '@/lib/types';
import { Icon } from '@/components/ui/Icon';
import { qs } from '@/lib/api';

const field =
  'w-full rounded border border-cream-border bg-cream-surface py-sm font-body text-body-md text-brown placeholder:text-brown-muted focus:border-burgundy focus:outline-none focus:ring-2 focus:ring-burgundy';

export function FeaturedSearch({ initial }: { initial?: { city?: string; date?: string; category?: string } }) {
  const router = useRouter();
  const { data } = useApi<{ categories: Category[] }>('/categories');
  const [city, setCity] = useState(initial?.city ?? '');
  const [date, setDate] = useState(initial?.date ?? '');
  const [category, setCategory] = useState(initial?.category ?? 'all');
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form
      className="grid grid-cols-1 md:grid-cols-12 gap-md items-end"
      onSubmit={(e) => {
        e.preventDefault();
        router.push(`/vendors${qs({ city: city.trim(), date, category: category === 'all' ? '' : category })}`);
      }}
    >
      <div className="md:col-span-4">
        <label className="flex flex-col gap-xs w-full">
          <span className="font-label text-label-lg text-brown">Location</span>
          <div className="relative flex items-center">
            <Icon name="location_on" className="absolute left-md text-brown-muted pointer-events-none" />
            <input type="text" value={city} onChange={(e) => setCity(e.target.value)} placeholder="City or service area" className={`${field} pl-2xl pr-md`} />
          </div>
        </label>
      </div>
      <div className="md:col-span-3">
        <label className="flex flex-col gap-xs w-full">
          <span className="font-label text-label-lg text-brown">Event Date</span>
          <input type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} className={`${field} px-md`} />
        </label>
      </div>
      <div className="md:col-span-3">
        <label className="flex flex-col gap-xs w-full">
          <span className="font-label text-label-lg text-brown">Service Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} px-md`}>
            <option value="all">All Categories</option>
            {data?.categories.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="md:col-span-2">
        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-sm px-lg py-sm rounded bg-orange hover:bg-orange-hover text-on-orange font-label text-label-lg transition-colors duration-state-change ease-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          Search
        </button>
      </div>
    </form>
  );
}
