'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_REGULATORY_API_PATH } from '@/lib/nidhi/edition';
import type { WP29ClauseResult } from '@/lib/nidhi/regulatory/clauseEvaluators';

export type SnapshotDetailPayload = {
  found: boolean;
  isHistoricalLegacy: boolean;
  snapshotId: string | null;
  command: string | null;
  stage: string;
  subjectRef: string | null;
  businessDate: string | null;
  valueDate: string | null;
  evaluatedAt: string | null;
  overallDisposition: string;
  factsDigest: string | null;
  clauseResults: WP29ClauseResult[];
  historicalMessage: string | null;
  provenanceAnnotations?: Array<{
    id: string;
    defectCategory: string;
    correctedReference: string | null;
    correctedLabel: string | null;
    approvalRef: string | null;
    annotatedAt: string;
  }>;
};

export default function TransactionComplianceDrawer({
  copy,
  activeBranchId,
  decisionId,
  workflowRequestId,
  snapshotId,
  initialClauseResults,
  onClose,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  decisionId?: string | null;
  workflowRequestId?: string | null;
  snapshotId?: string | null;
  initialClauseResults?: WP29ClauseResult[];
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<SnapshotDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const portalReady = useSyncExternalStore(() => () => {}, () => true, () => false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      try {
        const params = new URLSearchParams({ action: 'getSnapshotDetail' });
        if (snapshotId) params.set('snapshotId', snapshotId);
        if (decisionId) params.set('decisionId', decisionId);
        if (workflowRequestId) params.set('workflowRequestId', workflowRequestId);
        const res = await fetch(`${NIDHI_CUSTOMER_REGULATORY_API_PATH}?${params.toString()}`, {
          headers: { 'x-branch-id': activeBranchId },
        });
        const json = await res.json();
        if (!cancelled && res.ok && json.data) {
          setDetail(json.data as SnapshotDetailPayload);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [activeBranchId, decisionId, workflowRequestId, snapshotId]);

  if (!portalReady) return null;

  const badgeTone = (status: string) => {
    if (status === 'PASS' || status === 'PASSED' || status === 'NOT_APPLICABLE') return 'APPROVED';
    if (status === 'FAIL' || status === 'FAILED' || status === 'STALE') return 'REJECTED';
    return 'PENDING';
  };

  const clausesToShow = (detail?.clauseResults?.length ? detail.clauseResults : initialClauseResults) ?? [];

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.wp29ClauseDrawerTitle}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(15, 23, 42, 0.55)',
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <div
        className="card"
        style={{
          width: 'min(640px, 96vw)',
          height: '100%',
          overflowY: 'auto',
          padding: '1.25rem',
          borderRadius: 0,
          background: 'var(--surface, #ffffff)',
          color: 'var(--text, #0f172a)',
          borderLeft: '1px solid var(--border, #e2e8f0)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0 }}>{copy.wp29ClauseDrawerTitle}</h3>
            {detail && (
              <div className="workspace-cell-secondary">
                {detail.command ?? 'HISTORICAL'} · {detail.stage} · {detail.subjectRef ?? copy.uiUnavailableLabel}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            {copy.wp29CloseBtn}
          </button>
        </div>

        {loading && <p className="workspace-cell-secondary">{copy.wp29LoadingLabel}</p>}

        {!loading && detail && (
          <div className="workspace-stack">
            <dl className="workspace-kv-list">
              <div><dt>{copy.wp29OverallDispositionLabel}</dt><dd><StatusBadge status={badgeTone(detail.overallDisposition)} label={detail.overallDisposition} /></dd></div>
              <div><dt>{copy.wp29FactsDigestLabel}</dt><dd><code style={{ wordBreak: 'break-all' }}>{detail.factsDigest ?? copy.uiUnavailableLabel}</code></dd></div>
              <div><dt>{copy.opsValueDate}</dt><dd>{detail.valueDate ?? detail.evaluatedAt ?? copy.uiUnavailableLabel}</dd></div>
            </dl>

            {detail.isHistoricalLegacy && (
              <InlineNotice
                tone="warning"
                message={detail.historicalMessage ?? copy.wp29HistoricalClauseUnavailableMsg}
              />
            )}

            {detail.provenanceAnnotations && detail.provenanceAnnotations.length > 0 && (
              <div className="workspace-stack">
                {detail.provenanceAnnotations.map((ann) => (
                  <InlineNotice
                    key={ann.id}
                    tone="info"
                    message={`${ann.defectCategory}: ${ann.correctedLabel ?? ann.correctedReference ?? ''} (Ref: ${ann.approvalRef})`}
                  />
                ))}
              </div>
            )}

            {clausesToShow.length === 0 ? (
              <InlineNotice
                tone="warning"
                message={copy.wp29HistoricalClauseUnavailableMsg}
              />
            ) : (
              <div className="workspace-stack">
                {clausesToShow.map((clause) => (
                  <div
                    key={clause.clauseCode}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '0.6rem',
                      border: '1px solid var(--border, #e2e8f0)',
                      background: 'var(--bg, #f8fafc)',
                      display: 'grid',
                      gap: '0.35rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <strong>{clause.clauseCode} — {clause.title}</strong>
                      <StatusBadge status={badgeTone(clause.status)} label={clause.status} />
                    </div>
                    <div className="workspace-cell-secondary">
                      {clause.citation} · {clause.sourceCode} (p.{clause.sourcePage}) · {clause.controlClass}
                    </div>
                    <div style={{ fontSize: '0.86rem' }}>
                      <span><strong>{copy.wp29ExpectedLabel}:</strong> {clause.expected}</span>
                      {' · '}
                      <span><strong>{copy.wp29ObservedLabel}:</strong> {clause.observed}</span>
                    </div>
                    {clause.formulaTrace && (
                      <code style={{ fontSize: '0.78rem', whiteSpace: 'pre-wrap' }}>{clause.formulaTrace}</code>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
