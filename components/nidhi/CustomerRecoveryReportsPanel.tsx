'use client';

import { useState, type FormEvent } from 'react';
import {
  ActionButton,
  DataTable,
  ModalDialog,
  PanelCard,
  StatusBadge,
  type DataColumn,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type {
  ClassificationHistoryRecord,
  ProvisionBatchRecord,
  RecoveryFollowUpCase,
  TrackedExportJob,
} from '@/lib/nidhi/recoveryLifecycle';

type Props = {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  ready: boolean;
  businessDate: string;
  activeBranchId: string;
  recoveryAndExports: {
    classifications: ClassificationHistoryRecord[];
    provisionBatches: ProvisionBatchRecord[];
    followUps: RecoveryFollowUpCase[];
    trackedExports: TrackedExportJob[];
  };
  sendGovernanceCommand: (payload: Record<string, unknown>) => Promise<void>;
};

const EXPORT_FORM_ID = 'nidhi-tracked-export-form';

export default function CustomerRecoveryReportsPanel({
  copy,
  reviewerRole,
  ready,
  businessDate,
  activeBranchId,
  recoveryAndExports,
  sendGovernanceCommand,
}: Props) {
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const reportTypeLabel = (code: string) => {
    switch (code) {
      case 'AGED_ARREARS': return copy.recoveryReportAgedArrears;
      case 'PROVISIONING_REGISTER': return copy.recoveryReportProvisioning;
      case 'PNL_STATEMENT': return copy.recoveryReportPnl;
      case 'BALANCE_SHEET': return copy.recoveryReportBalanceSheet;
      case 'NDH3_WORKPAPER': return copy.recoveryReportNdh3;
      default: return code;
    }
  };

  async function handleTrackedExport(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await sendGovernanceCommand({
      command: 'createTrackedExport',
      reportType: String(fd.get('reportType') ?? 'AGED_ARREARS'),
      asOfDate: String(fd.get('asOfDate') ?? businessDate),
      branchId: activeBranchId,
      maskSensitiveFields: fd.get('maskSensitiveFields') === 'on',
    });
    setExportModalOpen(false);
  }

  const classificationColumns: DataColumn<ClassificationHistoryRecord>[] = [
    {
      key: 'loanCode',
      label: copy.loanCode,
      sortValue: (c) => c.loanCode,
      render: (c) => <code>{c.loanCode}</code>,
    },
    {
      key: 'bucket',
      label: copy.agingBucketLabel,
      sortValue: (c) => c.daysPastDue,
      render: (c) => `${c.agingBucket} (${c.daysPastDue}d)`,
    },
    {
      key: 'class',
      label: copy.assetClassLabel,
      sortValue: (c) => c.effectiveClass,
      render: (c) => (
        <StatusBadge
          status={c.effectiveClass === 'STANDARD' ? 'APPROVED' : 'PENDING'}
          tone={c.effectiveClass === 'STANDARD' ? 'success' : 'warning'}
          label={c.effectiveClass}
          size="sm"
        />
      ),
    },
    {
      key: 'provision',
      label: copy.recoveryProvisionPctCol,
      sortValue: (c) => Number(c.provisionRatePct),
      render: (c) => `${c.provisionRatePct}%`,
    },
  ];

  const exportColumns: DataColumn<TrackedExportJob>[] = [
    {
      key: 'reportType',
      label: copy.reportCode,
      sortValue: (job) => job.reportType,
      render: (job) => (
        <div className="nidhi-badge-pair">
          <span>{reportTypeLabel(job.reportType)}</span>
          {job.maskedSensitiveFields && (
            <StatusBadge status="APPROVED" tone="info" label={copy.recoveryMaskedBadge} size="sm" />
          )}
        </div>
      ),
    },
    {
      key: 'asOfDate',
      label: copy.forecastAsOf,
      sortValue: (job) => job.asOfDate,
      render: (job) => job.asOfDate,
    },
    {
      key: 'checksum',
      label: copy.exportChecksumLabel,
      render: (job) => <code>{job.checksum.slice(0, 14)}…</code>,
    },
    {
      key: 'expiresAt',
      label: copy.recoveryExpiresCol,
      sortValue: (job) => job.expiresAt,
      render: (job) => job.expiresAt.slice(0, 10),
    },
  ];

  return (
    <div className="workspace-stack">
      <PanelCard
        title={copy.recoveryAndExportsTab}
        icon="analytics"
        variant="elevated"
        headerAction={reviewerRole ? (
          <ActionButton
            variant="primary-pill"
            size="sm"
            icon="add_chart"
            disabled={!ready}
            onClick={() => setExportModalOpen(true)}
          >
            {copy.createTrackedExportAction}
          </ActionButton>
        ) : undefined}
      >
        <div className="workspace-stack">
          <div className="workspace-stack">
            <h3 className="nidhi-subhead">{copy.recoveryClassificationsTitle}</h3>
            <DataTable
              copy={copy}
              rows={recoveryAndExports.classifications}
              columns={classificationColumns}
              rowKey={(c) => `${c.loanId}-${c.asOfDate}`}
              caption={copy.recoveryClassificationsTitle}
              pageSize={10}
              emptyTitle={copy.uiNoRecords}
            />
          </div>

          <div className="workspace-stack">
            <h3 className="nidhi-subhead">{copy.recoveryTrackedExportsTitle}</h3>
            <DataTable
              copy={copy}
              rows={recoveryAndExports.trackedExports}
              columns={exportColumns}
              rowKey={(job) => job.exportId}
              caption={copy.recoveryTrackedExportsTitle}
              pageSize={10}
              emptyTitle={copy.uiNoRecords}
            />
          </div>
        </div>
      </PanelCard>

      {reviewerRole && (
        <ModalDialog
          open={exportModalOpen}
          onClose={() => setExportModalOpen(false)}
          title={copy.createTrackedExportAction}
          icon="add_chart"
          size="sm"
          closeLabel={copy.customerCloseBtn}
          footer={(
            <div className="nidhi-compact-modal-actions">
              <ActionButton variant="secondary" size="sm" onClick={() => setExportModalOpen(false)}>
                {copy.customerCloseBtn}
              </ActionButton>
              <ActionButton type="submit" form={EXPORT_FORM_ID} variant="primary-pill" size="sm" icon="download" disabled={!ready}>
                {copy.createTrackedExportAction}
              </ActionButton>
            </div>
          )}
        >
          <form id={EXPORT_FORM_ID} className="nidhi-modal-stack-sm" onSubmit={handleTrackedExport}>
            <label className="workspace-field">
              <span>{copy.reportCode}</span>
              <select name="reportType" className="form-control" defaultValue="AGED_ARREARS">
                <option value="AGED_ARREARS">{copy.recoveryReportAgedArrears}</option>
                <option value="PROVISIONING_REGISTER">{copy.recoveryReportProvisioning}</option>
                <option value="PNL_STATEMENT">{copy.recoveryReportPnl}</option>
                <option value="BALANCE_SHEET">{copy.recoveryReportBalanceSheet}</option>
                <option value="NDH3_WORKPAPER">{copy.recoveryReportNdh3}</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.forecastAsOf}</span>
              <input name="asOfDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="nidhi-modal-check-inline">
              <input name="maskSensitiveFields" type="checkbox" defaultChecked />
              <span>{copy.recoveryMaskPiiLabel}</span>
            </label>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
