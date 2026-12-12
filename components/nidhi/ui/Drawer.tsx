'use client';

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { en } from '@/i18n/en';

const subscribeNoop = () => () => {};

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  wide = false,
  closeLabel,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  wide?: boolean;
  closeLabel: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCloseRef.current();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="nidhi-portal-backdrop" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`nidhi-drawer${wide ? ' nidhi-drawer--wide' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nidhi-drawer__header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p className="workspace-cell-secondary">{subtitle}</p>}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label={closeLabel}
          >
            <span className="material-icons-outlined" aria-hidden="true">close</span>
          </button>
        </header>
        <div className="nidhi-drawer__body">{children}</div>
        {footer && <footer className="nidhi-drawer__footer">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  consequences,
  confirmLabel,
  cancelLabel,
  danger = false,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  consequences?: string[];
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  busy?: boolean;
  copy?: typeof en.nidhi;
}) {
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    cancelBtnRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="nidhi-portal-backdrop nidhi-portal-backdrop--center" onClick={() => !busy && onClose()}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        className="nidhi-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nidhi-dialog__header">
          <h2>{title}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy} aria-label={cancelLabel}>
            <span className="material-icons-outlined" aria-hidden="true">close</span>
          </button>
        </header>
        <div className="nidhi-dialog__body">
          <p>{message}</p>
          {consequences && consequences.length > 0 && (
            <ul style={{ paddingLeft: '1.25rem', display: 'grid', gap: '4px', color: 'var(--text-secondary)' }}>
              {consequences.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </div>
        <footer className="nidhi-dialog__footer">
          <button ref={cancelBtnRef} type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={danger ? 'btn btn-danger' : 'btn btn-primary'}
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
