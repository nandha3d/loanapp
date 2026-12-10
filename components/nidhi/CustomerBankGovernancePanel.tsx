'use client';

import type { FormEvent } from 'react';
import type { en } from '@/i18n/en';
import type { BankReconCloseRecord, RegisteredBankAccount } from '@/lib/nidhi/banking/bankGovernance';

type Props = {
  copy: typeof en.nidhi;
  reviewerRole: 'maker' | 'checker' | null;
  ready: boolean;
  businessDate: string;
  bankAccounts: RegisteredBankAccount[];
  reconciliations: BankReconCloseRecord[];
  runFinanceCommand: (payload: Record<string, unknown>, successMsg: string) => Promise<void>;
};

export default function CustomerBankGovernancePanel({
  copy,
  reviewerRole,
  ready,
  businessDate,
  bankAccounts,
  reconciliations,
  runFinanceCommand,
}: Props) {
  async function handleRegisterBank(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const customerId = String(fd.get('customerId') ?? '').trim();
    await runFinanceCommand(
      {
        command: 'proposeBankAccount',
        ownerType: String(fd.get('ownerType') ?? 'HOUSE_BANK'),
        ...(customerId ? { customerId } : {}),
        bankName: String(fd.get('bankName') ?? '').trim(),
        branchName: String(fd.get('branchName') ?? '').trim(),
        ifscCode: String(fd.get('ifscCode') ?? '').trim().toUpperCase(),
        accountNumber: String(fd.get('accountNumber') ?? '').trim(),
        accountHolderName: String(fd.get('accountHolderName') ?? '').trim(),
        ownershipEvidenceHash: String(fd.get('ownershipEvidenceHash') ?? '').trim(),
      },
      copy.registerBankAccountAction,
    );
  }

  async function handleProposeRecon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await runFinanceCommand(
      {
        command: 'proposeReconClose',
        bankAccountId: String(fd.get('bankAccountId') ?? ''),
        periodEndDate: String(fd.get('periodEndDate') ?? businessDate),
        openingBalance: String(fd.get('openingBalance') ?? '0.00').trim(),
        matchedCredits: String(fd.get('matchedCredits') ?? '0.00').trim(),
        matchedDebits: String(fd.get('matchedDebits') ?? '0.00').trim(),
        statementEndingBalance: String(fd.get('statementEndingBalance') ?? '0.00').trim(),
        unmatchedLineIds: [],
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      },
      copy.reconCloseAction,
    );
  }

  return (
    <section className="card workspace-panel">
      <div className="card-header">
        <h3>{copy.bankGovernanceTitle}</h3>
      </div>

      {reviewerRole === 'maker' && (
        <div className="workspace-stack">
          <form className="workspace-form-grid" onSubmit={handleRegisterBank}>
            <label className="workspace-field">
              <span>Account Type</span>
              <select name="ownerType" className="form-control" defaultValue="HOUSE_BANK">
                <option value="HOUSE_BANK">HOUSE_BANK</option>
                <option value="MEMBER_BENEFICIARY">MEMBER_BENEFICIARY</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>Bank Name</span>
              <input name="bankName" className="form-control" required defaultValue="State Bank of India" />
            </label>
            <label className="workspace-field">
              <span>Branch Name</span>
              <input name="branchName" className="form-control" required defaultValue="Chennai Main" />
            </label>
            <label className="workspace-field">
              <span>IFSC</span>
              <input name="ifscCode" className="form-control" required defaultValue="SBIN0000800" />
            </label>
            <label className="workspace-field">
              <span>Account Number</span>
              <input name="accountNumber" className="form-control" required defaultValue="109876543210" />
            </label>
            <label className="workspace-field">
              <span>Holder Name</span>
              <input name="accountHolderName" className="form-control" required defaultValue="NidhiCore Demo Ltd" />
            </label>
            <label className="workspace-field">
              <span>Evidence Hash</span>
              <input name="ownershipEvidenceHash" className="form-control" required defaultValue={'a'.repeat(64)} />
            </label>
            <button type="submit" className="btn btn-primary" disabled={!ready}>
              {copy.registerBankAccountAction}
            </button>
          </form>

          {bankAccounts.length > 0 && (
            <form className="workspace-form-grid" onSubmit={handleProposeRecon}>
              <label className="workspace-field">
                <span>Bank Account</span>
                <select name="bankAccountId" className="form-control" required>
                  {bankAccounts.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.bankName} ({b.maskedAccountNumber})
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>Period End</span>
                <input name="periodEndDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>Opening Balance</span>
                <input name="openingBalance" className="form-control" defaultValue="100000.00" required />
              </label>
              <label className="workspace-field">
                <span>Matched Credits</span>
                <input name="matchedCredits" className="form-control" defaultValue="25000.00" required />
              </label>
              <label className="workspace-field">
                <span>Matched Debits</span>
                <input name="matchedDebits" className="form-control" defaultValue="10000.00" required />
              </label>
              <label className="workspace-field">
                <span>Statement Ending</span>
                <input name="statementEndingBalance" className="form-control" defaultValue="115000.00" required />
              </label>
              <label className="workspace-field">
                <span>Evidence Hash</span>
                <input name="evidenceHash" className="form-control" required defaultValue={'b'.repeat(64)} />
              </label>
              <button type="submit" className="btn btn-secondary" disabled={!ready}>
                {copy.reconCloseAction}
              </button>
            </form>
          )}
        </div>
      )}

      <div className="table-container workspace-subtable">
        <table className="table">
          <thead>
            <tr>
              <th>Bank</th>
              <th>IFSC</th>
              <th>Account (Masked)</th>
              <th>Status</th>
              <th>{copy.uiActions}</th>
            </tr>
          </thead>
          <tbody>
            {bankAccounts.length === 0 ? (
              <tr><td colSpan={5}>{copy.uiNoRecords}</td></tr>
            ) : bankAccounts.map((b) => (
              <tr key={b.id}>
                <td>{b.bankName}</td>
                <td><code>{b.ifscCode}</code></td>
                <td><code>{b.maskedAccountNumber}</code></td>
                <td>{b.status}</td>
                <td>
                  {reviewerRole === 'checker' && b.status === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!ready}
                      onClick={() =>
                        runFinanceCommand({ command: 'approveBankAccount', accountId: b.id }, copy.approveButton)
                      }
                    >
                      {copy.approveButton}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {reconciliations.length > 0 && (
        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>Period End</th>
                <th>Computed Ending</th>
                <th>Statement Ending</th>
                <th>Status</th>
                <th>{copy.uiActions}</th>
              </tr>
            </thead>
            <tbody>
              {reconciliations.map((rec) => (
                <tr key={rec.id}>
                  <td>{rec.periodEndDate}</td>
                  <td>{rec.computedEndingBalance}</td>
                  <td>{rec.statementEndingBalance}</td>
                  <td>{rec.status}</td>
                  <td>
                    {reviewerRole === 'checker' && rec.status === 'PENDING_APPROVAL' && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!ready}
                        onClick={() =>
                          runFinanceCommand(
                            { command: 'approveReconClose', reconId: rec.id },
                            copy.approveReconCloseAction,
                          )
                        }
                      >
                        {copy.approveReconCloseAction}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
