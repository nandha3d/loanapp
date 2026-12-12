'use client';

import type { en } from '@/i18n/en';

export type WorkflowTimelineItem = {
  id: string;
  revision: number;
  eventType: string;
  actorId: string;
  actorName?: string | null;
  actorUnknown?: boolean;
  actorRole: string;
  notes: string | null;
  createdAt: string;
};

function stageLabel(copy: typeof en.nidhi, stage: string): string {
  const map: Record<string, string> = {
    DRAFT: copy.wp28StageDraft,
    SUBMITTED: copy.wp28StageSubmitted,
    IN_REVIEW: copy.wp28StageInReview,
    RETURNED: copy.wp28StageReturned,
    REJECTED: copy.wp28StageRejected,
    AUTHORIZED: copy.wp28StageAuthorized,
    EXECUTED: copy.wp28StageExecuted,
    EXPIRED: copy.wp28StageExpired,
    CANCELLED: copy.wp28StageCancelled,
  };
  return map[stage] ?? stage;
}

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
        {items.map((item) => {
          const actorDisplay = item.actorUnknown || !item.actorName
            ? copy.wp28UnknownLegacyActor
            : item.actorName;
          return (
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
                  {stageLabel(copy, item.eventType)} · v{item.revision}
                </span>
                <span className="workspace-cell-secondary">{fmt.format(new Date(item.createdAt))}</span>
              </div>
              <div className="workspace-cell-secondary">
                {actorDisplay} ({item.actorRole})
              </div>
              {item.notes && <div style={{ fontSize: '0.88rem' }}>{item.notes}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
