'use client';

import type { FormEvent } from 'react';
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

export default function CustomerRecoveryReportsPanel({
  copy,
  reviewerRole,
  ready,
  businessDate,
  activeBranchId,
  recoveryAndExports,
  sendGovernanceCommand,
}: Props) {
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
  }

  return (
    <div className="workspace-stack">
      <section className="card workspace-panel">
        <div className="card-header">
          <h3>{copy.recoveryAndExportsTab}</h3>
        </div>
        {reviewerRole && (
          <form className="workspace-form-grid" onSubmit={handleTrackedExport}>
            <label className="workspace-field">
              <span>{copy.reportCode}</span>
              <select name="reportType" className="form-control" defaultValue="AGED_ARREARS">
                <option value="AGED_ARREARS">AGED_ARREARS</option>
                <option value="PROVISIONING_REGISTER">PROVISIONING_REGISTER</option>
                <option value="PNL_STATEMENT">PNL_STATEMENT</option>
                <option value="BALANCE_SHEET">BALANCE_SHEET</option>
                <option value="NDH3_WORKPAPER">NDH3_WORKPAPER</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.forecastAsOf}</span>
              <input name="asOfDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>Mask PII</span>
              <input name="maskSensitiveFields" type="checkbox" defaultChecked />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!ready}>
              {copy.createTrackedExportAction}
            </button>
          </form>
        )}

        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.loanCode}</th>
                <th>{copy.agingBucketLabel}</th>
                <th>{copy.assetClassLabel}</th>
                <th>Provision %</th>
              </tr>
            </thead>
            <tbody>
              {recoveryAndExports.classifications.length === 0 ? (
                <tr><td colSpan={4}>{copy.uiNoRecords}</td></tr>
              ) : recoveryAndExports.classifications.map((c) => (
                <tr key={`${c.loanId}-${c.asOfDate}`}>
                  <td><code>{c.loanCode}</code></td>
                  <td>{c.agingBucket} ({c.daysPastDue}d)</td>
                  <td>{c.effectiveClass}</td>
                  <td>{c.provisionRatePct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.reportCode}</th>
                <th>{copy.forecastAsOf}</th>
                <th>{copy.exportChecksumLabel}</th>
                <th>Expires</th>
              </tr>
            </thead>
            <tbody>
              {recoveryAndExports.trackedExports.length === 0 ? (
                <tr><td colSpan={4}>{copy.uiNoRecords}</td></tr>
              ) : recoveryAndExports.trackedExports.map((job) => (
                <tr key={job.exportId}>
                  <td>{job.reportType}{job.maskedSensitiveFields ? ' (Masked)' : ''}</td>
                  <td>{job.asOfDate}</td>
                  <td><code>{job.checksum.slice(0, 14)}…</code></td>
                  <td>{job.expiresAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
