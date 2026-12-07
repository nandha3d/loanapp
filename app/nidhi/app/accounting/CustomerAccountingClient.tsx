'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';

type FinanceData = {
  summary: {
    coaCount: number;
    openPeriods: number;
    totalDebit: string;
    totalCredit: string;
    isBalanced: boolean;
    payoutBatches: number;
    tallyManifests: number;
  };
  trialBalance: {
    id: string;
    code: string;
    name: string;
    classType: string;
    debit: string;
    credit: string;
  }[];
  periods: { id: string; periodKey: string; fiscalYear: string; status: string }[];
  payoutBatches: {
    id: string;
    batchKey: string;
    payoutType: string;
    businessDate: string;
    status: string;
    itemCount: number;
    totalGross: string;
    totalTax: string;
    totalNet: string;
  }[];
  bankExports: {
    id: string;
    fileFormat: string;
    fileHash: string;
    controlCount: number;
    controlSum: string;
    exportedAt: string;
  }[];
  tallyManifests: {
    id: string;
    periodFrom: string;
    periodTo: string;
    voucherCount: number;
    totalDebit: string;
    totalCredit: string;
    fileHash: string;
  }[];
};

export default function CustomerAccountingClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: FinanceData;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);

  async function exportTally(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_FINANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'exportTallyManifest',
          manifest: {
            from: String(fd.get('from') ?? businessDate),
            to: String(fd.get('to') ?? businessDate),
            ledgerVersion: 'nidhi-v3-sandbox',
          },
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.customerNavAccounting}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">account_balance</span>
          <div><h2 className="stat-label">{copy.customerCoaTitle}</h2><p className="stat-value">{numbers.format(data.summary.coaCount)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">event_note</span>
          <div><h2 className="stat-label">{copy.customerOpenPeriodsLabel}</h2><p className="stat-value">{numbers.format(data.summary.openPeriods)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">balance</span>
          <div>
            <h2 className="stat-label">{copy.customerTrialBalanceTitle}</h2>
            <p className="stat-value">{data.summary.isBalanced ? copy.customerBalancedLabel : copy.customerUnbalancedLabel}</p>
          </div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">description</span>
          <div><h2 className="stat-label">{copy.bankingAndTally}</h2><p className="stat-value">{numbers.format(data.summary.tallyManifests)}</p></div>
        </article>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-trial-balance-title">
        <div className="card-header">
          <h2 id="customer-trial-balance-title">{copy.customerTrialBalanceTitle}</h2>
          <span className={`badge ${data.summary.isBalanced ? 'badge-approved' : 'badge-rejected'}`}>
            {data.summary.totalDebit} / {data.summary.totalCredit}
          </span>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.customerAccountCodeLabel}</th>
                <th>{copy.fullNameLabel}</th>
                <th>{copy.customerAccountClassLabel}</th>
                <th>{copy.customerDebitLabel}</th>
                <th>{copy.customerCreditLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.trialBalance.map((row) => (
                <tr key={row.id}>
                  <td>{row.code}</td>
                  <td>{row.name}</td>
                  <td>{row.classType}</td>
                  <td>{row.debit}</td>
                  <td>{row.credit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-payout-batches-title">
          <div className="card-header">
            <h2 id="customer-payout-batches-title">{copy.payouts}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.payoutBatchKey}</th>
                  <th>{copy.itemCount}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.payoutBatches.length === 0 ? (
                  <tr><td colSpan={4}>{copy.noPayoutBatches}</td></tr>
                ) : data.payoutBatches.map((b) => (
                  <tr key={b.id}>
                    <td>{b.batchKey}</td>
                    <td>{numbers.format(b.itemCount)}</td>
                    <td>{b.totalNet}</td>
                    <td>{b.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-tally-export-title">
          <div className="card-header">
            <h2 id="customer-tally-export-title">{copy.bankingAndTally}</h2>
          </div>
          {reviewerRole === 'checker' ? (
            <form className="workspace-form-grid" onSubmit={(e) => void exportTally(e)}>
              <label className="workspace-field">
                <span>{copy.customerPeriodFromLabel}</span>
                <input name="from" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodToLabel}</span>
                <input name="to" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {copy.customerExportTallyBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.itemCount}</th>
                  <th>{copy.fileChecksum}</th>
                </tr>
              </thead>
              <tbody>
                {data.tallyManifests.length === 0 ? (
                  <tr><td colSpan={3}>{copy.noBankingManifests}</td></tr>
                ) : data.tallyManifests.map((m) => (
                  <tr key={m.id}>
                    <td>{m.periodFrom} - {m.periodTo}</td>
                    <td>{numbers.format(m.voucherCount)}</td>
                    <td>{m.fileHash.slice(0, 12)}...</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
