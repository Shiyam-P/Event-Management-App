'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

type ToastTone = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
}

const ToastContext = createContext<{ toast: (message: string, tone?: ToastTone) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const toast = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = Date.now() + Math.random();
    setItems((list) => [...list.slice(-3), { id, tone, message }]);
    setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" aria-atomic="false" className="fixed z-[60] bottom-20 md:bottom-lg right-md left-md md:left-auto flex flex-col gap-sm md:w-96 pointer-events-none">
        {items.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'pointer-events-auto flex items-start gap-sm rounded-lg border px-md py-sm shadow-lg animate-fade-in font-body text-body-md',
              t.tone === 'success' && 'bg-success-surface text-success border-success/30',
              t.tone === 'error' && 'bg-error-surface text-error border-error/30',
              t.tone === 'info' && 'bg-cream text-brown border-cream-border',
            )}
          >
            <Icon name={t.tone === 'success' ? 'check_circle' : t.tone === 'error' ? 'error' : 'info'} className="text-[20px] shrink-0" />
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setItems((list) => list.filter((x) => x.id !== t.id))}
              className="shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <Icon name="close" className="text-[18px]" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx.toast;
}
