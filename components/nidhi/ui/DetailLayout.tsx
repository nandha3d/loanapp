'use client';

import type { ReactNode } from 'react';
import { StatusBadge } from './StatusBadge';
import type { UiSize, UiTone } from './uiTypes';

export type DetailMetaItem = {
  label: string;
  value: ReactNode;
};

export type TimelineVariant = 'cards' | 'vertical-track' | 'compact-log';

export type TimelineEvent = {
  id: string;
  title: string;
  actor?: string;
  timestamp: string;
  detail?: string;
  status?: string;
  tone?: UiTone;
};

export function DetailLayout({
  reference,
  title,
  status,
  statusLabel,
  subtitle,
  actions,
  metadata,
  children,
}: {
  reference: string;
  title: string;
  status: string;
  statusLabel?: string;
  subtitle?: string;
  actions?: ReactNode;
  metadata: DetailMetaItem[];
  children?: ReactNode;
}) {
  return (
    <div className="workspace-stack">
      <header className="nidhi-detail-header">
        <div className="nidhi-stack-xs">
          <div className="nidhi-row-gap-sm">
            <span className="workspace-cell-secondary nidhi-ref-code">{reference}</span>
            <StatusBadge status={status} label={statusLabel} />
          </div>
          <h2>{title}</h2>
          {subtitle && <p className="workspace-cell-secondary">{subtitle}</p>}
        </div>
        {actions && <div className="workspace-row-actions">{actions}</div>}
      </header>

      <dl className="nidhi-kv-grid">
        {metadata.map((item) => (
          <div key={item.label} className="nidhi-kv-item">
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>

      {children}
    </div>
  );
}

export function TimelineList({
  events,
  emptyMessage,
  variant = 'cards',
  size = 'md',
}: {
  events: TimelineEvent[];
  emptyMessage: string;
  variant?: TimelineVariant;
  size?: UiSize;
}) {
  if (events.length === 0) {
    return <p className="workspace-muted">{emptyMessage}</p>;
  }
  return (
    <ul className={`nidhi-timeline nidhi-timeline--${variant} nidhi-timeline--${size}`}>
      {events.map((ev) => {
        const tone = ev.tone ?? 'primary';
        if (variant === 'vertical-track') {
          return (
            <li key={ev.id} className="nidhi-timeline__item">
              <span className={`nidhi-timeline__dot nidhi-tone nidhi-tone--${tone}`} aria-hidden="true" />
              <div className="nidhi-timeline__body">
                <span className="nidhi-timeline__title">{ev.title}</span>
                {(ev.actor || ev.detail) && (
                  <span className="workspace-cell-secondary">
                    {[ev.actor, ev.detail].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
              <time className="nidhi-timeline__time">{ev.timestamp}</time>
            </li>
          );
        }

        return (
          <li key={ev.id} className="nidhi-kv-item nidhi-timeline__card">
            <div className="nidhi-row-between">
              <strong>{ev.title}</strong>
              <span className="workspace-cell-secondary">{ev.timestamp}</span>
            </div>
            {(ev.actor || ev.detail) && (
              <span className="workspace-cell-secondary">
                {[ev.actor, ev.detail].filter(Boolean).join(' · ')}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
