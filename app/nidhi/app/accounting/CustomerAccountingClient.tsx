'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerBankGovernancePanel from '@/components/nidhi/CustomerBankGovernancePanel';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { BankReconCloseRecord, RegisteredBankAccount } from '@/lib/nidhi/banking/bankGovernance';
import {
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { listNidhiSyntheticStatements } from '@/lib/nidhi/banking/syntheticStatements';
import { NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';
import CustomerBankStatements from './CustomerBankStatements';
import CustomerCalcTracePanel from './CustomerCalcTracePanel';
import CustomerLedgerControls from './CustomerLedgerControls';
import CustomerManualVoucherPanel from './CustomerManualVoucherPanel';
import CustomerStatementsPanel from './CustomerStatementsPanel';
import type { NidhiFinancialStatements } from '@/lib/accounting/nidhiStatements';

const subscribeToHydration = () => () => {};

type PayoutPreview = {
  eligible: { accountNumber: string; periodCutoff: string; netAmount: string }[];
  blocked: { accountNumber: string; reason: string }[];
};

type FinanceData = {
  statementAccounts: Awaited<ReturnType<typeof listNidhiSyntheticStatements>>;
  asOf: string | null;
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
  periods: {
    id: string; periodKey: string; fiscalYear: string; status: string;
    pending: { id: string; action: string; note: string | null }[];
  }[];
  payoutBatches: {
    id: string;
    batchKey: string;
    payoutType: string;
    businessDate: string;
    status: string;
    payloadHash: string;
    itemCount: number;
    totalGross: string;
    totalTax: string;
    totalNet: string;
    attempts: {
      id: string;
      attemptNo: number;
      status: string;
      grossAmount: string;
      taxAmount: string;
      netAmount: string;
      beneficiaryName: string;
      financialEventId: string | null;
      splitSettlementEventId: string | null;
      splitReturnRef: string | null;
    }[];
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
  withholdingPolicies: {
    id: string;
    policyCode: string;
    residencyType: string;
    ratePct: string;
    missingPanRatePct: string;
    thresholdAmount: string;
    appliesFrom: string;
    appliesUntil: string;
    legislationRef: string;
    evidenceHash: string | null;
    approved: boolean;
  }[];
  canApproveWithholding: boolean;
  canExportTrialBalance: boolean;
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
    payoutOutcome: { result: 'UNKNOWN' | 'FAILED'; observedOn: string; evidenceHash: string } | null;
    bankSplit: { phase: 'approval' | 'ledger'; bankLineId: string; attemptIds: string[] } | null;
    splitReturn: { eventId: string; businessDate: string; settlementLineId: string } | null;
  }[];
  bankLines: {
    id: string;
    postingDate: string;
    reference: string;
    description: string;
    direction: 'CREDIT' | 'DEBIT';
    amount: string;
    bankLabel: string;
  }[];
  statements: NidhiFinancialStatements;
  consolidatedStatements: NidhiFinancialStatements | null;
  coaAccounts: {
    id: string;
    code: string;
    name: string;
    classType: string;
    subType: string | null;
    isSystem: boolean;
    isActive: boolean;
    postedLineCount: number;
    isRestrictedControl: boolean;
  }[];
  manualVouchers: {
    approvalId: string;
    entryId: string;
    amount: string;
    status: string;
    note: string | null;
    isOwnProposal: boolean;
    createdAt: string;
  }[];
  reconciliationDays: {
    businessDate: string;
    held: boolean;
    mismatchCount: number;
    orphanCount: number;
    checkedAt: string;
  }[];
  fyCarryForwards: {
    approvalId: string;
    fiscalYear: string;
    status: string;
    note: string | null;
    createdAt: string;
  }[];
  bankGovernance: {
    bankAccounts: RegisteredBankAccount[];
    reconciliations: BankReconCloseRecord[];
  };
};

type FinanceDecisionKind =
  | 'approvePayoutBatch'
  | 'confirmPayoutAttempt'
  | 'recordPayoutOutcome'
  | 'reverseEvent';

export default function CustomerAccountingClient({
  copy,
  language,
  activeBranchId,
  businessDate,
  themeKey,
  reviewerRole,
  data,
}: {
  copy: typeof en.nidhi;
  language: string;
  activeBranchId: string;
  businessDate: string;
  themeKey: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: FinanceData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<
    'trialBalance' | 'statements' | 'vouchers' | 'calcTrace' | 'ledger' | 'bank' | 'payouts' | 'tally'
  >('trialBalance');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [payoutPreview, setPayoutPreview] = useState<PayoutPreview | null>(null);
  const [splitBankLineId, setSplitBankLineId] = useState('');
  const [splitAttemptIds, setSplitAttemptIds] = useState<string[]>([]);
  const [splitQuote, setSplitQuote] = useState<{ key: string; net: string } | null>(null);
  const [splitReturnLineId, setSplitReturnLineId] = useState('');
  const [decisionKind, setDecisionKind] = useState<FinanceDecisionKind>('approvePayoutBatch');
  const [dBatchId, setDBatchId] = useState(data.payoutBatches[0]?.id ?? '');
  const allAttempts = useMemo(
    () => data.payoutBatches.flatMap((b) => b.attempts.map((a) => ({ ...a, batchKey: b.batchKey, payoutType: b.payoutType }))),
    [data.payoutBatches],
  );
  const [dAttemptId, setDAttemptId] = useState(allAttempts[0]?.id ?? '');
  const [dDate, setDDate] = useState(businessDate);
  const [dOutcomeResult, setDOutcomeResult] = useState<'UNKNOWN' | 'FAILED' | ''>('');
  const [dEvidenceHash, setDEvidenceHash] = useState('');
  const [dEventId, setDEventId] = useState(allAttempts.find((a) => a.financialEventId)?.financialEventId ?? '');
  const [dSourceRef, setDSourceRef] = useState('payout-ret-01');

  const numbers = new Intl.NumberFormat(language);
  const isChecker = reviewerRole === 'checker';
  const isMaker = reviewerRole === 'maker';
  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const debitBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'DEBIT'),
    [data.bankLines],
  );
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );
  const splitKey = JSON.stringify([activeBranchId, splitBankLineId, splitAttemptIds]);
  const splitReturnLines = creditBankLines.filter((line) =>
    allAttempts.some((attempt) => attempt.status === 'CONFIRMED' && attempt.splitReturnRef === line.reference));
  const selectedSplitReturn = splitReturnLines.find((line) => line.id === splitReturnLineId);
  const originalSplit = allAttempts.find((attempt) => attempt.splitReturnRef === selectedSplitReturn?.reference);
  const splitPairs = activeDecisions.flatMap((approval) => {
    if (approval.bankSplit?.phase !== 'approval') return [];
    const selection = approval.bankSplit;
    const line = debitBankLines.find((item) => item.id === selection.bankLineId);
    const posting = activeDecisions.find((decision) => decision.subjectRef === approval.subjectRef &&
      decision.bankSplit?.phase === 'ledger' && decision.bankSplit.bankLineId === selection.bankLineId &&
      JSON.stringify(decision.bankSplit.attemptIds) === JSON.stringify(selection.attemptIds));
    return line && posting ? [{ approval, posting, selection, line }] : [];
  });

  function artifactLink(artifact: 'bank' | 'tally', id: string) {
    const params = new URLSearchParams({ artifact, id, branchId: activeBranchId });
    return `${NIDHI_CUSTOMER_FINANCE_API_PATH}?${params}`;
  }

  async function sendFinanceCommand(payload: Record<string, unknown>, message = copy.dividendSaved, preview?: (value: unknown) => void) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_FINANCE_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      if (preview) {
        preview(json.data);
        return;
      }
      if (payload.command === 'previewPeriodicPayouts') {
        setPayoutPreview(json.data as PayoutPreview);
        return;
      }
      if (payload.command === 'quoteBankSplit') {
        setSplitQuote({ key: splitKey, net: json.data.draft.components.net });
        return;
      }
      setNotice({ error: false, message });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function exportTally(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    await sendFinanceCommand(
      {
        command: 'exportTallyManifest',
        manifest: {
          from: String(fd.get('from') ?? businessDate),
          to: String(fd.get('to') ?? businessDate),
          ledgerVersion: 'nidhi-v3-sandbox',
        },
      },
      copy.customerExportFileReady,
    );
  }

  const trialBalanceCsvUrl = `${NIDHI_CUSTOMER_FINANCE_API_PATH}?${new URLSearchParams({
    asOf: data.asOf ?? businessDate,
    format: 'csv',
    branchId: activeBranchId,
  })}`;

  const metrics: MetricItem[] = [
    { id: 'coa', label: copy.customerCoaTitle, value: numbers.format(data.summary.coaCount), icon: 'account_balance' },
    { id: 'periods', label: copy.customerOpenPeriodsLabel, value: numbers.format(data.summary.openPeriods), icon: 'event_note' },
    {
      id: 'tb',
      label: copy.customerTrialBalanceTitle,
      value: data.summary.isBalanced ? copy.customerBalancedLabel : copy.customerUnbalancedLabel,
      icon: 'balance',
    },
    { id: 'tally', label: copy.bankingAndTally, value: numbers.format(data.summary.tallyManifests), icon: 'description' },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.customerNavAccounting}
        subtitle={`${copy.customerTrialBalanceTitle} · ${data.asOf ?? businessDate}`}
        actions={data.canExportTrialBalance ? (
          <a className="btn btn-secondary" href={trialBalanceCsvUrl}>{copy.customerDownloadCsvBtn}</a>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.customerNavAccounting} />

      <SectionTabs
        ariaLabel={copy.customerNavAccounting}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'trialBalance', label: copy.customerTrialBalanceTitle, count: data.trialBalance.length, icon: 'balance' },
          { id: 'statements', label: copy.customerStatementsTab, icon: 'assessment' },
          { id: 'vouchers', label: copy.customerVouchersTab, count: data.manualVouchers.length, icon: 'receipt_long' },
          { id: 'calcTrace', label: copy.customerCalcTraceTab, icon: 'calculate' },
          { id: 'ledger', label: copy.customerCoaTitle, count: data.summary.coaCount, icon: 'menu_book' },
          { id: 'bank', label: copy.customerBankSplitTitle, icon: 'account_balance' },
          { id: 'payouts', label: copy.payouts, count: data.payoutBatches.length, icon: 'payments' },
          { id: 'tally', label: copy.bankingAndTally, count: data.summary.tallyManifests, icon: 'description' },
        ]}
      />

      {activeTab === 'trialBalance' && (
      <section className="card workspace-panel" aria-labelledby="customer-trial-balance-title">
        <div className="card-header">
          <h2 id="customer-trial-balance-title">{copy.customerTrialBalanceTitle}</h2>
          <div className="workspace-filters">
            <form method="get" action={NIDHI_CUSTOMER_ACCOUNTING_PATH} className="workspace-inline-form">
              <input type="hidden" name="branch" value={activeBranchId} />
              <input type="hidden" name="lang" value={language} />
              <input type="hidden" name="theme" value={themeKey} />
              <input type="date" name="asOf" className="form-control" defaultValue={data.asOf ?? businessDate} max={businessDate} required />
              <button type="submit" className="btn btn-secondary btn-sm">{copy.customerLoadComplianceReport}</button>
            </form>
            {data.canExportTrialBalance && <a className="btn btn-secondary btn-sm" href={trialBalanceCsvUrl}>
              {copy.customerDownloadCsvBtn}
            </a>}
            <span className={`badge ${data.summary.isBalanced ? 'badge-approved' : 'badge-rejected'}`}>
              {data.summary.totalDebit} / {data.summary.totalCredit}
            </span>
          </div>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.customerAccountCodeLabel}</th>
                <th>{copy.customerAccountNameLabel}</th>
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
      )}

      {activeTab === 'payouts' && isMaker && (
        <section className="card workspace-panel" aria-labelledby="customer-finance-policy-decision-title">
          <div className="card-header">
            <h2 id="customer-finance-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
          </div>
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.customerCommandLabel}</span>
              <select
                name="financeDecisionKind"
                className="form-control"
                value={decisionKind}
                onChange={(e) => setDecisionKind(e.target.value as FinanceDecisionKind)}
              >
                <option value="approvePayoutBatch">approvePayoutBatch</option>
                <option value="confirmPayoutAttempt">confirmPayoutAttempt</option>
                <option value="recordPayoutOutcome">recordPayoutOutcome</option>
                <option value="reverseEvent">reverseEvent</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="financeDecisionDate" type="date" className="form-control" value={dDate} onChange={(e) => setDDate(e.target.value)} />
            </label>
            {decisionKind === 'approvePayoutBatch' && (
              <label className="workspace-field workspace-field--full">
                <span>{copy.payoutBatchKey}</span>
                <select name="dBatchId" className="form-control" value={dBatchId} onChange={(e) => setDBatchId(e.target.value)}>
                  <option value="">{copy.customerNone}</option>
                  {data.payoutBatches.map((b) => (
                    <option key={b.id} value={b.id}>{b.batchKey} ({b.status} &middot; {b.totalNet})</option>
                  ))}
                </select>
              </label>
            )}
            {(decisionKind === 'confirmPayoutAttempt' || decisionKind === 'recordPayoutOutcome') && (
              <label className="workspace-field">
                <span>{copy.payouts}</span>
                <select name="dAttemptId" className="form-control" value={dAttemptId} onChange={(e) => setDAttemptId(e.target.value)}>
                  <option value="">{copy.customerNone}</option>
                  {allAttempts.filter((attempt) => decisionKind !== 'recordPayoutOutcome' ||
                    ['EXPORTED', 'UNKNOWN'].includes(attempt.status)).map((a) => (
                    <option key={a.id} value={a.id}>{a.batchKey} #{a.attemptNo} ({a.netAmount} &middot; {a.status})</option>
                  ))}
                </select>
              </label>
            )}
            {decisionKind === 'recordPayoutOutcome' && (
              <>
                <label className="workspace-field">
                  <span>{copy.statusLabel}</span>
                  <select name="dOutcomeResult" className="form-control" value={dOutcomeResult} onChange={(e) => setDOutcomeResult(e.target.value as typeof dOutcomeResult)}>
                    <option value="">{copy.customerNone}</option>
                    <option value="UNKNOWN">{copy.customerPayoutOutcomeUnknown}</option>
                    <option value="FAILED">{copy.customerPayoutOutcomeFailed}</option>
                  </select>
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.approvalHash}</span>
                  <input name="dEvidenceHash" className="form-control" value={dEvidenceHash} onChange={(e) => setDEvidenceHash(e.target.value)} />
                </label>
              </>
            )}
            {decisionKind === 'reverseEvent' && (
              <>
                <label className="workspace-field">
                  <span>{copy.customerContributionEventLabel}</span>
                  <select name="dEventId" className="form-control" value={dEventId} onChange={(e) => setDEventId(e.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {allAttempts.filter((a) => a.financialEventId).map((a) => (
                      <option key={a.id} value={a.financialEventId!}>{a.batchKey} #{a.attemptNo} ({a.netAmount})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="dSourceRef" className="form-control" value={dSourceRef} onChange={(e) => setDSourceRef(e.target.value)} />
                </label>
              </>
            )}
          </div>
          <div className="workspace-subtable">
            <CustomerPolicyDecisionPanel
              key={decisionKind}
              copy={copy}
              activeBranchId={activeBranchId}
              reviewerRole={reviewerRole}
              title={copy.customerRecordDecisionBtn}
              targetKind={decisionKind}
              rules={decisionKind !== 'reverseEvent' && (decisionKind === 'approvePayoutBatch'
                ? data.payoutBatches.find((batch) => batch.id === dBatchId)?.payoutType
                : allAttempts.find((attempt) => attempt.id === dAttemptId)?.payoutType) === 'DIVIDEND'
                ? ['N12', 'N13'] : ['N13']}
              existingObligationRequired
              buildTarget={() => {
                if (decisionKind === 'approvePayoutBatch') {
                  return dBatchId ? { batchId: dBatchId } : null;
                }
                if (decisionKind === 'confirmPayoutAttempt') {
                  return dAttemptId ? { attemptId: dAttemptId, businessDate: dDate } : null;
                }
                if (decisionKind === 'recordPayoutOutcome') {
                  return dAttemptId && dOutcomeResult && dEvidenceHash.trim()
                    ? { attemptId: dAttemptId, result: dOutcomeResult, observedOn: dDate, evidenceHash: dEvidenceHash.trim() }
                    : null;
                }
                return dEventId
                  ? { originalEventId: dEventId, sourceRef: dSourceRef.trim(), sequence: 1, businessDate: dDate }
                  : null;
              }}
              onRecorded={() => router.refresh()}
            />
          </div>
        </section>
      )}

      {activeTab === 'statements' && (
        <CustomerStatementsPanel
          copy={copy}
          activeBranchId={activeBranchId}
          asOf={data.asOf ?? businessDate}
          canExport={data.canExportTrialBalance}
          statements={data.statements}
          consolidatedStatements={data.consolidatedStatements}
        />
      )}

      {activeTab === 'vouchers' && (
        <CustomerManualVoucherPanel
          copy={copy}
          businessDate={businessDate}
          reviewerRole={reviewerRole}
          busy={busy || !ready}
          coaAccounts={data.coaAccounts}
          manualVouchers={data.manualVouchers}
          reconciliationDays={data.reconciliationDays}
          fyCarryForwards={data.fyCarryForwards}
          send={sendFinanceCommand}
        />
      )}

      {activeTab === 'calcTrace' && (
        <CustomerCalcTracePanel
          copy={copy}
          businessDate={businessDate}
          busy={busy || !ready}
          send={sendFinanceCommand}
        />
      )}

      {activeTab === 'ledger' && reviewerRole && (
        <CustomerLedgerControls key={`${activeBranchId}:${data.asOf ?? businessDate}`} copy={copy} data={data}
          branchId={activeBranchId} asOf={data.asOf ?? businessDate} reviewer={reviewerRole}
          busy={busy || !ready} send={sendFinanceCommand} />
      )}
      {activeTab === 'bank' && reviewerRole && (
        <CustomerBankStatements key={activeBranchId} copy={copy} accounts={data.statementAccounts}
          reviewer={reviewerRole} busy={busy || !ready} send={sendFinanceCommand} />
      )}
      {activeTab === 'bank' && (isMaker || isChecker) && (
        <section className="card workspace-panel" aria-labelledby="customer-bank-split-title">
          <div className="card-header"><h2 id="customer-bank-split-title">{copy.customerBankSplitTitle}</h2></div>
          {isMaker && (
            <>
              <div className="workspace-form-grid">
                <label className="workspace-field"><span>{copy.customerBankLineLabel}</span>
                  <select name="splitBankLine" className="form-control" value={splitBankLineId} onChange={(event) => setSplitBankLineId(event.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {debitBankLines.map((line) => <option key={line.id} value={line.id}>{line.reference} · {line.postingDate} · {line.amount}</option>)}
                  </select>
                </label>
                <label className="workspace-field"><span>{copy.payouts}</span>
                  <select name="splitAttempts" className="form-control" multiple value={splitAttemptIds}
                    onChange={(event) => setSplitAttemptIds(Array.from(event.target.selectedOptions, (option) => option.value))}>
                    {allAttempts.filter((attempt) => attempt.payoutType !== 'DIVIDEND' && ['EXPORTED', 'UNKNOWN'].includes(attempt.status))
                      .map((attempt) => <option key={attempt.id} value={attempt.id}>{attempt.batchKey} #{attempt.attemptNo} · {attempt.netAmount}</option>)}
                  </select>
                </label>
                <div className="workspace-form-actions">
                  <button type="button" className="btn btn-secondary" disabled={busy || !ready || !splitBankLineId || splitAttemptIds.length < 2}
                    onClick={() => void sendFinanceCommand({ command: 'quoteBankSplit', bankLineId: splitBankLineId, attemptIds: splitAttemptIds })}>
                    {copy.customerCollectionQuoteTitle}
                  </button>
                </div>
              </div>
              {splitQuote?.key === splitKey && (
                <>
                  <p className="workspace-muted" role="status">{copy.customerCollectionAmountLabel} · {splitQuote.net}</p>
                  {(['approval', 'ledger'] as const).map((phase) => (
                    <CustomerPolicyDecisionPanel key={phase} copy={copy} activeBranchId={activeBranchId} reviewerRole={reviewerRole}
                      title={phase === 'approval' ? copy.customerSplitApproveTerms : copy.customerSplitApprovePosting}
                      targetKind="bankSplitSettle" rules={['N13']} existingObligationRequired
                      buildTarget={() => ({ phase, bankLineId: splitBankLineId, attemptIds: splitAttemptIds })} />
                  ))}
                </>
              )}
            </>
          )}
          {isChecker && (splitPairs.length === 0 ? <p className="workspace-muted">{copy.customerNoPolicyDecisions}</p> :
            splitPairs.map(({ approval, posting, selection, line }) => (
              <div className="workspace-row-actions" key={approval.id}>
                <span>{line.reference} · {line.postingDate} · {line.amount}</span>
                <button type="button" className="btn btn-primary" disabled={busy || !ready}
                  onClick={() => void sendFinanceCommand({
                    command: 'settleBankSplit', bankLineId: selection.bankLineId, attemptIds: selection.attemptIds,
                    approvalDecisionId: approval.id, decisionId: posting.id,
                  })}>
                  {copy.customerSettleBankSplit}
                </button>
              </div>
            )))}
          {isMaker && splitReturnLines.length > 0 && (
            <div className="workspace-subtable">
              <label className="workspace-field"><span>{copy.customerRecordReturnBtn}</span>
                <select className="form-control" value={splitReturnLineId} onChange={(event) => setSplitReturnLineId(event.target.value)}>
                  <option value="">{copy.customerNone}</option>
                  {splitReturnLines.map((line) => <option key={line.id} value={line.id}>{line.reference} · {line.amount}</option>)}
                </select>
              </label>
              <CustomerPolicyDecisionPanel copy={copy} activeBranchId={activeBranchId} reviewerRole={reviewerRole}
                title={copy.customerRecordReturnBtn} targetKind="reverseEvent" rules={['N13']} existingObligationRequired
                buildTarget={() => selectedSplitReturn && originalSplit?.splitSettlementEventId ? {
                  originalEventId: originalSplit.splitSettlementEventId, sourceRef: selectedSplitReturn.reference,
                  sequence: 1, businessDate: selectedSplitReturn.postingDate, settlementLineId: selectedSplitReturn.id,
                } : null} />
            </div>
          )}
          {isChecker && activeDecisions.flatMap((decision) => {
            const original = decision.splitReturn;
            const line = original && splitReturnLines.find((item) => item.id === original.settlementLineId);
            return line && original ? [(
              <div className="workspace-row-actions" key={decision.id}>
                <span>{line.reference} · {line.postingDate} · {line.amount}</span>
                <button type="button" className="btn btn-secondary" disabled={busy || !ready}
                  onClick={() => void sendFinanceCommand({ command: 'returnBankSplit', ...original, decisionId: decision.id })}>
                  {copy.customerRecordReturnBtn}
                </button>
              </div>
            )] : [];
          })}
        </section>
      )}

      {activeTab === 'payouts' && (isMaker || data.canApproveWithholding) && (
        <section className="card workspace-panel" aria-labelledby="customer-withholding-policy-title">
          <div className="card-header"><h2 id="customer-withholding-policy-title">{copy.customerWithholdingPolicy}</h2></div>
          {isMaker && (
            <form className="workspace-form-grid" onSubmit={(event) => {
              event.preventDefault();
              void sendFinanceCommand({
                command: 'proposeWithholdingPolicy',
                policy: Object.fromEntries(new FormData(event.currentTarget)),
              });
            }}>
              <label className="workspace-field"><span>{copy.customerWithholdingPolicyCode}</span>
                <input name="policyCode" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.customerWithholdingLegislation}</span>
                <input name="legislationRef" className="form-control" minLength={3} maxLength={191} required /></label>
              <label className="workspace-field"><span>{copy.customerWithholdingResidency}</span>
                <select name="residencyType" className="form-control" defaultValue="" required>
                  <option value="">{copy.customerNone}</option>
                  <option value="RESIDENT">{copy.customerWithholdingResident}</option>
                  <option value="NON_RESIDENT">{copy.customerWithholdingNonResident}</option>
                </select></label>
              <label className="workspace-field"><span>{copy.customerWithholdingThreshold}</span>
                <input name="thresholdAmount" className="form-control" inputMode="decimal" required /></label>
              <label className="workspace-field"><span>{copy.customerWithholdingRate}</span>
                <input name="ratePct" className="form-control" inputMode="decimal" required /></label>
              <label className="workspace-field"><span>{copy.customerWithholdingMissingPanRate}</span>
                <input name="missingPanRatePct" className="form-control" inputMode="decimal" required /></label>
              <label className="workspace-field"><span>{copy.customerPeriodFromLabel}</span>
                <input name="appliesFrom" type="date" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.customerPeriodToLabel}</span>
                <input name="appliesUntil" type="date" className="form-control" required /></label>
              <label className="workspace-field"><span>{copy.fileChecksum}</span>
                <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required /></label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerEvidenceSubmit}</button>
              </div>
            </form>
          )}
          <div className="workspace-subtable">
            {data.withholdingPolicies.map((policy) => (
              <details key={policy.id}>
                <summary>{policy.policyCode} · {policy.approved ? copy.policyApproved : copy.policyPending}</summary>
                <dl className="workspace-kv-list">
                  <div><dt>{copy.customerWithholdingLegislation}</dt><dd>{policy.legislationRef}</dd></div>
                  <div><dt>{copy.customerWithholdingResidency}</dt><dd>{policy.residencyType === 'RESIDENT' ? copy.customerWithholdingResident : copy.customerWithholdingNonResident}</dd></div>
                  <div><dt>{copy.customerWithholdingThreshold}</dt><dd>{policy.thresholdAmount}</dd></div>
                  <div><dt>{copy.customerWithholdingRate}</dt><dd>{policy.ratePct}%</dd></div>
                  <div><dt>{copy.customerWithholdingMissingPanRate}</dt><dd>{policy.missingPanRatePct}%</dd></div>
                  <div><dt>{copy.customerPeriodFromLabel}</dt><dd>{policy.appliesFrom}</dd></div>
                  <div><dt>{copy.customerPeriodToLabel}</dt><dd>{policy.appliesUntil}</dd></div>
                  {policy.evidenceHash && <div><dt>{copy.fileChecksum}</dt><dd><code>{policy.evidenceHash}</code></dd></div>}
                </dl>
                {data.canApproveWithholding && !policy.approved && (
                  <button type="button" className="btn btn-primary" disabled={busy || !ready}
                    onClick={() => void sendFinanceCommand({ command: 'approveWithholdingPolicy', policyId: policy.id })}>
                    {copy.approveButton}
                  </button>
                )}
              </details>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'payouts' && (
        <section className="card workspace-panel" aria-labelledby="customer-payout-batches-title">
          <div className="card-header">
            <h2 id="customer-payout-batches-title">{copy.payouts}</h2>
          </div>
          {isMaker && (
            <form
              className="workspace-form-grid"
              onChange={() => setPayoutPreview(null)}
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                if (submitter?.value === 'preview') {
                  void sendFinanceCommand({
                    command: 'previewPeriodicPayouts', businessDate: String(fd.get('businessDate')),
                    cutoffDate: String(fd.get('cutoffDate')),
                  });
                  return;
                }
                void sendFinanceCommand({
                  command: 'createPayoutBatch',
                  batch: {
                    batchKey: String(fd.get('batchKey') ?? '').trim(),
                    businessDate: String(fd.get('businessDate') ?? businessDate),
                    cutoffDate: String(fd.get('cutoffDate') ?? businessDate),
                  },
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.payoutBatchKey}</span>
                <input name="batchKey" className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerCutoffDateLabel}</span>
                <input name="cutoffDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" value="preview" formNoValidate className="btn btn-secondary" disabled={busy || !ready}>
                  {copy.customerPreviewPeriodicPayouts}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerCreatePayoutBatchBtn}
                </button>
              </div>
            </form>
          )}
          {payoutPreview && (
            <dl className="workspace-kv-list workspace-subtable" role="status">
              {payoutPreview.eligible.length === 0 && <div><dt>{copy.noPayoutBatches}</dt></div>}
              {payoutPreview.eligible.map((row) => (
                <div key={`${row.accountNumber}:${row.periodCutoff}`}>
                  <dt>{row.accountNumber} · {row.periodCutoff}</dt><dd>{row.netAmount}</dd>
                </div>
              ))}
              {payoutPreview.blocked.map((row, index) => (
                <div key={`${row.accountNumber}:${index}`}><dt>{row.accountNumber}</dt><dd>{row.reason}</dd></div>
              ))}
            </dl>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.payoutBatchKey}</th>
                  <th>{copy.itemCount}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.statusLabel}</th>
                  {isChecker && <th>{copy.customerActionsLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {data.payoutBatches.length === 0 ? (
                  <tr><td colSpan={isChecker ? 5 : 4}>{copy.noPayoutBatches}</td></tr>
                ) : data.payoutBatches.map((b) => {
                  const batchCmd = b.payoutType === 'DIVIDEND' ? 'payDividend' : 'payInterest';
                  const batchDecisions = activeDecisions.filter((d) => d.command === batchCmd && d.subjectRef === b.id);
                  return (
                    <tr key={b.id}>
                      <td>{b.batchKey} ({b.payoutType})</td>
                      <td>{numbers.format(b.itemCount)}</td>
                      <td>{b.totalNet}</td>
                      <td>{b.status}</td>
                      {isChecker && (
                        <td>
                          {b.status === 'DRAFT' && (
                            <form
                              className="workspace-inline-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const decisionId = String(new FormData(e.currentTarget).get('decisionId') ?? '');
                                void sendFinanceCommand({
                                  command: 'approvePayoutBatch',
                                  batchId: b.id,
                                  expectedPayloadHash: b.payloadHash,
                                  decisionId,
                                  ...(b.payoutType === 'DIVIDEND' ? { payoutType: 'DIVIDEND' } : {}),
                                });
                              }}
                            >
                              <select name="decisionId" className="form-control" required defaultValue={batchDecisions[0]?.id ?? ''}>
                                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                                {batchDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                              </select>
                              <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>{copy.approveButton}</button>
                            </form>
                          )}
                          {b.status === 'APPROVED' && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={busy || !ready}
                              onClick={() =>
                                void sendFinanceCommand(
                                  {
                                    command: 'exportBankPayout',
                                    payoutBatchId: b.id,
                                    ...(b.payoutType === 'DIVIDEND' ? { payoutType: 'DIVIDEND' } : {}),
                                  },
                                  copy.customerExportFileReady,
                                )
                              }
                            >
                              {copy.customerCreateBankFile}
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {allAttempts.length > 0 && (
            <div className="table-container workspace-subtable">
              <table className="table">
                <thead>
                  <tr>
                    <th>{copy.payoutBatchKey}</th>
                    <th>{copy.netPayable}</th>
                    <th>{copy.statusLabel}</th>
                    <th>{copy.customerActionsLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {allAttempts.map((a) => {
                    const payoutDecisions = activeDecisions.filter(
                      (d) => !d.payoutOutcome && d.command === (a.payoutType === 'DIVIDEND' ? 'payDividend' : 'payInterest'),
                    );
                    const outcomeDecisions = activeDecisions.filter((decision) =>
                      decision.subjectRef === a.id && decision.payoutOutcome &&
                      (a.status === 'EXPORTED' || (a.status === 'UNKNOWN' && decision.payoutOutcome.result === 'FAILED')));
                    return (
                      <tr key={a.id}>
                        <td>{a.batchKey} #{a.attemptNo} &middot; {a.beneficiaryName}</td>
                        <td>{a.netAmount}</td>
                        <td>{a.status}</td>
                        <td>
                          {isChecker && ['CREATED', 'EXPORTED', 'UNKNOWN'].includes(a.status) && (
                            <form
                              className="workspace-inline-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const fd = new FormData(e.currentTarget);
                                void sendFinanceCommand({
                                  command: 'confirmPayoutAttempt',
                                  attemptId: a.id,
                                  businessDate: String(fd.get('businessDate') ?? businessDate),
                                  decisionId: String(fd.get('decisionId') ?? ''),
                                  settlementLineId: String(fd.get('settlementLineId') ?? ''),
                                });
                              }}
                            >
                              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                              <select name="decisionId" className="form-control" required defaultValue="">
                                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                                {payoutDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>)}
                              </select>
                              <select name="settlementLineId" className="form-control" required defaultValue="">
                                <option value="" disabled>{copy.customerBankLineLabel}</option>
                                {debitBankLines.map((l) => <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>)}
                              </select>
                              <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>{copy.customerConfirmPayoutBtn}</button>
                            </form>
                          )}
                          {isChecker && outcomeDecisions.length > 0 && (
                            <form className="workspace-inline-form" onSubmit={(event) => {
                              event.preventDefault();
                              const id = new FormData(event.currentTarget).get('outcomeDecision');
                              const decision = outcomeDecisions.find((option) => option.id === id);
                              if (!decision?.payoutOutcome) return;
                              void sendFinanceCommand({
                                command: 'recordPayoutOutcome', attemptId: a.id, decisionId: decision.id,
                                ...decision.payoutOutcome,
                              });
                            }}>
                              <select name="outcomeDecision" className="form-control" aria-label={copy.customerRecordPayoutOutcome} required defaultValue="">
                                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                                {outcomeDecisions.map((decision) => (
                                  <option key={decision.id} value={decision.id}>
                                    {decision.payoutOutcome?.observedOn} · {decision.payoutOutcome?.result === 'FAILED'
                                      ? copy.customerPayoutOutcomeFailed : copy.customerPayoutOutcomeUnknown}
                                  </option>
                                ))}
                              </select>
                              <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !ready}>{copy.customerRecordPayoutOutcome}</button>
                            </form>
                          )}
                          {isChecker && a.status === 'CONFIRMED' && !a.splitSettlementEventId && (
                            <form
                              className="workspace-inline-form"
                              onSubmit={(e) => {
                                e.preventDefault();
                                const fd = new FormData(e.currentTarget);
                                void sendFinanceCommand({
                                  command: 'recordPayoutReturn',
                                  attemptId: a.id,
                                  businessDate: String(fd.get('businessDate') ?? businessDate),
                                  decisionId: String(fd.get('decisionId') ?? ''),
                                  settlementLineId: String(fd.get('settlementLineId') ?? ''),
                                  reason: String(fd.get('reason') ?? 'NEFT return').trim(),
                                });
                              }}
                            >
                              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                              <select name="decisionId" className="form-control" required defaultValue="">
                                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                                {activeDecisions.filter((d) => d.command === 'correctFinancialEvent').map((d) => (
                                  <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>
                                ))}
                              </select>
                              <select name="settlementLineId" className="form-control" required defaultValue="">
                                <option value="" disabled>{copy.customerBankLineLabel}</option>
                                {creditBankLines.map((l) => <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>)}
                              </select>
                              <input name="reason" className="form-control" defaultValue="NEFT return" required />
                              <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !ready}>{copy.customerRecordReturnBtn}</button>
                            </form>
                          )}
                          {isMaker && a.status === 'FAILED' && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={busy || !ready}
                              onClick={() =>
                                void sendFinanceCommand({
                                  command: 'createPayoutRetryBatch',
                                  failedAttemptId: a.id,
                                  batchKey: `${a.batchKey}-retry`,
                                  businessDate,
                                })
                              }
                            >
                              {copy.customerRetryPayoutBtn}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'tally' && (
        <section className="card workspace-panel" aria-labelledby="customer-tally-export-title">
          <div className="card-header">
            <h2 id="customer-tally-export-title">{copy.bankingAndTally}</h2>
          </div>
          {isChecker ? (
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
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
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
                  {isChecker && <th>{copy.customerActionsLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {data.tallyManifests.length === 0 ? (
                  <tr><td colSpan={isChecker ? 4 : 3}>{copy.noBankingManifests}</td></tr>
                ) : data.tallyManifests.map((m) => (
                  <tr key={m.id}>
                    <td>{m.periodFrom} - {m.periodTo}</td>
                    <td>{numbers.format(m.voucherCount)}</td>
                    <td>{m.fileHash.slice(0, 12)}...</td>
                    {isChecker && <td><a className="btn btn-outline btn-sm" href={artifactLink('tally', m.id)}>{copy.customerDownloadTallyFile}</a></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.bankExports.length > 0 && (
            <div className="table-container workspace-subtable">
              <table className="table" aria-label={copy.customerBankFileTitle}>
                <thead><tr>
                  <th>{copy.customerBankFileTitle}</th>
                  <th>{copy.itemCount}</th>
                  <th>{copy.fileChecksum}</th>
                  {isChecker && <th>{copy.customerActionsLabel}</th>}
                </tr></thead>
                <tbody>
                  {data.bankExports.map((file) => (
                    <tr key={file.id}>
                      <td>{file.fileFormat}</td>
                      <td>{numbers.format(file.controlCount)}</td>
                      <td>{file.fileHash.slice(0, 12)}...</td>
                      {isChecker && <td><a className="btn btn-outline btn-sm" href={artifactLink('bank', file.id)}>{copy.customerDownloadBankFile}</a></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {activeTab === 'tally' && (
        <CustomerBankGovernancePanel
          copy={copy}
          reviewerRole={reviewerRole}
          ready={ready}
          businessDate={businessDate}
          bankAccounts={data.bankGovernance.bankAccounts}
          reconciliations={data.bankGovernance.reconciliations}
          runFinanceCommand={async (payload, successMsg) => {
            await sendFinanceCommand(payload);
            void successMsg;
          }}
        />
      )}
    </div>
  );
}
