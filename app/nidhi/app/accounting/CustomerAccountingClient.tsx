'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_FINANCE_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type PayoutPreview = {
  eligible: { accountNumber: string; periodCutoff: string; netAmount: string }[];
  blocked: { accountNumber: string; reason: string }[];
};

type FinanceData = {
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
  periods: { id: string; periodKey: string; fiscalYear: string; status: string }[];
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
    approved: boolean;
  }[];
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
    payoutOutcome: { result: 'UNKNOWN' | 'FAILED'; observedOn: string; evidenceHash: string } | null;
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
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [payoutPreview, setPayoutPreview] = useState<PayoutPreview | null>(null);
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

  function artifactLink(artifact: 'bank' | 'tally', id: string) {
    const params = new URLSearchParams({ artifact, id, branchId: activeBranchId });
    return `${NIDHI_CUSTOMER_FINANCE_API_PATH}?${params}`;
  }

  async function sendFinanceCommand(payload: Record<string, unknown>, message = copy.dividendSaved) {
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
      if (payload.command === 'previewPeriodicPayouts') {
        setPayoutPreview(json.data as PayoutPreview);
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
          <div className="workspace-filters">
            <form method="get" action={NIDHI_CUSTOMER_ACCOUNTING_PATH} className="workspace-inline-form">
              <input type="hidden" name="branch" value={activeBranchId} />
              <input type="hidden" name="lang" value={language} />
              <input type="hidden" name="theme" value={themeKey} />
              <input type="date" name="asOf" className="form-control" defaultValue={data.asOf ?? businessDate} max={businessDate} required />
              <button type="submit" className="btn btn-secondary btn-sm">{copy.customerLoadComplianceReport}</button>
            </form>
            <a className="btn btn-secondary btn-sm" href={trialBalanceCsvUrl}>
              {copy.customerDownloadCsvBtn}
            </a>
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

      {isMaker && (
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

      <div className="workspace-grid-2">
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
                          {isChecker && a.status === 'CONFIRMED' && (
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
      </div>
    </div>
  );
}
