'use client';

import type { en } from '@/i18n/en';

export type WorkflowTimelineItem = {
  id: string;
  revision: number;
  eventType: string;
  actorId: string;
  actorName?: string | null;
  actorRole: string;
  notes: string | null;
  createdAt: string;
};

export default function WorkflowTimeline({
  copy,
  language,
  items,
}: {
  copy: typeof en.nidhi;
  language: string;
  items: WorkflowTimelineItem[];
}) {
  if (items.length === 0) return null;
  const fmt = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div style={{ display: 'grid', gap: '0.5rem' }}>
      <strong>{copy.wp28TimelineTitle}</strong>
      <div style={{ display: 'grid', gap: '0.45rem' }}>
        {items.map((item) => (
          <div
            key={item.id}
            style={{
              display: 'grid',
              gap: '0.15rem',
              padding: '0.55rem 0.75rem',
              borderRadius: '0.5rem',
              border: '1px solid var(--border, #e2e8f0)',
              background: 'var(--surface, #ffffff)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600 }}>
                {item.eventType} · v{item.revision}
              </span>
              <span className="workspace-cell-secondary">{fmt.format(new Date(item.createdAt))}</span>
            </div>
            <div className="workspace-cell-secondary">
              {item.actorName || item.actorId || copy.customerNone} ({item.actorRole})
            </div>
            {item.notes && <div style={{ fontSize: '0.88rem' }}>{item.notes}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
