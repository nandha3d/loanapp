'use client';

import { useState } from 'react';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_REGULATORY_API_PATH } from '@/lib/nidhi/edition';

export type ProvenanceAnnotationItem = {
  id: string;
  targetTable: string;
  targetRecordId: string;
  originalField: string;
  originalValueHash: string;
  originalReference: string;
  defectCategory: string;
  correctedReference: string | null;
  correctedLabel: string | null;
  approvalRef: string | null;
  backupRef: string | null;
  annotatedAt: string;
};

type RepairPreviewReport = {
  tenantId: string;
  apply: boolean;
  inspected: number;
  repaired: number;
  skippedApprovedHistorical: number;
  annotationsCreated: number;
  changes: Array<{ table: string; id: string; field: string; reason: string }>;
};

export default function HistoricalProvenanceBanner({
  copy,
  activeBranchId,
  reviewerRole,
  annotations,
  onMutated,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  annotations: ProvenanceAnnotationItem[];
  onMutated: () => void;
}) {
  const [previewReport, setPreviewReport] = useState<RepairPreviewReport | null>(null);
  const [approvalRef, setApprovalRef] = useState('');
  const [backupRef, setBackupRef] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'info'; message: string } | null>(null);

  async function runDryRunPreview() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({ command: 'previewFixtureRepair' }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setPreviewReport(json.data.report);
      setNotice({ tone: 'info', message: `${copy.wp29RepairDryRunCompleteMsg}: ${json.data.report.repaired}` });
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function applyRepair() {
    if (!approvalRef.trim() || !backupRef.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'applyFixtureRepair',
          approvalRef: approvalRef.trim(),
          backupRef: backupRef.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setPreviewReport(json.data.report);
      setNotice({ tone: 'success', message: copy.wp29RepairAppliedMsg });
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack" data-testid="wp29-provenance-panel">
      <section className="card workspace-panel">
        <div className="card-header">
          <div>
            <h2>{copy.wp29ProvenanceTitle}</h2>
            <p className="workspace-cell-secondary">{copy.wp29ProvenanceSubtitle}</p>
          </div>
          <StatusBadge status="APPROVED" label={copy.wp29ImmutableHistoryPreservedLabel} />
        </div>

        <InlineNotice tone="info" message={copy.wp29ImmutableRepairNotice} />
        {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem', marginBottom: '0.75rem' }}>
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void runDryRunPreview()}>
            {copy.wp29RunRepairPreviewBtn}
          </button>
        </div>

        {previewReport && (
          <div className="workspace-stack" style={{ marginBottom: '0.75rem' }}>
            <div className="workspace-metrics">
              <article className="card workspace-metric">
                <div><h3 className="stat-label">{copy.wp29InspectedCount}</h3><p className="stat-value">{previewReport.inspected}</p></div>
              </article>
              <article className="card workspace-metric">
                <div><h3 className="stat-label">{copy.wp29PendingRepairCount}</h3><p className="stat-value">{previewReport.repaired}</p></div>
              </article>
              <article className="card workspace-metric">
                <div><h3 className="stat-label">{copy.wp29PreservedHistoricalCount}</h3><p className="stat-value">{previewReport.skippedApprovedHistorical}</p></div>
              </article>
            </div>
            {reviewerRole === 'checker' && previewReport.repaired > 0 && (
              <div className="workspace-form-grid">
                <label className="workspace-field">
                  <span>{copy.wp29ApprovalRefLabel}</span>
                  <input type="text" className="form-control" value={approvalRef} onChange={(e) => setApprovalRef(e.target.value)} placeholder="CAB-WP29-001" />
                </label>
                <label className="workspace-field">
                  <span>{copy.wp29BackupRefLabel}</span>
                  <input type="text" className="form-control" value={backupRef} onChange={(e) => setBackupRef(e.target.value)} placeholder="MYSQL-SNAP-20261212" />
                </label>
                <div className="workspace-form-actions">
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy || approvalRef.trim().length < 4 || backupRef.trim().length < 4} onClick={() => void applyRepair()}>
                    {copy.wp29ApplyNonDestructiveRepairBtn}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="nidhi-table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.wp29TargetRecordCol}</th>
                <th>{copy.wp29DefectCategoryCol}</th>
                <th>{copy.wp29CorrectedReferenceCol}</th>
                <th>{copy.wp29ApprovalRefLabel}</th>
                <th>{copy.opsValueDate}</th>
              </tr>
            </thead>
            <tbody>
              {annotations.length === 0 ? (
                <tr><td colSpan={5}>{copy.wp29NoAnnotationsYet}</td></tr>
              ) : (
                annotations.map((ann) => (
                  <tr key={ann.id}>
                    <td>
                      <code>{ann.targetTable}</code>
                      <div className="workspace-cell-secondary">{ann.originalField} · {ann.targetRecordId.slice(0, 12)}…</div>
                    </td>
                    <td><StatusBadge status="PENDING" label={ann.defectCategory} /></td>
                    <td>
                      <div>{ann.correctedLabel ?? ann.correctedReference ?? copy.uiUnavailableLabel}</div>
                      {ann.correctedReference && (
                        <div className="workspace-cell-secondary">{ann.correctedReference}</div>
                      )}
                    </td>
                    <td><code>{ann.approvalRef}</code></td>
                    <td>{ann.annotatedAt.slice(0, 10)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
