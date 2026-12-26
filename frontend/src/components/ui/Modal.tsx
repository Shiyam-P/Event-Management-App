'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';
import { Button, type ButtonVariant } from './Button';
import { FormAlert, Textarea } from './Field';
import { errorMessage } from '@/lib/api';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

/** Native <dialog>: focus is trapped while open, Escape closes, and focus returns to the trigger. */
export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        'p-0 rounded-xl border border-cream-border bg-cream text-brown shadow-lg backdrop:bg-brown-deep/70 open:animate-fade-in w-[calc(100%-32px)]',
        size === 'sm' ? 'max-w-md' : size === 'md' ? 'max-w-lg' : 'max-w-2xl',
      )}
    >
      {open && (
        <div className="flex flex-col max-h-[85vh]">
          <div className="flex items-start justify-between gap-md p-lg border-b border-cream-border">
            <div>
              <h2 id={titleId} className="font-title text-headline-sm text-brown">
                {title}
              </h2>
              {description && <div className="font-body text-body-md text-brown-muted mt-xs">{description}</div>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              className="inline-flex items-center justify-center w-9 h-9 rounded hover:bg-cream-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy shrink-0"
            >
              <Icon name="close" />
            </button>
          </div>
          {children && <div className="p-lg overflow-y-auto">{children}</div>}
          {footer && <div className="flex flex-col-reverse sm:flex-row justify-end gap-sm p-lg border-t border-cream-border">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: ButtonVariant;
  reason?: { label: string; placeholder?: string; required?: boolean };
  onConfirm: (reason: string) => Promise<unknown> | unknown;
  children?: React.ReactNode;
}

/** Confirmation for high-impact actions; keeps the dialog open and shows the error if the action fails. */
export function ConfirmDialog({ open, onClose, title, description, confirmLabel, cancelLabel = 'Go back', tone = 'primary', reason, onConfirm, children }: ConfirmProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setText('');
      setError(null);
    }
  }, [open]);

  const submit = async () => {
    if (reason?.required && text.trim().length < 3) {
      setError(`${reason.label} is required (at least 3 characters)`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(text.trim());
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={busy ? () => undefined : onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="outline-light" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button variant={tone} onClick={submit} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-md">
        <div className="font-body text-body-md text-brown-muted">{description}</div>
        {children}
        {reason && (
          <Textarea label={reason.label} placeholder={reason.placeholder} value={text} onChange={(e) => setText(e.target.value)} rows={3} required={reason.required} />
        )}
        <FormAlert message={error} />
      </div>
    </Modal>
  );
}
