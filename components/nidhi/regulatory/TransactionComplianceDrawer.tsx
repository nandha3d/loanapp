'use client';

import { useEffect, useState } from 'react';
import { Drawer, InlineNotice, StatusBadge } from '@/components/nidhi/ui';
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

  const badgeTone = (status: string) => {
    if (status === 'PASS' || status === 'PASSED' || status === 'NOT_APPLICABLE') return 'APPROVED';
    if (status === 'FAIL' || status === 'FAILED' || status === 'STALE') return 'REJECTED';
    return 'PENDING';
  };

  const clausesToShow = (detail?.clauseResults?.length ? detail.clauseResults : initialClauseResults) ?? [];
  const subtitle = detail
    ? `${detail.command ?? 'HISTORICAL'} · ${detail.stage} · ${detail.subjectRef ?? copy.uiUnavailableLabel}`
    : undefined;

  return (
    <Drawer
      open
      onClose={onClose}
      title={copy.wp29ClauseDrawerTitle}
      subtitle={subtitle}
      wide
      closeLabel={copy.wp29CloseBtn}
    >
      {loading && <p className="nidhi-modal-loading">{copy.wp29LoadingLabel}</p>}

      {!loading && detail && (
        <div className="workspace-stack">
          <dl className="nidhi-modal-kv-grid">
            <div>
              <dt>{copy.wp29OverallDispositionLabel}</dt>
              <dd>
                <StatusBadge
                  status={badgeTone(detail.overallDisposition)}
                  label={detail.overallDisposition}
                />
              </dd>
            </div>
            <div>
              <dt>{copy.opsValueDate}</dt>
              <dd>{detail.valueDate ?? detail.evaluatedAt ?? copy.uiUnavailableLabel}</dd>
            </div>
            <div className="nidhi-kv-item--full">
              <dt>{copy.wp29FactsDigestLabel}</dt>
              <dd>
                <code className="nidhi-code-wrap">{detail.factsDigest ?? copy.uiUnavailableLabel}</code>
              </dd>
            </div>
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
                  message={`${ann.defectCategory}: ${ann.correctedLabel ?? ann.correctedReference ?? ''} (${ann.approvalRef ?? ''})`}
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
                <article key={clause.clauseCode} className="nidhi-clause-card">
                  <div className="nidhi-clause-card__head">
                    <strong>{clause.clauseCode} — {clause.title}</strong>
                    <StatusBadge status={badgeTone(clause.status)} label={clause.status} />
                  </div>
                  <div className="nidhi-clause-card__meta">
                    {clause.citation} · {clause.sourceCode} (p.{clause.sourcePage}) · {clause.controlClass}
                  </div>
                  <div className="nidhi-clause-card__compare">
                    <span><strong>{copy.wp29ExpectedLabel}:</strong> {clause.expected}</span>
                    <span><strong>{copy.wp29ObservedLabel}:</strong> {clause.observed}</span>
                  </div>
                  {clause.formulaTrace && (
                    <code className="nidhi-clause-card__trace">{clause.formulaTrace}</code>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}
