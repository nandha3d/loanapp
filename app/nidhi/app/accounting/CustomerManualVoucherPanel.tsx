'use client';

import { useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';

type CoaAccount = {
  id: string;
  code: string;
  name: string;
  classType: string;
  subType: string | null;
  isSystem: boolean;
  isActive: boolean;
  postedLineCount: number;
  isRestrictedControl: boolean;
};

type ManualVoucherItem = {
  approvalId: string;
  entryId: string;
  amount: string;
  status: string;
  note: string | null;
  isOwnProposal: boolean;
  createdAt: string;
};

type ReconciliationDay = {
  businessDate: string;
  held: boolean;
  mismatchCount: number;
  orphanCount: number;
  checkedAt: string;
};

type FyCarryForwardItem = {
  approvalId: string;
  fiscalYear: string;
  status: string;
  note: string | null;
  createdAt: string;
};

export default function CustomerManualVoucherPanel({
  copy,
  businessDate,
  reviewerRole,
  busy,
  coaAccounts,
  manualVouchers,
  reconciliationDays,
  fyCarryForwards,
  send,
}: {
  copy: typeof en.nidhi;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  busy: boolean;
  coaAccounts: CoaAccount[];
  manualVouchers: ManualVoucherItem[];
  reconciliationDays: ReconciliationDay[];
  fyCarryForwards: FyCarryForwardItem[];
  send: (payload: Record<string, unknown>, message?: string, preview?: (value: unknown) => void) => Promise<void>;
}) {
  const activeCoa = coaAccounts.filter((a) => a.isActive);
  const [drAccountId, setDrAccountId] = useState(activeCoa[0]?.id ?? '');
  const [crAccountId, setCrAccountId] = useState(activeCoa[1]?.id ?? activeCoa[0]?.id ?? '');
  const [batchPreview, setBatchPreview] = useState<Record<string, unknown> | null>(null);
  const isMaker = reviewerRole === 'maker';
  const isChecker = reviewerRole === 'checker';

  function handleProposeVoucher(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const amount = String(fd.get('amount') ?? '').trim();
    void send({
      command: 'proposeManualVoucher',
      voucher: {
        entryDate: String(fd.get('entryDate') ?? businessDate),
        voucherRef: String(fd.get('voucherRef') ?? '').trim(),
        reason: String(fd.get('reason') ?? '').trim(),
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
        lines: [
          { accountId: drAccountId, debit: amount, credit: '0.00' },
          { accountId: crAccountId, debit: '0.00', credit: amount },
        ],
      },
    });
  }

  function handleCreateCoa(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const subType = String(fd.get('subType') ?? '').trim();
    void send({
      command: 'createCoaAccount',
      account: {
        code: String(fd.get('code') ?? '').trim(),
        name: String(fd.get('name') ?? '').trim(),
        classType: String(fd.get('classType') ?? 'expense'),
        ...(subType ? { subType } : {}),
      },
    });
  }

  return (
    <div className="workspace-stack">
      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-manual-voucher-title">
          <div className="card-header">
            <h2 id="customer-manual-voucher-title">{copy.customerManualVoucherTitle}</h2>
          </div>
          {isMaker ? (
            <form className="workspace-form-grid" onSubmit={handleProposeVoucher}>
              <label className="workspace-field">
                <span>{copy.customerVoucherRefLabel}</span>
                <input name="voucherRef" className="form-control" pattern="[a-z0-9][a-z0-9_.-]{0,127}" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="entryDate" type="date" className="form-control" defaultValue={businessDate} max={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerDebitLabel}</span>
                <select className="form-control" value={drAccountId} onChange={(e) => setDrAccountId(e.target.value)} required>
                  {activeCoa.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.code} &middot; {acc.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerCreditLabel}</span>
                <select className="form-control" value={crAccountId} onChange={(e) => setCrAccountId(e.target.value)} required>
                  {activeCoa.map((acc) => (
                    <option key={acc.id} value={acc.id}>{acc.code} &middot; {acc.name}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.quoteTotalDue}</span>
                <input name="amount" className="form-control" inputMode="decimal" required />
              </label>
              <label className="workspace-field">
                <span>{copy.fileChecksum}</span>
                <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.customerVoucherReasonLabel}</span>
                <input name="reason" className="form-control" minLength={3} maxLength={500} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerProposeVoucherBtn}</button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}

          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.quoteTotalDue}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {manualVouchers.map((v) => (
                  <tr key={v.approvalId}>
                    <td>{v.createdAt}</td>
                    <td>{v.amount}</td>
                    <td>
                      {v.status}
                      {v.note?.includes('[CONTROL_ACCOUNT]') && (
                        <span className="badge badge-pending"> {copy.customerControlOverrideBadge}</span>
                      )}
                    </td>
                    <td>
                      {isChecker && v.status === 'pending' && !v.isOwnProposal && (
                        <div className="workspace-row-actions">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busy}
                            onClick={() => void send({ command: 'approveManualVoucher', approvalId: v.approvalId })}
                          >
                            {copy.approveButton}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void send({
                              command: 'rejectManualVoucher',
                              approvalId: v.approvalId,
                              reason: 'Rejected by checker review',
                            })}
                          >
                            {copy.rejectButton}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-coa-manage-title">
          <div className="card-header">
            <h2 id="customer-coa-manage-title">{copy.customerCoaTitle}</h2>
          </div>
          {isMaker && (
            <form className="workspace-form-grid" onSubmit={handleCreateCoa}>
              <label className="workspace-field">
                <span>{copy.customerAccountCodeLabel}</span>
                <input name="code" className="form-control" pattern="[A-Za-z0-9_-]{2,24}" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerAccountNameLabel}</span>
                <input name="name" className="form-control" minLength={2} maxLength={120} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerAccountClassLabel}</span>
                <select name="classType" className="form-control" defaultValue="expense">
                  <option value="asset">asset</option>
                  <option value="liability">liability</option>
                  <option value="equity">equity</option>
                  <option value="income">income</option>
                  <option value="expense">expense</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerSubTypeLabel}</span>
                <input name="subType" className="form-control" maxLength={48} />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-secondary" disabled={busy}>{copy.customerCreateCoaBtn}</button>
              </div>
            </form>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerAccountCodeLabel}</th>
                  <th>{copy.customerAccountNameLabel}</th>
                  <th>{copy.customerPostedLinesLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {coaAccounts.map((acc) => (
                  <tr key={acc.id}>
                    <td>{acc.code}</td>
                    <td>{acc.name}</td>
                    <td>{acc.postedLineCount}</td>
                    <td>
                      {isChecker && acc.isActive && !acc.isSystem && acc.postedLineCount === 0 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busy}
                          onClick={() => void send({
                            command: 'deactivateCoaAccount',
                            accountId: acc.id,
                            reason: 'Unused ledger code retired',
                          })}
                        >
                          {copy.customerDeactivateCoaBtn}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-subledger-rec-title">
          <div className="card-header">
            <h2 id="customer-subledger-rec-title">{copy.customerSubledgerRecTitle}</h2>
          </div>
          {isChecker && (
            <form
              className="workspace-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                const date = String(new FormData(e.currentTarget).get('businessDate') ?? businessDate);
                void send({ command: 'runSubledgerReconciliation', businessDate: date });
              }}
            >
              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} max={businessDate} required />
              <button type="submit" className="btn btn-primary" disabled={busy}>{copy.customerRunRecBtn}</button>
            </form>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerRecHeldLabel}</th>
                </tr>
              </thead>
              <tbody>
                {reconciliationDays.map((day) => (
                  <tr key={day.businessDate}>
                    <td>{day.businessDate}</td>
                    <td>
                      <span className={`badge ${day.held ? 'badge-rejected' : 'badge-approved'}`}>
                        {day.held ? copy.customerRecHeldLabel : copy.customerRecClearLabel}
                      </span>
                    </td>
                    <td>{day.mismatchCount + day.orphanCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-fy-carry-title">
          <div className="card-header">
            <h2 id="customer-fy-carry-title">{copy.customerFyCarryForwardTitle}</h2>
          </div>
          {isMaker && (
            <form
              className="workspace-inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void send({
                  command: 'requestFyCarryForward',
                  fiscalYear: String(fd.get('fiscalYear') ?? '').trim(),
                  reason: String(fd.get('reason') ?? '').trim(),
                });
              }}
            >
              <input name="fiscalYear" className="form-control" placeholder="FY2026-27" pattern="FY\d{4}-\d{2}" required />
              <input name="reason" className="form-control" aria-label={copy.remarksLabel} minLength={2} maxLength={500} required />
              <button type="submit" className="btn btn-secondary" disabled={busy}>{copy.customerRequestCarryForwardBtn}</button>
            </form>
          )}
          {fyCarryForwards.map((item) => (
            <div key={item.approvalId} className="workspace-row-actions">
              <span>{item.fiscalYear} &middot; {item.status}</span>
              {isChecker && item.status === 'pending' && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void send({ command: 'approveFyCarryForward', approvalId: item.approvalId })}
                >
                  {copy.approveButton}
                </button>
              )}
            </div>
          ))}

          <div className="workspace-subtable">
            <h3>{copy.customerAccrualBatchTitle}</h3>
            {isChecker && (
              <form
                className="workspace-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const through = String(new FormData(e.currentTarget).get('through') ?? businessDate);
                  void send(
                    { command: 'runDepositAccrualBatch', through, dryRun: true },
                    undefined,
                    (val) => setBatchPreview((val as Record<string, unknown>) ?? null),
                  );
                }}
              >
                <input name="through" type="date" className="form-control" defaultValue={businessDate} max={businessDate} required />
                <button type="submit" className="btn btn-secondary" disabled={busy}>{copy.customerRunBatchDryRunBtn}</button>
              </form>
            )}
            {batchPreview && (
              <dl className="workspace-kv-list workspace-subtable">
                <div><dt>{copy.opsValueDate}</dt><dd>{String(batchPreview.through ?? '-')}</dd></div>
                <div><dt>{copy.quoteTotalDue}</dt><dd>{String(batchPreview.reconciledTotalAmount ?? '0.00')}</dd></div>
                <div><dt>{copy.statusLabel}</dt><dd>{String(batchPreview.totalActiveChecked ?? 0)}</dd></div>
              </dl>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
