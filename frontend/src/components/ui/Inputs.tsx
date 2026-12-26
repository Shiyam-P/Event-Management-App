'use client';

import { useRef, useState } from 'react';
import { api, errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import { inputClass } from './Field';

const MAX_MB = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Image upload with client-side type/size validation, progress state, retry, replace and remove. */
export function ImageUpload({ value, onChange, label, aspect = 'aspect-video' }: { value: string | null; onChange: (url: string | null) => void; label: string; aspect?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);

  const upload = async (file: File) => {
    setError(null);
    if (!TYPES.includes(file.type)) return setError('Only JPG, PNG or WebP images are allowed.');
    if (file.size > MAX_MB * 1024 * 1024) return setError(`Image must be smaller than ${MAX_MB} MB.`);
    setLastFile(file);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const { url } = await api.post<{ url: string }>('/uploads', fd);
      onChange(url);
      setLastFile(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-xs">
      <span className="font-label text-label-lg text-brown">{label}</span>
      <div className={cn('relative w-full rounded-lg border border-dashed border-cream-border bg-cream-surface overflow-hidden', aspect)}>
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt={`${label} preview`} className="w-full h-full object-cover" />
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="absolute inset-0 flex flex-col items-center justify-center gap-xs text-brown-muted hover:bg-cream-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <Icon name="add_photo_alternate" className="text-headline-md" />
            <span className="font-label text-label-lg">Upload image</span>
            <span className="font-body text-label-sm font-normal">JPG, PNG or WebP · max {MAX_MB} MB</span>
          </button>
        )}
        {busy && (
          <div className="absolute inset-0 bg-cream/80 flex items-center justify-center gap-sm text-brown font-label text-label-lg" role="status">
            <Icon name="progress_activity" className="animate-spin" /> Uploading…
          </div>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={TYPES.join(',')}
        className="sr-only"
        aria-label={label}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) upload(f);
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-center gap-sm">
        {value && (
          <>
            <button type="button" onClick={() => input.current?.click()} className="font-label text-label-sm text-burgundy hover:underline">
              Replace
            </button>
            <button type="button" onClick={() => onChange(null)} className="font-label text-label-sm text-error hover:underline">
              Remove
            </button>
          </>
        )}
        {error && (
          <span role="alert" className="flex items-center gap-xs font-body text-label-sm text-error">
            <Icon name="error" className="text-[14px]" /> {error}
            {lastFile && (
              <button type="button" onClick={() => upload(lastFile)} className="underline ml-xs">
                Retry
              </button>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

/** Editable list of short strings (inclusions, service areas, ...). */
export function ListInput({ label, values, onChange, placeholder, error }: { label: string; values: string[]; onChange: (v: string[]) => void; placeholder?: string; error?: string }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (v && !values.includes(v)) onChange([...values, v]);
    setDraft('');
  };
  return (
    <div className="flex flex-col gap-xs">
      <span className="font-label text-label-lg text-brown">{label}</span>
      <div className="flex gap-sm">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={`Add to ${label}`}
          className={inputClass(error)}
        />
        <button type="button" onClick={add} className="px-md rounded border border-brown-muted text-brown hover:bg-cream-muted font-label text-label-lg shrink-0">
          Add
        </button>
      </div>
      {values.length > 0 && (
        <ul className="flex flex-wrap gap-sm pt-xs">
          {values.map((v) => (
            <li key={v} className="inline-flex items-center gap-xs pl-sm pr-xs py-xs rounded-full bg-cream-muted text-brown font-body text-label-sm">
              {v}
              <button type="button" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={`Remove ${v}`} className="rounded-full hover:bg-cream-border p-[2px]">
                <Icon name="close" className="text-[14px]" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="font-body text-label-sm text-error">{error}</p>}
    </div>
  );
}
