'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_COLLECTIONS_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type CollectionsData = {
  summary: {
    totalReceipts: number;
    postedReceipts: number;
    reversedReceipts: number;
    activeTargets: number;
  };
  approvedMembers: { id: string; customerId: string; memberNumber: string; name: string }[];
  loanTargets: { id: string; code: string; customerId: string; customerName: string; suggestedAmount: string }[];
  rdTargets: { id: string; code: string; customerId: string; customerName: string; suggestedAmount: string }[];
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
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
  receipts: {
    id: string;
    receiptRef: string;
    requestId: string;
    customerName: string;
    collectionDate: string;
    paymentMode: string;
    totalAmount: string;
    status: string;
    itemCount: number;
    firstEventId: string | null;
  }[];
};

type QuoteSummary = {
  totalAmount: string;
  cashHandoverEligibleAmount: string;
  verifiedDigitalAmount: string;
  pendingClearingAmount: string;
  status: string;
};

type ReceiptDetail = {
  id: string;
  receiptRef: string;
  status: string;
  paymentMode: string;
  collectionDate: string;
  totalAmount: string;
  memberNumber: string;
  customerName: string;
  items: {
    id: string;
    targetType: string;
    targetId: string;
    amount: string;
    principalAmt: string;
    interestAmt: string;
    penaltyAmt: string;
  }[];
};

export default function CustomerCollectionsClient({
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
  data: CollectionsData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [targetType, setTargetType] = useState<'loan' | 'rd_installment'>('loan');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quote, setQuote] = useState<QuoteSummary | null>(null);
  const [receiptDetail, setReceiptDetail] = useState<ReceiptDetail | null>(null);
  const [decisionKind, setDecisionKind] = useState<'collectionLoanRepayment' | 'postRdReceipt' | 'reverseEvent'>('collectionLoanRepayment');
  const [dTargetId, setDTargetId] = useState(data.loanTargets[0]?.id ?? '');
  const [dRequestKey, setDRequestKey] = useState('coll-item-01');
  const [dDate, setDDate] = useState(businessDate);
  const [dAmount, setDAmount] = useState(data.loanTargets[0]?.suggestedAmount ?? '1000.00');
  const [dEventId, setDEventId] = useState(data.receipts.find((r) => r.firstEventId)?.firstEventId ?? '');
  const [dRevSourceRef, setDRevSourceRef] = useState('coll-rev-01');
  const [postMode, setPostMode] = useState<'cash' | 'verified_upi' | 'bank_transfer'>('cash');

  const numbers = new Intl.NumberFormat(language);

  const targets = useMemo(() => {
    const list = targetType === 'loan' ? data.loanTargets : data.rdTargets;
    return list.filter((t) => !selectedCustomerId || t.customerId === selectedCustomerId);
  }, [targetType, data.loanTargets, data.rdTargets, selectedCustomerId]);

  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );

  async function sendCollectionCommand(
    payload: Record<string, unknown>,
    onData?: (val: unknown) => void,
    skipRefresh = false,
  ) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_COLLECTIONS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      onData?.(json?.data);
      if (!skipRefresh) {
        setNotice({ error: false, message: copy.dividendSaved });
        router.refresh();
      }
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function runQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const targetId = String(fd.get('targetId') ?? '');
    if (!targetId) return;
    const upiReference = String(fd.get('upiReference') ?? '').trim();
    await sendCollectionCommand(
      {
        command: 'quoteCollection',
        customerId: selectedCustomerId,
        requestId: String(fd.get('requestId') ?? '').trim(),
        collectionDate: String(fd.get('collectionDate') ?? businessDate),
        paymentMode: String(fd.get('paymentMode') ?? 'cash'),
        ...(upiReference ? { upiReference } : {}),
        allocations: [
          {
            targetType,
            targetId,
            amount: String(fd.get('amount') ?? '').trim(),
          },
        ],
      },
      (d) => setQuote(d as QuoteSummary),
      true,
    );
  }

  async function openReceipt(receiptId: string) {
    await sendCollectionCommand(
      { command: 'getReceipt', receiptId },
      (d) => setReceiptDetail(d as ReceiptDetail),
      true,
    );
  }

  const selectedMember = data.approvedMembers.find((m) => m.customerId === selectedCustomerId);

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.collectionsWorkbench}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">receipt_long</span>
          <div><h2 className="stat-label">{copy.customerReceiptsTitle}</h2><p className="stat-value">{numbers.format(data.summary.totalReceipts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">check_circle</span>
          <div><h2 className="stat-label">{copy.policyApproved}</h2><p className="stat-value">{numbers.format(data.summary.postedReceipts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">undo</span>
          <div><h2 className="stat-label">{copy.customerReversedReceiptsLabel}</h2><p className="stat-value">{numbers.format(data.summary.reversedReceipts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">assignment</span>
          <div><h2 className="stat-label">{copy.customerActiveTargetsLabel}</h2><p className="stat-value">{numbers.format(data.summary.activeTargets)}</p></div>
        </article>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-collection-quote-title">
          <div className="card-header">
            <h2 id="customer-collection-quote-title">{copy.customerCollectionQuoteTitle}</h2>
          </div>
          <p className="workspace-muted">{copy.customerCollectionQuoteNote}</p>
          {reviewerRole ? (
            data.approvedMembers.length === 0 ? (
              <p className="workspace-muted">{copy.noMembers}</p>
            ) : (
              <form className="workspace-form-grid" onSubmit={(e) => void runQuote(e)}>
                <label className="workspace-field">
                  <span>{copy.members}</span>
                  <select
                    name="customerId"
                    className="form-control"
                    value={selectedCustomerId}
                    onChange={(e) => setSelectedCustomerId(e.target.value)}
                    required
                  >
                    {data.approvedMembers.map((m) => (
                      <option key={m.id} value={m.customerId}>{m.memberNumber} &middot; {m.name}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.collectionTargetTypeLabel}</span>
                  <select
                    id="collections-target-type"
                    name="targetType"
                    className="form-control"
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value as 'loan' | 'rd_installment')}
                  >
                    <option value="loan">{copy.securedLoansWorkbench}</option>
                    <option value="rd_installment">{copy.recurringDeposit}</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerTargetAccountLabel}</span>
                  <select id="collections-target-id" name="targetId" className="form-control" required defaultValue={targets[0]?.id ?? ''}>
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>{t.code} ({t.suggestedAmount})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.paymentMode}</span>
                  <select id="collections-payment-mode" name="paymentMode" className="form-control" defaultValue="cash">
                    <option value="cash">Cash</option>
                    <option value="verified_upi">Verified UPI</option>
                    <option value="cheque">Cheque</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerCollectionAmountLabel}</span>
                  <input id="collections-amount" name="amount" className="form-control" defaultValue={targets[0]?.suggestedAmount ?? '1000.00'} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="collectionDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.collectionRequestId}</span>
                  <input name="requestId" className="form-control" defaultValue="quote-01" required minLength={4} />
                </label>
                <label className="workspace-field">
                  <span>{copy.upiReference}</span>
                  <input name="upiReference" className="form-control" />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready || targets.length === 0}>
                    {copy.opsQuote}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}

          {quote && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.statusLabel}</dt><dd>{quote.status}</dd></div>
              <div><dt>{copy.netPayable}</dt><dd>{quote.totalAmount}</dd></div>
              <div><dt>{copy.tellerBalance}</dt><dd>{quote.cashHandoverEligibleAmount}</dd></div>
              <div><dt>{copy.paymentMode}</dt><dd>{quote.verifiedDigitalAmount} / {quote.pendingClearingAmount}</dd></div>
            </dl>
          )}
        </section>

        {reviewerRole === 'maker' ? (
          <section className="card workspace-panel" aria-labelledby="customer-collections-policy-decision-title">
            <div className="card-header">
              <h2 id="customer-collections-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
            </div>
            <div className="workspace-form-grid">
              <label className="workspace-field workspace-field--full">
                <span>{copy.customerCommandLabel}</span>
                <select
                  name="collectionDecisionKind"
                  className="form-control"
                  value={decisionKind}
                  onChange={(e) => {
                    const next = e.target.value as 'collectionLoanRepayment' | 'postRdReceipt' | 'reverseEvent';
                    setDecisionKind(next);
                    if (next === 'collectionLoanRepayment') setDTargetId(data.loanTargets[0]?.id ?? '');
                    if (next === 'postRdReceipt') setDTargetId(data.rdTargets[0]?.id ?? '');
                  }}
                >
                  <option value="collectionLoanRepayment">collectionLoanRepayment</option>
                  <option value="postRdReceipt">postRdReceipt</option>
                  <option value="reverseEvent">reverseEvent</option>
                </select>
              </label>
              {decisionKind !== 'reverseEvent' ? (
                <>
                  <label className="workspace-field">
                    <span>{copy.customerTargetAccountLabel}</span>
                    <select name="dTargetId" className="form-control" value={dTargetId} onChange={(e) => setDTargetId(e.target.value)}>
                      <option value="">{copy.customerNone}</option>
                      {(decisionKind === 'collectionLoanRepayment' ? data.loanTargets : data.rdTargets).map((t) => (
                        <option key={t.id} value={t.id}>{t.code} ({t.suggestedAmount})</option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.collectionRequestId}</span>
                    <input name="dRequestKey" className="form-control" value={dRequestKey} onChange={(e) => setDRequestKey(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsValueDate}</span>
                    <input name="dDate" type="date" className="form-control" value={dDate} onChange={(e) => setDDate(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerCollectionAmountLabel}</span>
                    <input name="dAmount" className="form-control" value={dAmount} onChange={(e) => setDAmount(e.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <label className="workspace-field">
                    <span>{copy.customerContributionEventLabel}</span>
                    <select name="dEventId" className="form-control" value={dEventId} onChange={(e) => setDEventId(e.target.value)}>
                      <option value="">{copy.customerNone}</option>
                      {data.receipts.filter((r) => r.firstEventId && r.status === 'POSTED').map((r) => (
                        <option key={r.id} value={r.firstEventId!}>{r.receiptRef} ({r.totalAmount})</option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsRequestRef}</span>
                    <input name="dRevSourceRef" className="form-control" value={dRevSourceRef} onChange={(e) => setDRevSourceRef(e.target.value)} />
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
                rules={decisionKind === 'postRdReceipt' ? ['N01', 'N02', 'N04', 'N07', 'N13'] : ['N13']}
                existingObligationRequired={decisionKind !== 'postRdReceipt'}
                buildTarget={() => {
                  if (decisionKind === 'collectionLoanRepayment') {
                    return dTargetId
                      ? {
                          loanId: dTargetId,
                          requestKey: dRequestKey.trim(),
                          sequence: 1,
                          collectionDate: dDate,
                          amount: dAmount.trim(),
                        }
                      : null;
                  }
                  if (decisionKind === 'postRdReceipt') {
                    return dTargetId
                      ? { accountId: dTargetId, requestKey: dRequestKey.trim(), valueDate: dDate, amount: dAmount.trim() }
                      : null;
                  }
                  return dEventId
                    ? { originalEventId: dEventId, sourceRef: dRevSourceRef.trim(), sequence: 1, businessDate: dDate }
                    : null;
                }}
                onRecorded={() => router.refresh()}
              />
            </div>
          </section>
        ) : (
          <section className="card workspace-panel" aria-labelledby="customer-post-collection-title">
            <div className="card-header">
              <h2 id="customer-post-collection-title">{copy.customerPostCollectionTitle}</h2>
            </div>
            {reviewerRole === 'checker' && selectedMember ? (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const mode = String(fd.get('postMode') ?? 'cash') as 'cash' | 'verified_upi' | 'bank_transfer';
                  const child = {
                    targetType,
                    targetId: String(fd.get('targetId') ?? ''),
                    requestKey: String(fd.get('childRequestKey') ?? '').trim(),
                    amount: String(fd.get('amount') ?? '').trim(),
                    decisionId: String(fd.get('decisionId') ?? ''),
                  };
                  if (mode === 'cash') {
                    void sendCollectionCommand({
                      command: 'postCashCollection',
                      memberProfileId: selectedMember.id,
                      requestId: String(fd.get('requestId') ?? '').trim(),
                      collectionDate: String(fd.get('collectionDate') ?? businessDate),
                      children: [child],
                    });
                  } else {
                    void sendCollectionCommand({
                      command: 'confirmDigitalCollection',
                      memberProfileId: selectedMember.id,
                      requestId: String(fd.get('requestId') ?? '').trim(),
                      collectionDate: String(fd.get('collectionDate') ?? businessDate),
                      paymentMode: mode,
                      upiReference: String(fd.get('upiReference') ?? '').trim(),
                      settlementLineId: String(fd.get('settlementLineId') ?? ''),
                      children: [child],
                    });
                  }
                }}
              >
                <label className="workspace-field">
                  <span>{copy.paymentMode}</span>
                  <select name="postMode" className="form-control" value={postMode} onChange={(e) => setPostMode(e.target.value as 'cash' | 'verified_upi' | 'bank_transfer')}>
                    <option value="cash">Cash</option>
                    <option value="verified_upi">Verified UPI</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerTargetAccountLabel}</span>
                  <select name="targetId" className="form-control" required defaultValue={targets[0]?.id ?? ''}>
                    {targets.map((t) => (
                      <option key={t.id} value={t.id}>{t.code} ({t.suggestedAmount})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.collectionRequestId}</span>
                  <input name="requestId" className="form-control" defaultValue="rcpt-post-01" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="childRequestKey" className="form-control" defaultValue="coll-item-01" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="collectionDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerCollectionAmountLabel}</span>
                  <input name="amount" className="form-control" defaultValue={targets[0]?.suggestedAmount ?? '1000.00'} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerDecisionIdLabel}</span>
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {activeDecisions.filter((d) => d.command === 'repayLoan' || d.command === 'acceptDeposit').map((d) => (
                      <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                    ))}
                  </select>
                </label>
                {postMode !== 'cash' && (
                  <>
                    <label className="workspace-field">
                      <span>{copy.upiReference}</span>
                      <input name="upiReference" className="form-control" required />
                    </label>
                    <label className="workspace-field workspace-field--full">
                      <span>{copy.customerBankLineLabel}</span>
                      <select name="settlementLineId" className="form-control" required defaultValue="">
                        <option value="" disabled>{copy.customerBankLineLabel}</option>
                        {creditBankLines.map((l) => (
                          <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready || targets.length === 0}>
                    {postMode === 'cash' ? copy.postCashCollectionBtn : copy.confirmDigitalCollectionBtn}
                  </button>
                </div>
              </form>
            ) : (
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
            )}
          </section>
        )}
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-receipts-title">
        <div className="card-header">
          <h2 id="customer-receipts-title">{copy.customerReceiptsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.receiptRef}</th>
                <th>{copy.fullNameLabel}</th>
                <th>{copy.opsValueDate}</th>
                <th>{copy.paymentMode}</th>
                <th>{copy.netPayable}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.receipts.length === 0 ? (
                <tr><td colSpan={7}>{copy.customerNoReceipts}</td></tr>
              ) : data.receipts.map((r) => {
                const revDecisions = activeDecisions.filter((d) => d.command === 'correctFinancialEvent');
                return (
                  <tr key={r.id}>
                    <td>{r.receiptRef}</td>
                    <td>{r.customerName}</td>
                    <td>{r.collectionDate}</td>
                    <td>{r.paymentMode}</td>
                    <td>{r.totalAmount}</td>
                    <td><span className={`badge ${r.status === 'POSTED' ? 'badge-approved' : 'badge-pending'}`}>{r.status}</span></td>
                    <td>
                      <div className="workspace-row-actions">
                        {reviewerRole && (
                          <button type="button" className="btn btn-secondary btn-sm" disabled={busy || !ready} onClick={() => void openReceipt(r.id)}>
                            {copy.viewReceiptBtn}
                          </button>
                        )}
                        {reviewerRole === 'checker' && r.status === 'POSTED' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendCollectionCommand({
                                command: 'reverseCollection',
                                receiptId: r.id,
                                sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                                businessDate: String(fd.get('businessDate') ?? businessDate),
                                reason: String(fd.get('reason') ?? '').trim(),
                                decisionId: String(fd.get('decisionId') ?? ''),
                              });
                            }}
                          >
                            <input name="sourceRef" className="form-control" defaultValue="coll-rev-01" required />
                            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                            <input name="reason" className="form-control" defaultValue="Customer reversal request" required />
                            <select name="decisionId" className="form-control" required defaultValue={revDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {revDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !ready}>
                              {copy.reverseCollectionBtn}
                            </button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {receiptDetail && (
        <section className="card workspace-panel" aria-labelledby="customer-receipt-detail-title">
          <div className="card-header">
            <h2 id="customer-receipt-detail-title">{receiptDetail.receiptRef}</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
              {copy.printReceiptBtn}
            </button>
          </div>
          <dl className="workspace-kv-list">
            <div><dt>{copy.memberNumber}</dt><dd>{receiptDetail.memberNumber} &middot; {receiptDetail.customerName}</dd></div>
            <div><dt>{copy.opsValueDate}</dt><dd>{receiptDetail.collectionDate}</dd></div>
            <div><dt>{copy.paymentMode}</dt><dd>{receiptDetail.paymentMode}</dd></div>
            <div><dt>{copy.netPayable}</dt><dd>{receiptDetail.totalAmount}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
