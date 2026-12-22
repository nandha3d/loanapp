'use client';

import { useState, type FormEvent } from 'react';
import {
  ActionButton,
  DataTable,
  InlineNotice,
  MetricStrip,
  ModalDialog,
  PanelCard,
  StatusBadge,
  type DataColumn,
  type MetricItem,
} from '@/components/nidhi/ui';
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

const REPAIR_FORM_ID = 'wp29-repair-form';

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
  const [repairModalOpen, setRepairModalOpen] = useState(false);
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

  async function applyRepair(e?: FormEvent) {
    if (e) e.preventDefault();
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
      setApprovalRef('');
      setBackupRef('');
      setRepairModalOpen(false);
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  const previewMetrics: MetricItem[] = previewReport
    ? [
        { id: 'inspected', label: copy.wp29InspectedCount, value: previewReport.inspected, icon: 'search', tone: 'info' },
        { id: 'pending', label: copy.wp29PendingRepairCount, value: previewReport.repaired, icon: 'build', tone: previewReport.repaired > 0 ? 'warning' : 'success' },
        { id: 'preserved', label: copy.wp29PreservedHistoricalCount, value: previewReport.skippedApprovedHistorical, icon: 'verified', tone: 'success' },
      ]
    : [];

  const columns: DataColumn<ProvenanceAnnotationItem>[] = [
    {
      key: 'target',
      label: copy.wp29TargetRecordCol,
      sortValue: (ann) => ann.targetTable,
      render: (ann) => (
        <div>
          <code>{ann.targetTable}</code>
          <div className="workspace-cell-secondary">{ann.originalField} · {ann.targetRecordId.slice(0, 12)}…</div>
        </div>
      ),
    },
    {
      key: 'defect',
      label: copy.wp29DefectCategoryCol,
      sortValue: (ann) => ann.defectCategory,
      render: (ann) => <StatusBadge status="PENDING" label={ann.defectCategory} size="sm" />,
    },
    {
      key: 'corrected',
      label: copy.wp29CorrectedReferenceCol,
      sortValue: (ann) => ann.correctedLabel ?? ann.correctedReference ?? '',
      render: (ann) => (
        <div>
          <div>{ann.correctedLabel ?? ann.correctedReference ?? copy.uiUnavailableLabel}</div>
          {ann.correctedReference && (
            <div className="workspace-cell-secondary">{ann.correctedReference}</div>
          )}
        </div>
      ),
    },
    {
      key: 'approvalRef',
      label: copy.wp29ApprovalRefLabel,
      sortValue: (ann) => ann.approvalRef ?? '',
      render: (ann) => <code>{ann.approvalRef ?? copy.customerNone}</code>,
    },
    {
      key: 'annotatedAt',
      label: copy.opsValueDate,
      sortValue: (ann) => ann.annotatedAt,
      render: (ann) => ann.annotatedAt.slice(0, 10),
    },
  ];

  return (
    <div className="workspace-stack" data-testid="wp29-provenance-panel">
      <PanelCard
        title={copy.wp29ProvenanceTitle}
        subtitle={copy.wp29ProvenanceSubtitle}
        icon="history_edu"
        variant="elevated"
        headerAction={(
          <div className="nidhi-compliance-inline-actions">
            <StatusBadge status="APPROVED" label={copy.wp29ImmutableHistoryPreservedLabel} />
            <ActionButton
              variant="secondary"
              size="sm"
              icon="preview"
              disabled={busy}
              onClick={() => void runDryRunPreview()}
            >
              {copy.wp29RunRepairPreviewBtn}
            </ActionButton>
          </div>
        )}
      >
        <div className="workspace-stack">
          <InlineNotice tone="info" message={copy.wp29ImmutableRepairNotice} />
          {notice && (
            <InlineNotice
              tone={notice.tone}
              message={notice.message}
              onDismiss={() => setNotice(null)}
              dismissLabel={copy.customerCloseBtn}
            />
          )}

          {previewReport && (
            <div className="workspace-stack">
              <MetricStrip items={previewMetrics} ariaLabel={copy.wp29ProvenanceTitle} variant="wave-compact" size="sm" />
              {reviewerRole === 'checker' && previewReport.repaired > 0 && (
                <div className="nidhi-compliance-inline-actions">
                  <ActionButton
                    variant="primary-pill"
                    size="sm"
                    icon="verified_user"
                    disabled={busy}
                    onClick={() => setRepairModalOpen(true)}
                  >
                    {copy.wp29ApplyNonDestructiveRepairBtn}
                  </ActionButton>
                </div>
              )}
            </div>
          )}

          <DataTable
            copy={copy}
            rows={annotations}
            columns={columns}
            rowKey={(ann) => ann.id}
            caption={copy.wp29ProvenanceTitle}
            pageSize={10}
            emptyTitle={copy.wp29NoAnnotationsYet}
          />
        </div>
      </PanelCard>

      {reviewerRole === 'checker' && (
        <ModalDialog
          open={repairModalOpen}
          onClose={() => setRepairModalOpen(false)}
          title={copy.wp29ApplyNonDestructiveRepairBtn}
          subtitle={copy.wp29ImmutableRepairNotice}
          icon="verified_user"
          size="sm"
          closeLabel={copy.customerCloseBtn}
          footer={(
            <div className="nidhi-compact-modal-actions">
              <ActionButton variant="secondary" size="sm" onClick={() => setRepairModalOpen(false)}>
                {copy.customerCloseBtn}
              </ActionButton>
              <ActionButton
                type="submit"
                form={REPAIR_FORM_ID}
                variant="primary-pill"
                size="sm"
                icon="check_circle"
                disabled={busy || approvalRef.trim().length < 4 || backupRef.trim().length < 4}
              >
                {copy.wp29ApplyNonDestructiveRepairBtn}
              </ActionButton>
            </div>
          )}
        >
          <form id={REPAIR_FORM_ID} onSubmit={applyRepair} className="nidhi-modal-stack-sm">
            <label className="workspace-field">
              <span>{copy.wp29ApprovalRefLabel}</span>
              <input
                type="text"
                className="form-control"
                value={approvalRef}
                onChange={(e) => setApprovalRef(e.target.value)}
                placeholder={copy.complianceFormPlaceholderApprovalRef}
                required
              />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29BackupRefLabel}</span>
              <input
                type="text"
                className="form-control"
                value={backupRef}
                onChange={(e) => setBackupRef(e.target.value)}
                placeholder={copy.complianceFormPlaceholderBackupRef}
                required
              />
            </label>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
