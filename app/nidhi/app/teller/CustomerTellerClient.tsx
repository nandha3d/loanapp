'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerCashTransferPanel from '@/components/nidhi/CustomerCashTransferPanel';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { VaultDrawerTransferRecord } from '@/lib/nidhi/tellerCustodyOps';
import {
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  StatusBadge,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import type { CustomerDecisionTarget } from '@/lib/nidhi/customerPolicyDecision';
import { NIDHI_CUSTOMER_TELLER_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};
const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;

type TellerData = {
  summary: {
    activeSessionStatus: string;
    openingBalance: string;
    expectedClosing: string;
    pendingCheques: number;
  };
  sessions: {
    id: string;
    businessDate: string;
    status: string;
    openingBalance: string;
    receiptsIn: string;
    disbursalsOut: string;
    expectedClosing: string;
    countedClosing: string | null;
    variance: string | null;
    receiptCount: number;
  }[];
  movements: {
    id: string;
    businessDate: string;
    direction: string;
    amount: string;
    balanceBefore: string;
    balanceAfter: string;
  }[];
  cheques: {
    id: string;
    chequeNumber: string;
    bankName: string;
    chequeDate: string;
    targetType: string;
    targetId: string;
    amount: string;
    status: string;
    clearedEventId: string | null;
    returnReason: string | null;
  }[];
  approvedMembers: { id: string; customerId: string; memberNumber: string; name: string }[];
  loanTargets: { id: string; code: string; customerId: string; suggestedAmount: string }[];
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
    teller: Extract<CustomerDecisionTarget, { kind: 'dayClose' | 'dayReopen' }> | null;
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
  cashTransfers: VaultDrawerTransferRecord[];
};

export default function CustomerTellerClient({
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
  data: TellerData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [activeTab, setActiveTab] = useState<'session' | 'cheques' | 'movements' | 'policy'>('session');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [decisionKind, setDecisionKind] = useState<'dayClose' | 'dayReopen' | 'chequeClear' | 'reverseEvent'>('dayClose');
  const [dDate, setDDate] = useState(businessDate);
  const [dReopenReason, setDReopenReason] = useState('');
  const [dChequeId, setDChequeId] = useState(data.cheques[0]?.id ?? '');
  const [dSourceRef, setDSourceRef] = useState('chq-clr-01');
  const [dOrigEventId, setDOrigEventId] = useState(data.cheques.find((c) => c.clearedEventId)?.clearedEventId ?? '');
  const [dCounts, setDCounts] = useState<Record<number, number>>({});
  const [closeDecisionId, setCloseDecisionId] = useState('');

  const numbers = new Intl.NumberFormat(language);
  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const closeDecisions = activeDecisions.filter((decision) => decision.teller?.kind === 'dayClose');
  const selectedClose = closeDecisions.find((decision) => decision.id === closeDecisionId)?.teller;
  const reopenDecisions = activeDecisions.filter((decision) => decision.teller?.kind === 'dayReopen');
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );

  async function postTeller(payload: Record<string, unknown>, isPreview = false) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_TELLER_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      if (isPreview) {
        setPreview((json.data as Record<string, unknown>) ?? null);
      } else {
        setNotice({ error: false, message: copy.dividendSaved });
        router.refresh();
      }
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  function countsFromState() {
    return DENOMINATIONS.map((denomination) => ({
      denomination,
      pieceCount: Math.max(0, Number(dCounts[denomination] ?? 0)),
    }));
  }

  function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const counts = DENOMINATIONS.map((denomination) => ({
      denomination,
      pieceCount: Math.max(0, Number(fd.get(`denom_${denomination}`) ?? 0)),
    }));
    void postTeller(
      {
        command: 'previewDayClose',
        businessDate: String(fd.get('businessDate') ?? businessDate),
        counts,
      },
      true,
    );
  }

  const metrics: MetricItem[] = [
    { id: 'session-status', label: copy.statusLabel, value: data.summary.activeSessionStatus, icon: 'point_of_sale' },
    { id: 'expected-closing', label: copy.tellerBalance, value: data.summary.expectedClosing, icon: 'account_balance' },
    { id: 'movements', label: copy.customerCashMovementsTitle, value: numbers.format(data.movements.length), icon: 'payments' },
    { id: 'pending-cheques', label: copy.customerPendingChequesLabel, value: numbers.format(data.summary.pendingCheques), icon: 'fact_check' },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.tellerWorkbench}
        subtitle={businessDate}
        scope={<StatusBadge status={data.summary.activeSessionStatus} />}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.tellerWorkbench} />

      <SectionTabs
        ariaLabel={copy.tellerWorkbench}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'session', label: copy.customerTellerSessionTitle, icon: 'point_of_sale' },
          { id: 'cheques', label: copy.customerChequeRegisterTitle, count: data.cheques.length, icon: 'fact_check' },
          { id: 'movements', label: copy.customerCashMovementsTitle, count: data.movements.length, icon: 'payments' },
          { id: 'policy', label: copy.customerPolicyDecisionSection, icon: 'policy' },
        ]}
      />

      {activeTab === 'session' && (
      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-teller-session-title">
          <div className="card-header">
            <h2 id="customer-teller-session-title">{copy.customerTellerSessionTitle}</h2>
          </div>
          {reviewerRole ? (
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                const opening = String(fd.get('openingBalance') ?? '').trim();
                void postTeller({
                  command: 'openSession',
                  businessDate: String(fd.get('businessDate') ?? businessDate),
                  ...(opening ? { openingBalance: opening } : {}),
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.tellerBalance}</span>
                <input name="openingBalance" className="form-control" defaultValue="0.00" />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.openSessionBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-day-close-preview-title">
          <div className="card-header">
            <h2 id="customer-day-close-preview-title">{copy.customerDayClosePreviewTitle}</h2>
          </div>
          {reviewerRole ? (
            <form className="workspace-form-grid" onSubmit={handlePreview}>
              <label className="workspace-field workspace-field--full">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              {DENOMINATIONS.map((d) => (
                <label className="workspace-field" key={d}>
                  <span>{d}</span>
                  <input
                    name={`denom_${d}`}
                    type="number"
                    min={0}
                    step={1}
                    value={dCounts[d] ?? 0}
                    onChange={(e) => setDCounts((prev) => ({ ...prev, [d]: Math.max(0, Number(e.target.value || 0)) }))}
                    className="form-control"
                  />
                </label>
              ))}
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.previewDayCloseBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
          {preview && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.tellerBalance}</dt><dd>{String(preview.expectedClosing ?? '-')}</dd></div>
              <div><dt>{copy.netPayable}</dt><dd>{String(preview.countedClosing ?? '-')}</dd></div>
              <div><dt>{copy.netDelta}</dt><dd>{String(preview.variance ?? '0.00')}</dd></div>
            </dl>
          )}
        </section>
      </div>
      )}

      {activeTab === 'policy' && reviewerRole === 'maker' && (
        <section className="card workspace-panel" aria-labelledby="customer-teller-policy-decision-title">
          <div className="card-header">
            <h2 id="customer-teller-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
          </div>
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.customerCommandLabel}</span>
              <select
                name="tellerDecisionKind"
                className="form-control"
                value={decisionKind}
                onChange={(e) => setDecisionKind(e.target.value as 'dayClose' | 'dayReopen' | 'chequeClear' | 'reverseEvent')}
              >
                <option value="dayClose">dayClose</option>
                <option value="dayReopen">dayReopen</option>
                <option value="chequeClear">chequeClear</option>
                <option value="reverseEvent">reverseEvent</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="tellerDecisionDate" type="date" className="form-control" value={dDate} onChange={(e) => setDDate(e.target.value)} />
            </label>
            {decisionKind === 'dayReopen' && (
              <label className="workspace-field workspace-field--full">
                <span>{copy.remarksLabel}</span>
                <input name="tellerReopenReason" className="form-control" value={dReopenReason} onChange={(e) => setDReopenReason(e.target.value)} />
              </label>
            )}
            {decisionKind === 'chequeClear' && (
              <>
                <label className="workspace-field">
                  <span>{copy.chequeNumber}</span>
                  <select name="dChequeId" className="form-control" value={dChequeId} onChange={(e) => setDChequeId(e.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {data.cheques.map((c) => (
                      <option key={c.id} value={c.id}>{c.chequeNumber} ({c.amount} &middot; {c.status})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="dSourceRef" className="form-control" value={dSourceRef} onChange={(e) => setDSourceRef(e.target.value)} />
                </label>
              </>
            )}
            {decisionKind === 'reverseEvent' && (
              <>
                <label className="workspace-field">
                  <span>{copy.customerContributionEventLabel}</span>
                  <select name="dOrigEventId" className="form-control" value={dOrigEventId} onChange={(e) => setDOrigEventId(e.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {data.cheques.filter((c) => c.clearedEventId).map((c) => (
                      <option key={c.id} value={c.clearedEventId!}>{c.chequeNumber} ({c.amount})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="dRevSourceRef" className="form-control" value={dSourceRef} onChange={(e) => setDSourceRef(e.target.value)} />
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
              rules={['N13']}
              existingObligationRequired={decisionKind === 'chequeClear' || decisionKind === 'reverseEvent'}
              buildTarget={() => {
                if (decisionKind === 'dayClose') {
                  return { businessDate: dDate, counts: countsFromState() };
                }
                if (decisionKind === 'dayReopen') {
                  return dReopenReason.trim() ? { businessDate: dDate, reason: dReopenReason.trim() } : null;
                }
                if (decisionKind === 'chequeClear') {
                  return dChequeId ? { chequeId: dChequeId, sourceRef: dSourceRef.trim(), sequence: 1, businessDate: dDate } : null;
                }
                return dOrigEventId ? { originalEventId: dOrigEventId, sourceRef: dSourceRef.trim(), sequence: 1, businessDate: dDate } : null;
              }}
              onRecorded={() => router.refresh()}
            />
          </div>
        </section>
      )}
      {activeTab === 'session' && reviewerRole !== 'maker' && (
        <div className="workspace-grid-2">
          <section className="card workspace-panel" aria-labelledby="customer-execute-day-close-title">
            <div className="card-header">
              <h2 id="customer-execute-day-close-title">{copy.customerExecuteDayCloseBtn}</h2>
            </div>
            {reviewerRole === 'checker' ? (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const remarks = String(fd.get('remarks') ?? '').trim();
                  const closeDecisionId = String(fd.get('closeDecisionId') ?? '');
                  const target = closeDecisions.find((decision) => decision.id === closeDecisionId)?.teller;
                  if (target?.kind !== 'dayClose') return;
                  const variance = data.summary.activeSessionStatus === 'EXCEPTION_REVIEW';
                  void postTeller({
                    command: variance ? 'approveCashVarianceClose' : 'executeDayClose',
                    businessDate: target.businessDate,
                    closeDecisionId,
                    counts: target.counts,
                    ...(remarks ? { remarks } : {}),
                  });
                }}
              >
                <label className="workspace-field">
                  <span>{copy.customerDecisionIdLabel}</span>
                  <select name="closeDecisionId" className="form-control" required value={closeDecisionId} disabled={!ready}
                    onChange={(event) => setCloseDecisionId(event.target.value)}>
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {closeDecisions.map((d) => (
                      <option key={d.id} value={d.id}>{d.teller?.businessDate} · {d.evaluatedAt.slice(11, 16)}</option>
                    ))}
                  </select>
                </label>
                {selectedClose?.kind === 'dayClose' && (
                  <dl className="workspace-kv-list workspace-field--full">
                    {selectedClose.counts.filter((row) => row.pieceCount > 0).map((row) => (
                      <div key={row.denomination}>
                        <dt>{numbers.format(row.denomination)}</dt><dd>{numbers.format(row.pieceCount)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                <label className="workspace-field">
                  <span>{copy.remarksLabel}</span>
                  <input name="remarks" className="form-control" required={data.summary.activeSessionStatus === 'EXCEPTION_REVIEW'} />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {data.summary.activeSessionStatus === 'EXCEPTION_REVIEW' ? copy.customerApproveCashVariance : copy.customerExecuteDayCloseBtn}
                  </button>
                </div>
              </form>
            ) : (
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
            )}
          </section>

          <section className="card workspace-panel" aria-labelledby="customer-reopen-day-title">
            <div className="card-header">
              <h2 id="customer-reopen-day-title">{copy.customerReopenDayBtn}</h2>
            </div>
            {reviewerRole === 'checker' ? (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const reopenDecisionId = String(fd.get('reopenDecisionId') ?? '');
                  const target = reopenDecisions.find((decision) => decision.id === reopenDecisionId)?.teller;
                  if (target?.kind !== 'dayReopen') return;
                  void postTeller({
                    command: 'reopenBusinessDay',
                    businessDate: target.businessDate,
                    reopenDecisionId,
                    reason: target.reason,
                  });
                }}
              >
                <label className="workspace-field">
                  <span>{copy.customerDecisionIdLabel}</span>
                  <select name="reopenDecisionId" className="form-control" required defaultValue="" disabled={!ready}>
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {reopenDecisions.map((d) => (
                      <option key={d.id} value={d.id}>{d.teller?.kind === 'dayReopen' && `${d.teller.businessDate} · ${d.teller.reason}`}</option>
                    ))}
                  </select>
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                    {copy.customerReopenDayBtn}
                  </button>
                </div>
              </form>
            ) : (
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
            )}
          </section>
        </div>
      )}

      {activeTab === 'cheques' && (
      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-cheque-register-title">
          <div className="card-header">
            <h2 id="customer-cheque-register-title">{copy.customerChequeRegisterTitle}</h2>
          </div>
          {reviewerRole && data.approvedMembers.length > 0 && data.loanTargets.length > 0 && (
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void postTeller({
                  command: 'receiveCheque',
                  chequeNumber: String(fd.get('chequeNumber') ?? '').trim(),
                  bankName: String(fd.get('bankName') ?? '').trim(),
                  chequeDate: String(fd.get('chequeDate') ?? businessDate),
                  memberProfileId: String(fd.get('memberProfileId') ?? ''),
                  loanId: String(fd.get('loanId') ?? ''),
                  principalAmt: String(fd.get('principalAmt') ?? '').trim(),
                  interestAmt: String(fd.get('interestAmt') ?? '0.00').trim(),
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.chequeNumber}</span>
                <input name="chequeNumber" className="form-control" defaultValue="CHQ-1001" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerBankNameLabel}</span>
                <input name="bankName" className="form-control" defaultValue="SBI" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="chequeDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.members}</span>
                <select name="memberProfileId" className="form-control" required defaultValue={data.approvedMembers[0]?.id}>
                  {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.loanCode}</span>
                <select name="loanId" className="form-control" required defaultValue={data.loanTargets[0]?.id}>
                  {data.loanTargets.map((l) => <option key={l.id} value={l.id}>{l.code} ({l.suggestedAmount})</option>)}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerCollectionAmountLabel}</span>
                <input name="principalAmt" className="form-control" defaultValue={data.loanTargets[0]?.suggestedAmount ?? '1000.00'} required />
              </label>
              <input type="hidden" name="interestAmt" value="0.00" />
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                  {copy.customerReceiveChequeBtn}
                </button>
              </div>
            </form>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.chequeNumber}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.statusLabel}</th>
                  {reviewerRole && <th>{copy.customerActionsLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {data.cheques.length === 0 ? (
                  <tr><td colSpan={reviewerRole ? 4 : 3}>{copy.customerNoCheques}</td></tr>
                ) : data.cheques.map((c) => {
                  const clrDecisions = activeDecisions.filter((d) => d.command === 'repayLoan' && d.subjectRef === c.targetId);
                  const retDecisions = activeDecisions.filter((d) => d.command === 'correctFinancialEvent' && d.subjectRef === c.targetId);
                  return (
                    <tr key={c.id}>
                      <td>{c.chequeNumber} ({c.bankName})</td>
                      <td>{c.amount}</td>
                      <td>{c.status}</td>
                      {reviewerRole && (
                        <td>
                          <div className="workspace-row-actions">
                            {c.status === 'RECEIVED' && (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={busy || !ready}
                                onClick={() => void postTeller({ command: 'presentCheque', chequeId: c.id })}
                              >
                                {copy.customerPresentChequeBtn}
                              </button>
                            )}
                            {reviewerRole === 'checker' && c.status === 'PRESENTED' && (
                              <>
                                <form
                                  className="workspace-inline-form"
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    const fd = new FormData(e.currentTarget);
                                    void postTeller({
                                      command: 'settleCheque',
                                      chequeId: c.id,
                                      sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                                      sequence: 1,
                                      businessDate: String(fd.get('businessDate') ?? businessDate),
                                      decisionId: String(fd.get('decisionId') ?? ''),
                                      outcome: 'CLEARED',
                                      settlementLineId: String(fd.get('settlementLineId') ?? ''),
                                    });
                                  }}
                                >
                                  <input name="sourceRef" className="form-control" defaultValue="chq-clr-01" required />
                                  <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                                  <select name="decisionId" className="form-control" required defaultValue={clrDecisions[0]?.id ?? ''}>
                                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                                    {clrDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>)}
                                  </select>
                                  <select name="settlementLineId" className="form-control" required defaultValue="">
                                    <option value="" disabled>{copy.customerBankLineLabel}</option>
                                    {creditBankLines.map((l) => <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>)}
                                  </select>
                                  <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !ready}>
                                    {copy.customerClearChequeBtn}
                                  </button>
                                </form>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={busy || !ready}
                                  onClick={() =>
                                    void postTeller({
                                      command: 'settleCheque',
                                      chequeId: c.id,
                                      sourceRef: `chq-ret-${c.id.slice(0, 8)}`,
                                      sequence: 1,
                                      businessDate,
                                      decisionId: retDecisions[0]?.id ?? 'noop-ref-01',
                                      outcome: 'RETURNED',
                                      returnReason: 'Insufficient funds',
                                    })
                                  }
                                >
                                  {copy.customerBounceChequeBtn}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}

      {activeTab === 'movements' && (
        <div className="workspace-stack">
          <CustomerCashTransferPanel
            copy={copy}
            reviewerRole={reviewerRole}
            ready={ready}
            businessDate={businessDate}
            transfers={data.cashTransfers}
            staffUsers={[]}
            runTellerCommand={async (payload, successMsg) => {
              await postTeller(payload);
              void successMsg;
            }}
          />
          <section className="card workspace-panel" aria-labelledby="customer-cash-movements-title">
          <div className="card-header">
            <h2 id="customer-cash-movements-title">{copy.customerCashMovementsTitle}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.netPayable}</th>
                  <th>{copy.tellerBalance}</th>
                </tr>
              </thead>
              <tbody>
                {data.movements.length === 0 ? (
                  <tr><td colSpan={3}>{copy.customerNoMovements}</td></tr>
                ) : data.movements.map((m) => (
                  <tr key={m.id}>
                    <td>{m.businessDate} ({m.direction})</td>
                    <td>{m.amount}</td>
                    <td>{m.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </section>
        </div>
      )}
    </div>
  );
}
