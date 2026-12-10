'use client';

import type { FormEvent } from 'react';
import type { en } from '@/i18n/en';
import type { VaultDrawerTransferRecord } from '@/lib/nidhi/tellerCustodyOps';

type Props = {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  ready: boolean;
  businessDate: string;
  transfers: VaultDrawerTransferRecord[];
  staffUsers: { id: string; username: string }[];
  runTellerCommand: (payload: Record<string, unknown>, successMsg: string) => Promise<void>;
};

export default function CustomerCashTransferPanel({
  copy,
  reviewerRole,
  ready,
  businessDate,
  transfers,
  staffUsers,
  runTellerCommand,
}: Props) {
  async function handlePropose(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await runTellerCommand(
      {
        command: 'proposeCashTransfer',
        transferRef: String(fd.get('transferRef') ?? '').trim(),
        direction: String(fd.get('direction') ?? 'VAULT_TO_DRAWER'),
        fromHolderId: String(fd.get('fromHolderId') ?? ''),
        toHolderId: String(fd.get('toHolderId') ?? ''),
        amount: String(fd.get('amount') ?? '').trim(),
        businessDate: String(fd.get('businessDate') ?? businessDate),
        notes: String(fd.get('notes') ?? '').trim(),
      },
      copy.cashTransferTitle,
    );
  }

  return (
    <section className="card workspace-panel">
      <div className="card-header">
        <h3>{copy.cashTransferTitle}</h3>
      </div>
      {reviewerRole && staffUsers.length >= 2 && (
        <form className="workspace-form-grid" onSubmit={handlePropose}>
          <label className="workspace-field">
            <span>{copy.transferRefLabel}</span>
            <input name="transferRef" className="form-control" required placeholder="XFER-001" />
          </label>
          <label className="workspace-field">
            <span>Direction</span>
            <select name="direction" className="form-control" defaultValue="VAULT_TO_DRAWER">
              <option value="VAULT_TO_DRAWER">VAULT_TO_DRAWER</option>
              <option value="DRAWER_TO_VAULT">DRAWER_TO_VAULT</option>
            </select>
          </label>
          <label className="workspace-field">
            <span>From Holder</span>
            <select name="fromHolderId" className="form-control" required defaultValue={staffUsers[0]?.id}>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.username}</option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>To Holder</span>
            <select name="toHolderId" className="form-control" required defaultValue={staffUsers[1]?.id}>
              {staffUsers.map((u) => (
                <option key={u.id} value={u.id}>{u.username}</option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.netPayable}</span>
            <input name="amount" className="form-control" required defaultValue="5000.00" />
          </label>
          <label className="workspace-field">
            <span>Notes</span>
            <input name="notes" className="form-control" required defaultValue="Opening drawer float" />
          </label>
          <input type="hidden" name="businessDate" value={businessDate} />
          <button type="submit" className="btn btn-primary" disabled={!ready}>
            {copy.cashTransferTitle}
          </button>
        </form>
      )}

      <div className="table-container workspace-subtable">
        <table className="table">
          <thead>
            <tr>
              <th>{copy.transferRefLabel}</th>
              <th>Direction</th>
              <th>{copy.netPayable}</th>
              <th>Status</th>
              <th>{copy.uiActions}</th>
            </tr>
          </thead>
          <tbody>
            {transfers.length === 0 ? (
              <tr><td colSpan={5}>{copy.uiNoRecords}</td></tr>
            ) : transfers.map((tr) => (
              <tr key={tr.transferRef}>
                <td><code>{tr.transferRef}</code></td>
                <td>{tr.direction}</td>
                <td>{tr.amount}</td>
                <td>{tr.status}</td>
                <td>
                  {reviewerRole === 'checker' && tr.status === 'PENDING_ACCEPTANCE' && (
                    <div className="workspace-inline-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!ready}
                        onClick={() =>
                          runTellerCommand(
                            { command: 'actCashTransfer', transferRef: tr.transferRef, decision: 'ACCEPT' },
                            copy.acceptTransferAction,
                          )
                        }
                      >
                        {copy.acceptTransferAction}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={!ready}
                        onClick={() =>
                          runTellerCommand(
                            {
                              command: 'actCashTransfer',
                              transferRef: tr.transferRef,
                              decision: 'REJECT',
                              reason: 'Count mismatch',
                            },
                            copy.rejectTransferAction,
                          )
                        }
                      >
                        {copy.rejectTransferAction}
                      </button>
                    </div>
                  )}
                  {tr.status === 'REJECTED' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      disabled={!ready}
                      onClick={() =>
                        runTellerCommand(
                          { command: 'actCashTransfer', transferRef: tr.transferRef, decision: 'ACKNOWLEDGE_RETURN' },
                          copy.acknowledgeReturnAction,
                        )
                      }
                    >
                      {copy.acknowledgeReturnAction}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
