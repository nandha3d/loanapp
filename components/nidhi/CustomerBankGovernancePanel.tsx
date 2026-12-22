'use client';

import { useState, type FormEvent } from 'react';
import { ActionButton, DataTable, InlineNotice, ModalDialog, StatusBadge } from '@/components/nidhi/ui';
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
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [reconModalOpen, setReconModalOpen] = useState(false);
  const [ownerType, setOwnerType] = useState<'HOUSE_BANK' | 'MEMBER_BENEFICIARY'>('HOUSE_BANK');

  async function handleRegisterBank(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const customerId = String(fd.get('customerId') ?? '').trim();
    await runFinanceCommand(
      {
        command: 'proposeBankAccount',
        ownerType,
        ...(customerId ? { customerId } : {}),
        bankName: String(fd.get('bankName') ?? '').trim(),
        branchName: String(fd.get('branchName') ?? '').trim(),
        ifscCode: String(fd.get('ifscCode') ?? '').trim().toUpperCase(),
        accountNumber: String(fd.get('accountNumber') ?? '').trim(),
        accountHolderName: String(fd.get('accountHolderName') ?? '').trim(),
      },
      copy.registerBankAccountAction,
    );
    setBankModalOpen(false);
  }

  async function handleProposeRecon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    await runFinanceCommand(
      {
        command: 'proposeReconClose',
        bankAccountId: String(fd.get('bankAccountId') ?? ''),
        periodEndDate: String(fd.get('periodEndDate') ?? businessDate),
        openingBalance: String(fd.get('openingBalance') ?? '').trim(),
        matchedCredits: String(fd.get('matchedCredits') ?? '').trim(),
        matchedDebits: String(fd.get('matchedDebits') ?? '').trim(),
        statementEndingBalance: String(fd.get('statementEndingBalance') ?? '').trim(),
        unmatchedLineIds: [],
      },
      copy.reconCloseAction,
    );
    setReconModalOpen(false);
  }

  return (
    <section className="card workspace-panel" aria-labelledby="customer-bank-governance-title">
      <div className="card-header">
        <h2 id="customer-bank-governance-title">{copy.bankGovernanceTitle}</h2>
        {reviewerRole === 'maker' && (
          <div className="nidhi-acc-actions-cell">
            <ActionButton
              type="button"
              variant="primary-pill"
              size="sm"
              icon="add"
              disabled={!ready}
              onClick={() => setBankModalOpen(true)}
            >
              {copy.registerBankAccountAction}
            </ActionButton>
            {bankAccounts.length > 0 && (
              <ActionButton
                type="button"
                variant="outline-pill"
                size="sm"
                icon="fact_check"
                disabled={!ready}
                onClick={() => setReconModalOpen(true)}
              >
                {copy.reconCloseAction}
              </ActionButton>
            )}
          </div>
        )}
      </div>

      {reviewerRole === null && (
        <InlineNotice tone="info" message={copy.accountingReadOnlyNotice} />
      )}

      <DataTable
        copy={copy}
        rows={bankAccounts}
        rowKey={(b) => b.id}
        caption={copy.bankGovernanceTitle}
        emptyTitle={copy.uiNoRecords}
        columns={[
          { key: 'bank', label: copy.customerBankNameLabel, sortValue: (b) => b.bankName, render: (b) => b.bankName },
          {
            key: 'owner',
            label: copy.bankOwnerTypeLabel,
            sortValue: (b) => b.ownerType,
            render: (b) => (b.ownerType === 'HOUSE_BANK' ? copy.bankOwnerHouse : copy.bankOwnerMember),
          },
          { key: 'ifsc', label: copy.bankIfscLabel, render: (b) => <code>{b.ifscCode}</code> },
          { key: 'acct', label: copy.bankMaskedAccountLabel, render: (b) => <code>{b.maskedAccountNumber}</code> },
          {
            key: 'status',
            label: copy.statusLabel,
            sortValue: (b) => b.status,
            render: (b) => (
              <StatusBadge
                status={b.status}
                label={b.status === 'APPROVED' ? copy.policyApproved : copy.policyPending}
                size="sm"
              />
            ),
          },
          {
            key: 'actions',
            label: copy.customerActionsCol,
            render: (b) =>
              reviewerRole === 'checker' && b.status === 'PENDING_APPROVAL' ? (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={!ready}
                  onClick={() =>
                    void runFinanceCommand({ command: 'approveBankAccount', accountId: b.id }, copy.approveButton)
                  }
                >
                  {copy.approveButton}
                </button>
              ) : (
                <span>—</span>
              ),
          },
        ]}
      />

      {reconciliations.length > 0 && (
        <div className="nidhi-acc-section-gap">
          <DataTable
            copy={copy}
            rows={reconciliations}
            rowKey={(r) => r.id}
            caption={copy.reconCloseAction}
            emptyTitle={copy.uiNoRecords}
            columns={[
              { key: 'periodEnd', label: copy.reconPeriodEndLabel, sortValue: (r) => r.periodEndDate, render: (r) => r.periodEndDate },
              { key: 'computed', label: copy.reconComputedEndingLabel, align: 'right', render: (r) => r.computedEndingBalance },
              { key: 'statement', label: copy.reconStatementEndingLabel, align: 'right', render: (r) => r.statementEndingBalance },
              {
                key: 'status',
                label: copy.statusLabel,
                sortValue: (r) => r.status,
                render: (r) => (
                  <StatusBadge
                    status={r.status}
                    label={r.status === 'CLOSED' ? copy.customerPeriodClosed : copy.policyPending}
                    size="sm"
                  />
                ),
              },
              {
                key: 'actions',
                label: copy.customerActionsCol,
                render: (r) =>
                  reviewerRole === 'checker' && r.status === 'PENDING_APPROVAL' ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      disabled={!ready}
                      onClick={() =>
                        void runFinanceCommand(
                          { command: 'approveReconClose', reconId: r.id },
                          copy.approveReconCloseAction,
                        )
                      }
                    >
                      {copy.approveReconCloseAction}
                    </button>
                  ) : (
                    <span>—</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      <ModalDialog
        open={bankModalOpen}
        onClose={() => setBankModalOpen(false)}
        title={copy.registerBankAccountAction}
        icon="account_balance"
        size="md"
        closeLabel={copy.uiClose}
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setBankModalOpen(false)}>
              {copy.uiCancel}
            </button>
            <button type="submit" form="nidhi-register-bank-form" className="btn btn-primary btn-sm" disabled={!ready}>
              {copy.saveBtn}
            </button>
          </>
        }
      >
        <form id="nidhi-register-bank-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--2" onSubmit={handleRegisterBank}>
          <label className="workspace-field">
            <span>{copy.bankOwnerTypeLabel}</span>
            <select
              name="ownerType"
              className="form-control"
              value={ownerType}
              onChange={(e) => setOwnerType(e.target.value as 'HOUSE_BANK' | 'MEMBER_BENEFICIARY')}
            >
              <option value="HOUSE_BANK">{copy.bankOwnerHouse}</option>
              <option value="MEMBER_BENEFICIARY">{copy.bankOwnerMember}</option>
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.customerBankNameLabel}</span>
            <input name="bankName" className="form-control" minLength={2} maxLength={120} required />
          </label>
          <label className="workspace-field">
            <span>{copy.bankBranchNameLabel}</span>
            <input name="branchName" className="form-control" minLength={2} maxLength={120} required />
          </label>
          <label className="workspace-field">
            <span>{copy.bankIfscLabel}</span>
            <input name="ifscCode" className="form-control" minLength={11} maxLength={11} required />
          </label>
          <label className="workspace-field">
            <span>{copy.bankAccountNoLabel}</span>
            <input name="accountNumber" className="form-control" inputMode="numeric" pattern="\d{6,20}" required />
          </label>
          <label className="workspace-field">
            <span>{copy.bankHolderNameLabel}</span>
            <input name="accountHolderName" className="form-control" minLength={2} maxLength={120} required />
          </label>
        </form>
      </ModalDialog>

      <ModalDialog
        open={reconModalOpen}
        onClose={() => setReconModalOpen(false)}
        title={copy.reconCloseAction}
        icon="fact_check"
        size="md"
        closeLabel={copy.uiClose}
        footer={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReconModalOpen(false)}>
              {copy.uiCancel}
            </button>
            <button type="submit" form="nidhi-recon-close-form" className="btn btn-primary btn-sm" disabled={!ready}>
              {copy.reconCloseAction}
            </button>
          </>
        }
      >
        <form id="nidhi-recon-close-form" className="nidhi-compact-form-grid nidhi-compact-form-grid--2" onSubmit={handleProposeRecon}>
          <label className="workspace-field">
            <span>{copy.customerBankAccountLabel}</span>
            <select name="bankAccountId" className="form-control" defaultValue="" required>
              <option value="">{copy.customerNone}</option>
              {bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bankName} ({b.maskedAccountNumber})
                </option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.reconPeriodEndLabel}</span>
            <input name="periodEndDate" type="date" className="form-control" defaultValue={businessDate} required />
          </label>
          <label className="workspace-field">
            <span>{copy.reconOpeningBalLabel}</span>
            <input name="openingBalance" className="form-control" inputMode="decimal" required />
          </label>
          <label className="workspace-field">
            <span>{copy.reconMatchedCreditsLabel}</span>
            <input name="matchedCredits" className="form-control" inputMode="decimal" required />
          </label>
          <label className="workspace-field">
            <span>{copy.reconMatchedDebitsLabel}</span>
            <input name="matchedDebits" className="form-control" inputMode="decimal" required />
          </label>
          <label className="workspace-field">
            <span>{copy.reconStatementEndingLabel}</span>
            <input name="statementEndingBalance" className="form-control" inputMode="decimal" required />
          </label>
        </form>
      </ModalDialog>
    </section>
  );
}
