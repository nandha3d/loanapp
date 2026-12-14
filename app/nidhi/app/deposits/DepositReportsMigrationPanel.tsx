'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';
import {
  type DepositCommandRunner,
  type DepositCopy,
  type DepositsWorkspaceData,
} from './depositTypes';

const DEPOSIT_REPORT_CODES = [
  'FD_RD_DEPOSIT_LEDGER',
  'RD_ARREARS_AGEING',
  'UPCOMING_MATURITIES',
  'DEPOSIT_INTEREST_SUMMARY',
  'PRODUCT_VERSION_USAGE',
] as const;

export default function DepositReportsMigrationPanel({
  copy,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
  busy,
  runCommand,
}: {
  copy: DepositCopy;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: DepositsWorkspaceData;
  busy: boolean;
  runCommand: DepositCommandRunner;
}) {
  const d = copy.dep;
  const [batchRef, setBatchRef] = useState(`mig-${businessDate.replace(/-/g, '')}`);
  const [legacyCsv, setLegacyCsv] = useState(
    'externalRef,memberNumber,kind,openedOn,tenureMonths,principalOrMonthly,annualRate,maskedIdentity\nLEGACY-FD-01,MEM-0001,FD,2026-04-02,12,50000.00,9.50,\nLEGACY-BAD-02,,FD,2026-04-02,12,5000.00,9.50,123456',
  );

  function parseCsvRows(csv: string) {
    const lines = csv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dataLines = lines[0]?.toLowerCase().includes('externalref') ? lines.slice(1) : lines;
    return dataLines.map((line, i) => {
      const cols = line.split(',').map((c) => c.trim());
      const legacyRef = cols[0] || `LEG-ROW-${i + 1}`;
      const memberNumber = cols[1] || undefined;
      const kind = cols[2]?.toUpperCase() === 'RD' ? ('RD' as const) : ('FD' as const);
      const openingDate = /^\d{4}-\d{2}-\d{2}$/.test(cols[3] ?? '') ? cols[3]! : '2026-04-02';
      const tenureMonths = Number.parseInt(cols[4] ?? '12', 10) || 12;
      const amtRaw = Number.parseFloat(cols[5] ?? '5000');
      const monthlyOrOpeningAmount = (Number.isFinite(amtRaw) && amtRaw > 0 ? amtRaw : 5000).toFixed(2);
      const annualRatePct = cols[6] || undefined;
      const maskedIdentityRef = cols[7] || undefined;
      return {
        rowRef: `row-${i + 1}`,
        kind,
        legacyAccountRef: legacyRef,
        ...(memberNumber ? { memberNumber } : {}),
        ...(maskedIdentityRef ? { maskedIdentityRef } : {}),
        openingDate,
        monthlyOrOpeningAmount,
        tenureMonths,
        ...(annualRatePct ? { annualRatePct } : {}),
      };
    });
  }

  return (
    <div className="workspace-stack">
      <div className="dep-card">
        <h2>{d.reportsExportsTitle}</h2>
        <div className="dep-grid-3">
          {DEPOSIT_REPORT_CODES.map((code) => (
            <div key={code} className="dep-card">
              <strong>{code}</strong>
              <a
                className="btn btn-secondary btn-sm"
                href={`${NIDHI_CUSTOMER_FINANCE_API_PATH}?branch=${encodeURIComponent(activeBranchId)}&report=${encodeURIComponent(code)}&asOf=${encodeURIComponent(businessDate)}`}
                download
              >
                {d.downloadCsvBtn}
              </a>
            </div>
          ))}
        </div>
      </div>

      <div className="dep-card">
        <h2>{d.legacyMigrationTitle}</h2>
        <p className="workspace-cell-secondary">{d.legacyMigrationSub}</p>
        <div className="workspace-form-grid">
          <label className="workspace-field">
            <span>Batch Ref</span>
            <input className="form-control" value={batchRef} onChange={(e) => setBatchRef(e.target.value)} />
          </label>
          <label className="workspace-field workspace-field--full">
            <span>Legacy CSV (Anonymized opening contracts & accrued cutoff)</span>
            <textarea className="form-control" rows={4} value={legacyCsv} onChange={(e) => setLegacyCsv(e.target.value)} />
          </label>
        </div>
        {reviewerRole === 'maker' && (
          <div className="workspace-row-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !legacyCsv.trim()}
              onClick={() => void runCommand({
                command: 'dryRunLegacyMigration',
                input: {
                  batchRef: batchRef.trim(),
                  rows: parseCsvRows(legacyCsv),
                },
              }, { successMessage: copy.dividendSaved })}
            >
              {d.dryRunMigrationBtn}
            </button>
          </div>
        )}

        {data.migrationBatches.length > 0 && (
          <div className="nidhi-table-scroll">
            <table className="nidhi-table">
              <thead>
                <tr>
                  <th>Batch Ref</th>
                  <th className="nidhi-num">Total</th>
                  <th className="nidhi-num">Matched</th>
                  <th className="nidhi-num">Quarantined</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.migrationBatches.map((m) => (
                  <tr key={m.id}>
                    <td><code>{m.batchRef}</code></td>
                    <td className="nidhi-num">{m.totalRows}</td>
                    <td className="nidhi-num">{m.matchedRows}</td>
                    <td className="nidhi-num">{m.quarantinedRows}</td>
                    <td><StatusBadge status={m.status === 'APPROVED' ? 'APPROVED' : m.status === 'QUARANTINED' ? 'BLOCKED' : 'PENDING'} label={m.status} /></td>
                    <td>
                      {reviewerRole === 'checker' && (m.status === 'DRY_RUN_READY' || m.status === 'QUARANTINED') && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busy}
                          onClick={() => void runCommand({
                            command: 'approveLegacyMigration',
                            batchId: m.id,
                            allowSkipQuarantined: true,
                          }, { successMessage: d.approvalRecordedBadge })}
                        >
                          {d.approveMigrationBtn}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
