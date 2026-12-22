'use client';

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { UiSize } from './uiTypes';

const subscribeNoop = () => () => {};
const openModalStack: symbol[] = [];

export type ModalDialogVariant = 'standard' | 'wizard';

/**
 * Multi-variant portal modal dialog (standard or guided wizard).
 * Closing the modal leaves the underlying base page untouched.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  icon,
  variant = 'standard',
  size = 'lg',
  closeLabel,
  headerExtra,
  footer,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: string;
  variant?: ModalDialogVariant;
  size?: UiSize;
  closeLabel: string;
  headerExtra?: ReactNode;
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
    const token = Symbol('nidhi-modal');
    openModalStack.push(token);
    const opener = document.activeElement;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && openModalStack[openModalStack.length - 1] === token) {
        onCloseRef.current();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => {
      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);
      if (openModalStack.length === 0) {
        document.body.style.overflow = '';
      }
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="nidhi-portal-backdrop nidhi-portal-backdrop--center" onClick={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`nidhi-modal nidhi-modal--${variant} nidhi-modal--${size}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="nidhi-modal__header">
          <div className="nidhi-modal__title-wrap">
            {icon && (
              <span className="nidhi-modal__icon" aria-hidden="true">
                <span className="material-icons-outlined">{icon}</span>
              </span>
            )}
            <div>
              <h2>{title}</h2>
              {subtitle && <p className="nidhi-modal__subtitle">{subtitle}</p>}
            </div>
          </div>
          <div className="nidhi-modal__header-actions">
            {headerExtra}
            <button
              ref={closeBtnRef}
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onClose}
              aria-label={closeLabel}
            >
              <span className="material-icons-outlined" aria-hidden="true">close</span>
            </button>
          </div>
        </header>
        <div className="nidhi-modal__body">{children}</div>
        {footer && <footer className="nidhi-modal__footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}
