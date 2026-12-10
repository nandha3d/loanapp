'use client';

import { useState } from 'react';
import { StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { getNidhiCustomerDepositsData } from '@/lib/nidhi/customerDeposits';

type DepositsData = Awaited<ReturnType<typeof getNidhiCustomerDepositsData>>;

type RdScheduleRow = {
  id: string;
  sequence: number;
  dueDate: string;
  scheduledAmount: string;
  paidAmount: string;
  remainingAmount: string;
  status: 'PAID' | 'DUE' | 'UPCOMING' | 'OVERDUE';
  unpaidAmount: string;
  overdueDays: number;
  suggestedLateFee: string;
};

export default function CustomerDepositLifecyclePanel({
  copy,
  busy,
  ready,
  businessDate,
  reviewerRole,
  data,
  sendDepositCommand,
}: {
  copy: typeof en.nidhi;
  busy: boolean;
  ready: boolean;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: Pick<DepositsData, 'accounts' | 'settlements' | 'fdCertificates' | 'pendingGovernance'>;
  sendDepositCommand: (
    payload: Record<string, unknown>,
    options?: { onData?: (value: unknown) => void },
  ) => Promise<void>;
}) {
  const fdAccounts = data.accounts.filter((a) => a.kind === 'FD' && ['active', 'matured', 'closing'].includes(a.status));
  const rdAccounts = data.accounts.filter((a) => a.kind === 'RD' && ['funding_pending', 'active'].includes(a.status));
  const rejectableSettlements = data.settlements.filter((s) => ['QUOTED', 'REVIEW_REQUIRED'].includes(s.status));
  const pendingReschedules = data.pendingGovernance.filter((g) => g.entityType === 'nidhi_rd_reschedule');
  const [rdSchedule, setRdSchedule] = useState<RdScheduleRow[] | null>(null);

  return (
    <div className="workspace-grid-2">
      <section className="card workspace-panel" aria-labelledby="customer-fd-certs-title">
        <div className="card-header">
          <h2 id="customer-fd-certs-title">{copy.customerFdCertificatesTitle}</h2>
        </div>
        {fdAccounts.length > 0 && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              const amendmentReason = String(fd.get('amendmentReason') ?? '').trim();
              void sendDepositCommand({
                command: 'issueOrReprintFdCertificate',
                accountId: String(fd.get('accountId') ?? ''),
                mode: String(fd.get('mode') ?? 'ISSUE'),
                ...(amendmentReason ? { amendmentReason } : {}),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.opsAccountId}</span>
              <select name="accountId" className="form-control" required defaultValue={fdAccounts[0]?.id ?? ''}>
                {fdAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.accountNumber} &middot; {a.contractedAmount}
                  </option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerTraceKindLabel}</span>
              <select name="mode" className="form-control" defaultValue="ISSUE">
                <option value="ISSUE">{copy.customerIssueFdCertBtn}</option>
                <option value="REPRINT">{copy.customerReprintFdCertBtn}</option>
                {reviewerRole === 'checker' && <option value="AMEND">AMEND</option>}
              </select>
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerVoucherReasonLabel}</span>
              <input name="amendmentReason" className="form-control" minLength={3} />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {copy.customerIssueFdCertBtn}
              </button>
            </div>
          </form>
        )}
        {data.fdCertificates.length > 0 && (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerCertificateLabel}</th>
                  <th>{copy.opsAccountId}</th>
                  <th>{copy.shares}</th>
                  <th>{copy.customerTraceHashLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.fdCertificates.map((c) => (
                  <tr key={c.serialNumber}>
                    <td>{c.serialNumber} (×{c.reprintCount + 1})</td>
                    <td>{c.accountNumber}</td>
                    <td>{c.principal} @ {c.annualRate}%</td>
                    <td><code>{c.artifactHash.slice(0, 12)}…</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-fd-lien-title">
        <div className="card-header">
          <h2 id="customer-fd-lien-title">{copy.customerFdLienTitle}</h2>
        </div>
        {reviewerRole === 'checker' && fdAccounts.length > 0 ? (
          <div className="workspace-stack">
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void sendDepositCommand({
                  command: 'placeFdLien',
                  accountId: String(fd.get('accountId') ?? ''),
                  referenceId: String(fd.get('referenceId') ?? '').trim(),
                  amount: String(fd.get('amount') ?? '').trim(),
                  reason: String(fd.get('reason') ?? '').trim(),
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.opsAccountId}</span>
                <select name="accountId" className="form-control" required defaultValue={fdAccounts[0]?.id ?? ''}>
                  {fdAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.accountNumber} ({a.encumbered ? 'LIEN' : a.contractedAmount})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="referenceId" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPostedPrincipalLabel}</span>
                <input name="amount" className="form-control" inputMode="decimal" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerVoucherReasonLabel}</span>
                <input name="reason" className="form-control" minLength={3} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                  {copy.customerPlaceLienBtn}
                </button>
              </div>
            </form>

            {fdAccounts.length > 1 && (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void sendDepositCommand({
                    command: 'substituteFdLien',
                    fromAccountId: String(fd.get('fromAccountId') ?? ''),
                    toAccountId: String(fd.get('toAccountId') ?? ''),
                    referenceId: String(fd.get('referenceId') ?? '').trim(),
                    reason: String(fd.get('reason') ?? '').trim(),
                    evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                  });
                }}
              >
                <label className="workspace-field">
                  <span>{copy.customerFromMemberLabel}</span>
                  <select name="fromAccountId" className="form-control" required defaultValue={fdAccounts[0]?.id ?? ''}>
                    {fdAccounts.map((a) => <option key={a.id} value={a.id}>{a.accountNumber}</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerToMemberLabel}</span>
                  <select name="toAccountId" className="form-control" required defaultValue={fdAccounts[1]?.id ?? ''}>
                    {fdAccounts.map((a) => <option key={a.id} value={a.id}>{a.accountNumber}</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="referenceId" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerVoucherReasonLabel}</span>
                  <input name="reason" className="form-control" minLength={3} required />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerSubstituteLienBtn}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
        )}
      </section>

      {reviewerRole === 'checker' && rejectableSettlements.length > 0 && (
        <section className="card workspace-panel" aria-labelledby="customer-reject-settlement-title">
          <div className="card-header">
            <h2 id="customer-reject-settlement-title">{copy.customerRejectSettlementBtn}</h2>
          </div>
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void sendDepositCommand({
                command: 'rejectSettlement',
                settlementId: String(fd.get('settlementId') ?? ''),
                reason: String(fd.get('reason') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.settlements}</span>
              <select name="settlementId" className="form-control" required defaultValue={rejectableSettlements[0]?.id ?? ''}>
                {rejectableSettlements.map((s) => (
                  <option key={s.id} value={s.id}>{s.accountNumber} &middot; {s.settlementType} ({s.netPayable})</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerVoucherReasonLabel}</span>
              <input name="reason" className="form-control" minLength={3} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                {copy.customerRejectSettlementBtn}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="card workspace-panel workspace-field--full" aria-labelledby="customer-rd-schedule-title">
        <div className="card-header">
          <h2 id="customer-rd-schedule-title">{copy.customerRdScheduleTitle}</h2>
        </div>
        {rdAccounts.length > 0 ? (
          <div className="workspace-stack">
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void sendDepositCommand(
                  {
                    command: 'getRdScheduleStatus',
                    accountId: String(fd.get('accountId') ?? ''),
                    businessDate: String(fd.get('businessDate') ?? businessDate),
                  },
                  { onData: (rows) => setRdSchedule(rows as RdScheduleRow[]) },
                );
              }}
            >
              <label className="workspace-field">
                <span>{copy.opsAccountId}</span>
                <select name="accountId" className="form-control" required defaultValue={rdAccounts[0]?.id ?? ''}>
                  {rdAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.accountNumber} ({a.tenureMonths}m)</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                  {copy.customerLoadRdScheduleBtn}
                </button>
              </div>
            </form>

            {rdSchedule && (
              <div className="table-container">
                <table className="table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{copy.opsValueDate}</th>
                      <th>{copy.customerPostedPrincipalLabel}</th>
                      <th>{copy.customerInstallmentOrPrincipalLabel}</th>
                      <th>{copy.complianceStatus}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rdSchedule.map((row) => (
                      <tr key={row.id}>
                        <td>{row.sequence}</td>
                        <td>{row.dueDate}</td>
                        <td>{row.scheduledAmount}</td>
                        <td>{row.paidAmount} / {row.remainingAmount}</td>
                        <td>
                          <StatusBadge
                            status={row.status === 'PAID' ? 'approved' : row.status === 'OVERDUE' ? 'rejected' : 'pending'}
                            label={row.overdueDays > 0 ? `${row.status} (${row.overdueDays}d)` : row.status}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {reviewerRole === 'maker' && (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void sendDepositCommand({
                    command: 'proposeRdReschedule',
                    accountId: String(fd.get('accountId') ?? ''),
                    shiftDays: Number(fd.get('shiftDays') ?? 7),
                    reason: String(fd.get('reason') ?? '').trim(),
                    evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                  });
                }}
              >
                <label className="workspace-field">
                  <span>{copy.opsAccountId}</span>
                  <select name="accountId" className="form-control" required defaultValue={rdAccounts[0]?.id ?? ''}>
                    {rdAccounts.map((a) => <option key={a.id} value={a.id}>{a.accountNumber}</option>)}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.tenureMonths} (+d)</span>
                  <input name="shiftDays" type="number" min={1} max={180} defaultValue={7} className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerVoucherReasonLabel}</span>
                  <input name="reason" className="form-control" minLength={3} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerProposeRescheduleBtn}
                  </button>
                </div>
              </form>
            )}

            {reviewerRole === 'checker' && pendingReschedules.length > 0 && (
              <form
                className="workspace-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void sendDepositCommand({
                    command: 'approveRdReschedule',
                    approvalId: String(fd.get('approvalId') ?? ''),
                  });
                }}
              >
                <select name="approvalId" className="form-control" required defaultValue={pendingReschedules[0]?.id ?? ''}>
                  {pendingReschedules.map((g) => <option key={g.id} value={g.id}>{g.entityId} &middot; {g.id.slice(0, 10)}</option>)}
                </select>
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.approveButton}</button>
              </form>
            )}
          </div>
        ) : (
          <p className="workspace-muted">{copy.noDeposits}</p>
        )}
      </section>
    </div>
  );
}
