'use client';

import type { ReactNode } from 'react';
import { StatusBadge } from './StatusBadge';

export type DetailMetaItem = {
  label: string;
  value: ReactNode;
};

export type TimelineEvent = {
  id: string;
  title: string;
  actor?: string;
  timestamp: string;
  detail?: string;
  status?: string;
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
        <div style={{ display: 'grid', gap: 'var(--space-xs)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <span className="workspace-cell-secondary" style={{ fontWeight: 700 }}>{reference}</span>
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
}: {
  events: TimelineEvent[];
  emptyMessage: string;
}) {
  if (events.length === 0) {
    return <p className="workspace-muted">{emptyMessage}</p>;
  }
  return (
    <ul style={{ listStyle: 'none', display: 'grid', gap: 'var(--space-sm)' }}>
      {events.map((ev) => (
        <li key={ev.id} className="nidhi-kv-item">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 'var(--space-xs)' }}>
            <strong>{ev.title}</strong>
            <span className="workspace-cell-secondary">{ev.timestamp}</span>
          </div>
          {(ev.actor || ev.detail) && (
            <span className="workspace-cell-secondary">
              {[ev.actor, ev.detail].filter(Boolean).join(' · ')}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}
