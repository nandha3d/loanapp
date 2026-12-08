'use client';

import { useState } from 'react';
import type { en } from '@/i18n/en';
import type { getNidhiCustomerFinanceData, readNidhiCustomerAccountJournal } from '@/lib/nidhi/customerFinance';
import { NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';

type Data = Awaited<ReturnType<typeof getNidhiCustomerFinanceData>>;
type Journal = Awaited<ReturnType<typeof readNidhiCustomerAccountJournal>>;

export default function CustomerLedgerControls({
  copy, data, branchId, asOf, reviewer, busy, send,
}: {
  copy: typeof en.nidhi;
  data: Pick<Data, 'periods' | 'trialBalance' | 'canApproveWithholding' | 'canExportTrialBalance'>;
  branchId: string;
  asOf: string;
  reviewer: 'maker' | 'checker';
  busy: boolean;
  send: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const [accountId, setAccountId] = useState('');
  const [journal, setJournal] = useState<Journal | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  async function journalPage(cursor?: string) {
    setLoading(true);
    setError(false);
    try {
      const query = new URLSearchParams({ accountId, asOf, branchId, ...(cursor ? { cursor } : {}) });
      const response = await fetch(`${NIDHI_CUSTOMER_FINANCE_API_PATH}?${query}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('Journal unavailable');
      setJournal((await response.json()).data as Journal);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="workspace-grid-2">
      <section className="card workspace-panel" aria-labelledby="customer-ledger-journal">
        <header className="card-header"><h2 id="customer-ledger-journal">{copy.customerPostedJournal}</h2></header>
        <form className="workspace-inline-form" onSubmit={(event) => { event.preventDefault(); void journalPage(); }}>
          <label className="workspace-field"><span>{copy.customerAccountNameLabel}</span>
            <select name="account" className="form-control" value={accountId} disabled={loading}
              onChange={(event) => { setAccountId(event.target.value); setJournal(null); }} required>
              <option value="">{copy.customerNone}</option>
              {data.trialBalance.map((account) => <option value={account.id} key={account.id}>{account.code} · {account.name}</option>)}
            </select>
          </label>
          <button type="submit" className="btn btn-secondary" disabled={loading || !accountId}>{copy.search}</button>
        </form>
        {error && <p className="workspace-alert workspace-alert--error" role="alert">{copy.readError}</p>}
        {journal && <div className="table-container workspace-subtable">
          <table className="table">
            <thead><tr><th>{copy.customerPostingDateLabel}</th><th>{copy.customerJournalReference}</th>
              <th>{copy.customerDebitLabel}</th><th>{copy.customerCreditLabel}</th></tr></thead>
            <tbody>
              {journal.rows.length ? journal.rows.map((row) => (
                <tr key={row.id}><td>{row.date}</td><td>{row.entryNo ?? row.voucherType}</td><td>{row.debit}</td><td>{row.credit}</td></tr>
              )) : <tr><td colSpan={4}>{copy.customerNoPostedJournal}</td></tr>}
            </tbody>
          </table>
          {journal.nextCursor && <button type="button" className="btn btn-secondary" disabled={loading}
            onClick={() => void journalPage(journal.nextCursor ?? undefined)}>{copy.next}</button>}
        </div>}
      </section>
      <section className="card workspace-panel" aria-labelledby="customer-ledger-periods">
        <header className="card-header"><h2 id="customer-ledger-periods">{copy.customerAccountingPeriods}</h2></header>
        <div className="table-container">
          <table className="table">
            <thead><tr><th>{copy.customerAccountingPeriods}</th><th>{copy.statusLabel}</th><th>{copy.customerActionsLabel}</th></tr></thead>
            <tbody>{data.periods.map((period) => {
              const action = period.status === 'open' ? 'close' : 'reopen';
              const label = action === 'close' ? copy.customerPeriodClose : copy.customerPeriodReopen;
              return <tr key={period.id}>
                <td>{period.periodKey}</td><td>{period.status === 'open' ? copy.customerStatusActive : copy.customerPeriodClosed}</td>
                <td>
                  {reviewer === 'maker' && period.pending.length === 0 && ['open', 'closed'].includes(period.status) && (
                    <form className="workspace-inline-form" onSubmit={(event) => {
                      event.preventDefault();
                      const reason = String(new FormData(event.currentTarget).get('reason') ?? '');
                      void send({ command: 'requestPeriodChange', periodKey: period.periodKey, action, reason });
                    }}>
                      <input name="reason" className="form-control" aria-label={copy.remarksLabel} minLength={2} maxLength={500} required />
                      <button type="submit" className="btn btn-secondary" disabled={busy}>{label}</button>
                    </form>
                  )}
                  {period.pending.map((item) => (
                    <div key={item.id} className="workspace-row-actions">
                      <span>{item.note}</span>
                      {reviewer === 'checker' && data.canApproveWithholding && (
                        <button type="button" className="btn btn-primary" disabled={busy}
                          onClick={() => void send({
                            command: 'approvePeriodChange', periodKey: period.periodKey, action: item.action, approvalId: item.id,
                          })}>{copy.approveButton}</button>
                      )}
                    </div>
                  ))}
                </td>
              </tr>;
            })}</tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
