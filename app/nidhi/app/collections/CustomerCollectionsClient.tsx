'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import {
  Drawer,
  InlineNotice,
  MetricStrip,
  PageHeader,
  ReceiptTemplate,
  SectionTabs,
  type MetricItem,
} from '@/components/nidhi/ui';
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
    requiresBankReturn: boolean;
    returnLines: { id: string; reference: string; postingDate: string; bankLabel: string }[];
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
  const [activeTab, setActiveTab] = useState<'receipts' | 'collect' | 'policy'>('receipts');
  const [collectDrawerOpen, setCollectDrawerOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [targetType, setTargetType] = useState<'loan' | 'rd_installment'>('loan');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quote, setQuote] = useState<QuoteSummary | null>(null);
  const [receiptDetail, setReceiptDetail] = useState<ReceiptDetail | null>(null);
  const [decisionKind, setDecisionKind] = useState<'collectionLoanRepayment' | 'postRdReceipt' | 'reverseEvent'>('collectionLoanRepayment');
  const [dTargetId, setDTargetId] = useState(data.loanTargets[0]?.id ?? '');
  const [dRequestKey, setDRequestKey] = useState('');
  const [dDate, setDDate] = useState(businessDate);
  const [dAmount, setDAmount] = useState(data.loanTargets[0]?.suggestedAmount ?? '1000.00');
  const [dEventId, setDEventId] = useState(data.receipts.find((r) => r.firstEventId)?.firstEventId ?? '');
  const [dRevSourceRef, setDRevSourceRef] = useState('coll-rev-01');
  const [dReturnLineId, setDReturnLineId] = useState('');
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
  const reversalReceipt = data.receipts.find((receipt) => receipt.firstEventId === dEventId);
  const decisionReturnLine = reversalReceipt?.returnLines.find((line) => line.id === dReturnLineId);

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
  const metrics: MetricItem[] = [
    { id: 'total-receipts', label: copy.customerReceiptsTitle, value: numbers.format(data.summary.totalReceipts), icon: 'receipt_long' },
    { id: 'posted-receipts', label: copy.policyApproved, value: numbers.format(data.summary.postedReceipts), icon: 'check_circle' },
    { id: 'reversed-receipts', label: copy.customerReversedReceiptsLabel, value: numbers.format(data.summary.reversedReceipts), icon: 'undo' },
    { id: 'active-targets', label: copy.customerActiveTargetsLabel, value: numbers.format(data.summary.activeTargets), icon: 'assignment' },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.collectionsWorkbench}
        subtitle={copy.customerCollectionQuoteNote}
        actions={reviewerRole ? (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setCollectDrawerOpen(true)}>
            {copy.customerCollectionQuoteTitle}
          </button>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.collectionsWorkbench} />

      <SectionTabs
        ariaLabel={copy.collectionsWorkbench}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'receipts', label: copy.customerReceiptsTitle, count: data.receipts.length, icon: 'receipt_long' },
          { id: 'collect', label: copy.customerPostCollectionTitle, icon: 'payments' },
          { id: 'policy', label: copy.customerPolicyDecisionSection, icon: 'policy' },
        ]}
      />

      <Drawer
        open={collectDrawerOpen}
        onClose={() => setCollectDrawerOpen(false)}
        title={copy.customerCollectionQuoteTitle}
        subtitle={copy.customerCollectionQuoteNote}
        wide
        closeLabel={copy.uiClose}
      >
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
      </Drawer>

        {activeTab === 'policy' && reviewerRole === 'maker' && (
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
                    <select name="dEventId" className="form-control" value={dEventId} onChange={(e) => {
                      setDEventId(e.target.value);
                      setDReturnLineId('');
                    }}>
                      <option value="">{copy.customerNone}</option>
                      {data.receipts.filter((r) => r.firstEventId && r.status === 'POSTED').map((r) => (
                        <option key={r.id} value={r.firstEventId!}>{r.receiptRef} ({r.totalAmount})</option>
                      ))}
                    </select>
                  </label>
                  {reversalReceipt?.requiresBankReturn ? (
                    <label className="workspace-field">
                      <span>{copy.customerBankLineLabel}</span>
                      <select className="form-control" value={dReturnLineId} onChange={(e) => setDReturnLineId(e.target.value)}>
                        <option value="">{copy.customerNone}</option>
                        {reversalReceipt.returnLines.map((line) => (
                          <option key={line.id} value={line.id}>{line.reference} · {line.postingDate} · {line.bankLabel}</option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="workspace-field">
                      <span>{copy.opsRequestRef}</span>
                      <input name="dRevSourceRef" className="form-control" value={dRevSourceRef} onChange={(e) => setDRevSourceRef(e.target.value)} />
                    </label>
                  )}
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
                  if (!dEventId || (reversalReceipt?.requiresBankReturn && !decisionReturnLine)) return null;
                  return {
                    originalEventId: dEventId,
                    sourceRef: decisionReturnLine?.reference ?? dRevSourceRef.trim(),
                    sequence: 1,
                    businessDate: decisionReturnLine?.postingDate ?? dDate,
                    ...(decisionReturnLine && { settlementLineId: decisionReturnLine.id }),
                  };
                }}
                onRecorded={() => router.refresh()}
              />
            </div>
          </section>
        )}
        {activeTab === 'collect' && reviewerRole !== 'maker' && (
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

      {activeTab === 'receipts' && (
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
                const digital = r.requiresBankReturn;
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
                        {reviewerRole === 'checker' && r.status === 'POSTED' && (!digital || r.itemCount === 1) && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              const bankLine = r.returnLines.find((line) => line.id === fd.get('settlementLineId'));
                              if (digital && !bankLine) return;
                              void sendCollectionCommand({
                                command: 'reverseCollection',
                                receiptId: r.id,
                                sourceRef: bankLine?.reference ?? String(fd.get('sourceRef') ?? '').trim(),
                                businessDate: bankLine?.postingDate ?? String(fd.get('businessDate') ?? businessDate),
                                reason: String(fd.get('reason') ?? '').trim(),
                                decisionId: String(fd.get('decisionId') ?? ''),
                                ...(bankLine && { settlementLineId: bankLine.id }),
                              });
                            }}
                          >
                            {digital ? (
                              <select name="settlementLineId" aria-label={copy.customerBankLineLabel} className="form-control" required defaultValue="">
                                <option value="" disabled>{copy.customerBankLineLabel}</option>
                                {r.returnLines.map((line) => (
                                  <option key={line.id} value={line.id}>{line.reference} · {line.postingDate} · {line.bankLabel}</option>
                                ))}
                              </select>
                            ) : (
                              <>
                                <input name="sourceRef" className="form-control" defaultValue="coll-rev-01" required />
                                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                              </>
                            )}
                            <input name="reason" className="form-control" aria-label={copy.customerVoucherReasonLabel}
                              placeholder={copy.customerVoucherReasonLabel} defaultValue={digital ? undefined : 'Customer reversal request'} required />
                            <select name="decisionId" className="form-control" required defaultValue={revDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {revDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy || !ready || (digital && r.returnLines.length === 0)}>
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
      )}

      <Drawer
        open={Boolean(receiptDetail)}
        onClose={() => setReceiptDetail(null)}
        title={receiptDetail ? receiptDetail.receiptRef : ''}
        wide
        closeLabel={copy.uiClose}
      >
        {receiptDetail && (
          <section aria-labelledby="customer-receipt-detail-title">
            <h2 id="customer-receipt-detail-title" className="sr-only">{receiptDetail.receiptRef}</h2>
            <ReceiptTemplate
              copy={copy}
              companyName={copy.collectionsWorkbench}
              branchName={activeBranchId}
              documentType={copy.customerReceiptsTitle}
              reference={receiptDetail.receiptRef}
              effectiveDate={receiptDetail.collectionDate}
              status="POSTED"
              summaryItems={[
                { label: copy.memberNumber, value: `${receiptDetail.memberNumber} · ${receiptDetail.customerName}` },
                { label: copy.opsValueDate, value: receiptDetail.collectionDate },
                { label: copy.paymentMode, value: receiptDetail.paymentMode },
                { label: copy.netPayable, value: receiptDetail.totalAmount },
              ]}
            />
          </section>
        )}
      </Drawer>
    </div>
  );
}
