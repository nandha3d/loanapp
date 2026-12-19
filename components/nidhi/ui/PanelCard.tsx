import type { ReactNode } from 'react';
import type { UiSize, UiTone } from './uiTypes';

export type PanelVariant = 'elevated' | 'tinted' | 'outlined' | 'compact' | 'summary-cap' | 'tip-wave';

export function PanelCard({
  id,
  title,
  subtitle,
  icon,
  iconTone = 'primary',
  headerAction,
  footer,
  variant = 'elevated',
  size = 'md',
  className,
  children,
}: {
  id?: string;
  title: string;
  subtitle?: string;
  icon?: string;
  iconTone?: UiTone;
  headerAction?: ReactNode;
  footer?: ReactNode;
  variant?: PanelVariant;
  size?: UiSize;
  className?: string;
  children: ReactNode;
}) {
  const classes = [
    'card',
    'workspace-panel',
    'nidhi-panel',
    `nidhi-panel--${variant}`,
    `nidhi-panel--${size}`,
    className ?? '',
  ].filter(Boolean).join(' ');

  return (
    <section className={classes} aria-labelledby={id}>
      <header className="nidhi-panel__header">
        <div className="nidhi-panel__title-group">
          {icon && (
            <span className={`nidhi-panel__icon nidhi-tone nidhi-tone--${iconTone}`} aria-hidden="true">
              <span className="material-icons-outlined">{icon}</span>
            </span>
          )}
          <div className="nidhi-panel__titles">
            <h2 id={id} className="nidhi-panel__title">{title}</h2>
            {subtitle && <p className="nidhi-panel__subtitle">{subtitle}</p>}
          </div>
        </div>
        {headerAction && <div className="nidhi-panel__action">{headerAction}</div>}
      </header>
      <div className="nidhi-panel__body">{children}</div>
      {footer && <footer className="nidhi-panel__footer">{footer}</footer>}
    </section>
  );
}
