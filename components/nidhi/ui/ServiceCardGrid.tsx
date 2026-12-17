import type { ReactNode } from 'react';
import { StatusBadge } from './StatusBadge';
import type { UiSize, UiTone } from './uiTypes';

export type ServiceCardVariant = 'elevated' | 'compact';

export type ServiceCardItem = {
  id: string;
  title: string;
  subtitle?: string | null;
  icon: string;
  tone?: UiTone;
  status: string;
  statusLabel: string;
  statusTone?: UiTone;
  rows: { label: string; value: string }[];
  actions: ReactNode;
};

export function ServiceCardGrid({
  items,
  variant = 'elevated',
  size = 'md',
}: {
  items: ServiceCardItem[];
  variant?: ServiceCardVariant;
  size?: UiSize;
}) {
  return (
    <div className={`nidhi-service-grid nidhi-service-grid--${variant} nidhi-service-grid--${size}`}>
      {items.map((item) => {
        const tone = item.tone ?? 'primary';
        return (
          <article key={item.id} className={`nidhi-service-card nidhi-service-card--${variant} nidhi-service-card--${size}`}>
            <header className="nidhi-service-card__header">
              <div className="nidhi-service-card__title-group">
                <span className={`nidhi-service-card__icon nidhi-tone nidhi-tone--${tone}`} aria-hidden="true">
                  <span className="material-icons-outlined">{item.icon}</span>
                </span>
                <div className="nidhi-service-card__titles">
                  <strong className="nidhi-service-card__title">{item.title}</strong>
                  {item.subtitle && <small className="nidhi-service-card__sub">{item.subtitle}</small>}
                </div>
              </div>
              <StatusBadge
                status={item.status}
                label={item.statusLabel}
                tone={item.statusTone}
                size="sm"
              />
            </header>

            <dl className="nidhi-service-card__kv">
              {item.rows.map((row) => (
                <div key={row.label} className="nidhi-service-card__kv-row">
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>

            <footer className="nidhi-service-card__actions">{item.actions}</footer>
          </article>
        );
      })}
    </div>
  );
}
