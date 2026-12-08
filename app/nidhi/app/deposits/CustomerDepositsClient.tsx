'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_DEPOSITS_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type DepositsData = {
  summary: {
    activeFds: number;
    activeRds: number;
    approvedProducts: number;
    pendingSettlements: number;
  };
  products: {
    versionId: string;
    productCode: string;
    kind: string;
    versionCode: string;
    effectiveFrom: string;
    effectiveTo: string;
    calculation: string;
    payoutFrequency: string;
  }[];
  approvedMembers: { id: string; memberNumber: string; name: string }[];
  accounts: {
    id: string;
    accountNumber: string;
    kind: string;
    status: string;
    memberNumber: string;
    memberName: string;
    productCode: string;
    versionCode: string;
    openedOn: string;
    maturityDate: string;
    tenureMonths: number;
    contractedAmount: string;
    annualRate: string;
    encumbered: boolean;
  }[];
  corrections: {
    id: string;
    accountNumber: string;
    correctionType: string;
    businessDate: string;
    netDelta: string;
    status: string;
  }[];
  settlements: {
    id: string;
    accountId: string;
    accountNumber: string;
    settlementType: string;
    status: string;
    businessDate: string;
    quoteHash: string;
    fundedPrincipal: string;
    grossEarnedInterest: string;
    netPayable: string;
    reviewReason: string | null;
  }[];
  contributions: {
    id: string;
    accountId: string;
    accountNumber: string;
    kind: string;
    requestKey: string;
    amount: string;
    valueDate: string;
    eventId: string;
  }[];
  activePolicyVersionId: string | null;
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
    receipt: { requestKey: string; valueDate: string; amount: string } | null;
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

type QuoteResult = {
  productCode: string;
  kind: string;
  quoteHash: string;
  quote: {
    openedOn: string;
    maturityDate: string;
    maturityPayoutDate: string;
    tenureMonths: number;
    annualRate: string;
    plannedPrincipal: string;
    grossInterest: string;
  };
};

type DepositDecisionKind =
  | 'openDeposit'
  | 'fundFixedDeposit'
  | 'postRdReceipt'
  | 'reverseEvent'
  | 'approveSettlement'
  | 'settlementLiability'
  | 'maturityPayout';

type RecurringQuote = {
  draft: { components: { principal: string } };
  allocation: { installmentId: string; sequence: number; dueDate: string; amount: string }[];
};

export default function CustomerDepositsClient({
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
  data: DepositsData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [kindFilter, setKindFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quote, setQuote] = useState<QuoteResult>();
  const [decisionKind, setDecisionKind] = useState<DepositDecisionKind>('openDeposit');
  const [decisionAccountId, setDecisionAccountId] = useState(data.accounts[0]?.id ?? '');
  const [rdKey, setRdKey] = useState('');
  const [rdDate, setRdDate] = useState(businessDate);
  const [rdAmount, setRdAmount] = useState('');
  const [rdQuote, setRdQuote] = useState<{ key: string; data: RecurringQuote } | null>(null);
  const rdTarget = { accountId: decisionAccountId, requestKey: rdKey.trim(), valueDate: rdDate, amount: rdAmount.trim() };
  const rdQuoteKey = JSON.stringify([activeBranchId, data.activePolicyVersionId, rdTarget]);
  const currentRdQuote = rdQuote?.key === rdQuoteKey ? rdQuote.data : null;
  const [revEventId, setRevEventId] = useState(data.contributions[0]?.eventId ?? '');
  const [revSourceRef, setRevSourceRef] = useState('dep-rev-01');
  const [decisionSettlementId, setDecisionSettlementId] = useState(data.settlements[0]?.id ?? '');
  const [settlementPostingKind, setSettlementPostingKind] = useState<'matured' | 'unclaimed' | 'renewal_transfer'>('matured');
  const [renewProductCode, setRenewProductCode] = useState(data.products.find((p) => p.kind === 'FD')?.productCode ?? '');
  const [renewTenure, setRenewTenure] = useState('12');
  const renewEvidenceHash = 'e'.repeat(64);

  const numbers = new Intl.NumberFormat(language);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.accounts.filter((a) => {
      if (kindFilter !== 'all' && a.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        a.accountNumber.toLowerCase().includes(q) ||
        a.memberNumber.toLowerCase().includes(q) ||
        a.memberName.toLowerCase().includes(q) ||
        a.productCode.toLowerCase().includes(q)
      );
    });
  }, [data.accounts, kindFilter, query]);

  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );
  const debitBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'DEBIT'),
    [data.bankLines],
  );

  async function sendDepositCommand(
    payload: Record<string, unknown>,
    options?: { resetForm?: HTMLFormElement; onData?: (val: unknown) => void },
  ) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_DEPOSITS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      options?.onData?.(json?.data);
      if (!['quoteDeposit', 'quoteRdReceipt', 'listMaturities'].includes(String(payload.command))) {
        setNotice({ error: false, message: copy.dividendSaved });
        options?.resetForm?.reset();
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
    await sendDepositCommand(
      {
        command: 'quoteDeposit',
        productCode: String(fd.get('productCode') ?? ''),
        openedOn: String(fd.get('openedOn') ?? businessDate),
        tenureMonths: Number(fd.get('tenureMonths') ?? 12),
        amount: String(fd.get('amount') ?? '').trim(),
      },
      { onData: (d) => setQuote(d as QuoteResult) },
    );
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote) return;
    const form = event.currentTarget;
    const fd = new FormData(form);
    await sendDepositCommand(
      {
        command: 'applyDeposit',
        requestKey: String(fd.get('requestKey') ?? '').trim(),
        memberId: String(fd.get('memberId') ?? ''),
        productCode: quote.productCode,
        openedOn: quote.quote.openedOn,
        tenureMonths: quote.quote.tenureMonths,
        amount: String(fd.get('amount') ?? ''),
        quoteHash: quote.quoteHash,
        evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      },
      { resetForm: form },
    );
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.deposits}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">savings</span>
          <div><h2 className="stat-label">{copy.customerActiveFixed}</h2><p className="stat-value">{numbers.format(data.summary.activeFds)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">calendar_month</span>
          <div><h2 className="stat-label">{copy.customerActiveRecurring}</h2><p className="stat-value">{numbers.format(data.summary.activeRds)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">inventory_2</span>
          <div><h2 className="stat-label">{copy.customerApprovedProducts}</h2><p className="stat-value">{numbers.format(data.summary.approvedProducts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">event_available</span>
          <div><h2 className="stat-label">{copy.reviewSettlementsCount}</h2><p className="stat-value">{numbers.format(data.summary.pendingSettlements)}</p></div>
        </article>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-deposit-quote-title">
          <div className="card-header">
            <h2 id="customer-deposit-quote-title">{copy.customerDepositQuoteTitle}</h2>
          </div>
          <p className="workspace-muted">{copy.customerQuoteOnlyNote}</p>
          {data.products.length === 0 ? (
            <p className="workspace-muted">{copy.customerNoApprovedProducts}</p>
          ) : (
            <form className="workspace-form-grid" onSubmit={(e) => void runQuote(e)}>
              <label className="workspace-field">
                <span>{copy.customerDepositProductLabel}</span>
                <select name="productCode" className="form-control" required defaultValue={data.products[0]?.productCode}>
                  {data.products.map((p) => (
                    <option key={p.versionId} value={p.productCode}>
                      {p.productCode} ({p.kind} &middot; {p.versionCode})
                    </option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerOpenedOnLabel}</span>
                <input name="openedOn" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.tenureMonths}</span>
                <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={12} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerInstallmentOrPrincipalLabel}</span>
                <input name="amount" className="form-control" defaultValue="10000.00" required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.opsQuote}
                </button>
              </div>
            </form>
          )}

          {quote && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.annualRatePct}</dt><dd>{quote.quote.annualRate}%</dd></div>
              <div><dt>{copy.customerPlannedPrincipal}</dt><dd>{quote.quote.plannedPrincipal}</dd></div>
              <div><dt>{copy.maturityGrossInterest}</dt><dd>{quote.quote.grossInterest}</dd></div>
              <div><dt>{copy.maturityDate}</dt><dd>{quote.quote.maturityDate}</dd></div>
              <div><dt>{copy.customerMaturityPayoutDate}</dt><dd>{quote.quote.maturityPayoutDate}</dd></div>
            </dl>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-apply-deposit-title">
          <div className="card-header">
            <h2 id="customer-apply-deposit-title">{copy.customerApplyDepositTitle}</h2>
          </div>
          {reviewerRole === 'maker' ? (
            !quote ? (
              <p className="workspace-muted">{copy.customerQuoteOnlyNote}</p>
            ) : (
              <form className="workspace-form-grid" onSubmit={(e) => void submitApplication(e)}>
                <label className="workspace-field">
                  <span>{copy.members}</span>
                  <select name="memberId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                    {data.approvedMembers.map((m) => (
                      <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerInstallmentOrPrincipalLabel}</span>
                  <input name="amount" className="form-control" defaultValue={quote.quote.plannedPrincipal} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="requestKey" className="form-control" required minLength={4} maxLength={64} />
                </label>
                <label className="workspace-field">
                  <span>{copy.approvalHash}</span>
                  <input name="evidenceHash" className="form-control" required minLength={64} maxLength={64} pattern="[a-fA-F0-9]{64}" />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerApplyDepositTitle}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>
      </div>

      {reviewerRole === 'maker' && (
        <section className="card workspace-panel" aria-labelledby="customer-deposits-policy-decision-title">
          <div className="card-header">
            <h2 id="customer-deposits-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
          </div>
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.customerCommandLabel}</span>
              <select
                name="depositDecisionKind"
                className="form-control"
                value={decisionKind}
                onChange={(e) => setDecisionKind(e.target.value as DepositDecisionKind)}
              >
                <option value="openDeposit">openDeposit</option>
                <option value="fundFixedDeposit">fundFixedDeposit</option>
                <option value="postRdReceipt">postRdReceipt</option>
                <option value="reverseEvent">reverseEvent</option>
                <option value="approveSettlement">approveSettlement</option>
                <option value="settlementLiability">settlementLiability</option>
                <option value="maturityPayout">maturityPayout</option>
              </select>
            </label>
            {(decisionKind === 'openDeposit' || decisionKind === 'fundFixedDeposit' || decisionKind === 'postRdReceipt') && (
              <label className="workspace-field">
                <span>{copy.opsAccountId}</span>
                <select name="decisionAccountId" className="form-control" value={decisionAccountId} onChange={(e) => setDecisionAccountId(e.target.value)}>
                  <option value="">{copy.customerNone}</option>
                  {data.accounts.filter((account) => decisionKind !== 'postRdReceipt' || (
                    account.kind === 'RD' && ['funding_pending', 'active'].includes(account.status)
                  )).map((a) => (
                    <option key={a.id} value={a.id}>{a.accountNumber} ({a.kind} &middot; {a.status})</option>
                  ))}
                </select>
              </label>
            )}
            {decisionKind === 'postRdReceipt' && (
              <>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="rdKey" className="form-control" value={rdKey} onChange={(e) => setRdKey(e.target.value)} />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="rdDate" type="date" className="form-control" value={rdDate} onChange={(e) => setRdDate(e.target.value)} />
                </label>
                <label className="workspace-field">
                  <span>{copy.customerCollectionAmountLabel}</span>
                  <input name="rdAmount" className="form-control" value={rdAmount} onChange={(e) => setRdAmount(e.target.value)} />
                </label>
                <div className="workspace-form-actions">
                  <button type="button" className="btn btn-secondary"
                    disabled={busy || !ready || !rdTarget.accountId || !rdTarget.requestKey || !rdTarget.valueDate || !rdTarget.amount}
                    onClick={() => void sendDepositCommand({ command: 'quoteRdReceipt', ...rdTarget }, {
                      onData: (value) => setRdQuote({ key: rdQuoteKey, data: value as RecurringQuote }),
                    })}>
                    {copy.customerCollectionQuoteTitle}
                  </button>
                </div>
                {currentRdQuote && (
                  <dl className="workspace-kv-list workspace-field--full" role="status">
                    <div><dt>{copy.customerCollectionAmountLabel}</dt><dd>{currentRdQuote.draft.components.principal}</dd></div>
                    {currentRdQuote.allocation.map((item) => (
                      <div key={item.installmentId}>
                        <dt>{numbers.format(item.sequence)} · {item.dueDate}</dt><dd>{item.amount}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </>
            )}
            {decisionKind === 'reverseEvent' && (
              <>
                <label className="workspace-field">
                  <span>{copy.customerContributionEventLabel}</span>
                  <select name="revEventId" className="form-control" value={revEventId} onChange={(e) => setRevEventId(e.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {data.contributions.map((c) => (
                      <option key={c.id} value={c.eventId}>{c.accountNumber} &middot; {c.amount} ({c.valueDate})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.opsRequestRef}</span>
                  <input name="revSourceRef" className="form-control" value={revSourceRef} onChange={(e) => setRevSourceRef(e.target.value)} />
                </label>
              </>
            )}
            {(decisionKind === 'approveSettlement' || decisionKind === 'settlementLiability' || decisionKind === 'maturityPayout') && (
              <>
                <label className="workspace-field">
                  <span>{copy.settlements}</span>
                  <select name="decisionSettlementId" className="form-control" value={decisionSettlementId} onChange={(e) => setDecisionSettlementId(e.target.value)}>
                    <option value="">{copy.customerNone}</option>
                    {data.settlements.map((s) => (
                      <option key={s.id} value={s.id}>{s.accountNumber} ({s.settlementType} &middot; {s.status})</option>
                    ))}
                  </select>
                </label>
                {decisionKind === 'settlementLiability' && (
                  <label className="workspace-field">
                    <span>{copy.customerPostingKindLabel}</span>
                    <select
                      name="settlementPostingKind"
                      className="form-control"
                      value={settlementPostingKind}
                      onChange={(e) => setSettlementPostingKind(e.target.value as 'matured' | 'unclaimed' | 'renewal_transfer')}
                    >
                      <option value="matured">matured</option>
                      <option value="unclaimed">unclaimed</option>
                      <option value="renewal_transfer">renewal_transfer</option>
                    </select>
                  </label>
                )}
                {decisionKind === 'approveSettlement' && (
                  <>
                    <label className="workspace-field">
                      <span>{copy.customerDepositProductLabel}</span>
                      <select name="renewProductCode" className="form-control" value={renewProductCode} onChange={(e) => setRenewProductCode(e.target.value)}>
                        <option value="">{copy.customerNone}</option>
                        {data.products.filter((p) => p.kind === 'FD').map((p) => (
                          <option key={p.versionId} value={p.productCode}>{p.productCode}</option>
                        ))}
                      </select>
                    </label>
                    <label className="workspace-field">
                      <span>{copy.tenureMonths}</span>
                      <input name="renewTenure" type="number" className="form-control" value={renewTenure} onChange={(e) => setRenewTenure(e.target.value)} />
                    </label>
                  </>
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
              rules={
                decisionKind === 'openDeposit' || decisionKind === 'fundFixedDeposit'
                  ? ['N01', 'N02', 'N03', 'N04', 'N05', 'N07', 'N13']
                  : decisionKind === 'postRdReceipt'
                    ? ['N01', 'N02', 'N04', 'N07', 'N13']
                    : decisionKind === 'reverseEvent'
                      ? ['N13']
                      : ['N06', 'N13']
              }
              existingObligationRequired={
                decisionKind === 'reverseEvent' ||
                decisionKind === 'approveSettlement' ||
                decisionKind === 'settlementLiability' ||
                decisionKind === 'maturityPayout'
              }
              buildTarget={() => {
                if (decisionKind === 'openDeposit' || decisionKind === 'fundFixedDeposit') {
                  return decisionAccountId ? { accountId: decisionAccountId } : null;
                }
                if (decisionKind === 'postRdReceipt') {
                  return currentRdQuote ? rdTarget : null;
                }
                if (decisionKind === 'reverseEvent') {
                  return revEventId
                    ? { originalEventId: revEventId, sourceRef: revSourceRef.trim(), sequence: 1, businessDate }
                    : null;
                }
                if (!decisionSettlementId) return null;
                if (decisionKind === 'approveSettlement') {
                  const sel = data.settlements.find((s) => s.id === decisionSettlementId);
                  if (sel?.settlementType === 'RENEWAL') {
                    return {
                      settlementId: decisionSettlementId,
                      businessDate: sel.businessDate,
                      newProductCode: renewProductCode,
                      tenureMonths: Number(renewTenure),
                      newEvidenceHash: renewEvidenceHash,
                    };
                  }
                  return { settlementId: decisionSettlementId };
                }
                if (decisionKind === 'settlementLiability') {
                  return { settlementId: decisionSettlementId, businessDate, postingKind: settlementPostingKind };
                }
                return { settlementId: decisionSettlementId, businessDate };
              }}
              onRecorded={() => router.refresh()}
            />
          </div>
        </section>
      )}

      <section className="card workspace-panel" aria-labelledby="customer-deposit-accounts-title">
        <div className="card-header">
          <h2 id="customer-deposit-accounts-title">{copy.customerDepositAccountsTitle}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input id="deposits-search" name="query" type="search" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={copy.search} />
            </label>
            <label className="workspace-filter">
              <span>{copy.depositType}</span>
              <select id="deposits-kind-filter" name="kindFilter" className="form-control" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
                <option value="all">{copy.customerAllTypes}</option>
                <option value="FD">{copy.fixedDeposit}</option>
                <option value="RD">{copy.recurringDeposit}</option>
              </select>
            </label>
          </div>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.opsAccountId}</th>
                <th>{copy.depositType}</th>
                <th>{copy.members}</th>
                <th>{copy.postedPrincipal}</th>
                <th>{copy.annualRatePct}</th>
                <th>{copy.maturityDate}</th>
                <th>{copy.customerLienLabel}</th>
                <th>{copy.statusLabel}</th>
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 9 : 8}>{copy.noDeposits}</td></tr>
              ) : filteredAccounts.map((a) => {
                const openDecisions = activeDecisions.filter((d) => d.command === 'openDeposit' && d.subjectRef === a.id);
                const rdDecisions = activeDecisions.filter((d) => d.command === 'acceptDeposit' && d.subjectRef === a.id);
                return (
                  <tr key={a.id}>
                    <td>{a.accountNumber}</td>
                    <td>{a.kind === 'FD' ? copy.fixedDeposit : copy.recurringDeposit}</td>
                    <td>{a.memberNumber} &middot; {a.memberName}</td>
                    <td>{a.contractedAmount}</td>
                    <td>{a.annualRate}%</td>
                    <td>{a.maturityDate}</td>
                    <td>{a.encumbered ? copy.customerLienLabel : copy.customerNoLienLabel}</td>
                    <td><span className={`badge ${a.status === 'active' ? 'badge-approved' : 'badge-pending'}`}>{a.status}</span></td>
                    {reviewerRole === 'checker' && (
                      <td>
                        {a.status === 'approval_pending' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const decisionId = String(new FormData(e.currentTarget).get('decisionId') ?? '');
                              void sendDepositCommand({ command: 'approveDeposit', accountId: a.id, decisionId });
                            }}
                          >
                            <select name="decisionId" className="form-control" required defaultValue={openDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {openDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.approveButton}</button>
                          </form>
                        )}
                        {a.status === 'funding_pending' && a.kind === 'FD' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendDepositCommand({
                                command: 'fundFixedDeposit',
                                accountId: a.id,
                                decisionId: String(fd.get('decisionId') ?? ''),
                                settlementLineId: String(fd.get('settlementLineId') ?? ''),
                              });
                            }}
                          >
                            <select name="decisionId" className="form-control" required defaultValue={openDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {openDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <select name="settlementLineId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerBankLineLabel}</option>
                              {creditBankLines.map((l) => <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerFundDepositBtn}</button>
                          </form>
                        )}
                        {a.kind === 'RD' && (a.status === 'funding_pending' || a.status === 'active') && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              const decisionId = String(fd.get('decisionId') ?? '');
                              const receipt = rdDecisions.find((decision) => decision.id === decisionId)?.receipt;
                              void sendDepositCommand({
                                command: 'postRdReceipt',
                                accountId: a.id,
                                requestKey: receipt?.requestKey ?? String(fd.get('requestKey') ?? '').trim(),
                                valueDate: receipt?.valueDate ?? String(fd.get('valueDate') ?? businessDate),
                                amount: receipt?.amount ?? String(fd.get('amount') ?? a.contractedAmount).trim(),
                                decisionId,
                              });
                            }}
                          >
                            {rdDecisions.some((decision) => !decision.receipt) && (
                              <>
                                <input name="requestKey" className="form-control" aria-label={copy.opsRequestRef} />
                                <input name="valueDate" type="date" className="form-control" aria-label={copy.opsValueDate} defaultValue={businessDate} />
                                <input name="amount" className="form-control" aria-label={copy.customerCollectionAmountLabel} defaultValue={a.contractedAmount} />
                              </>
                            )}
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {rdDecisions.map((d) => (
                                <option key={d.id} value={d.id}>
                                  {d.receipt ? `${d.receipt.requestKey} · ${d.receipt.valueDate} · ${d.receipt.amount}` : d.id.slice(0, 12)}
                                </option>
                              ))}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerPostRdReceiptBtn}</button>
                          </form>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-deposit-contributions-title">
          <div className="card-header">
            <h2 id="customer-deposit-contributions-title">{copy.customerContributionsTitle}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsAccountId}</th>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.postedPrincipal}</th>
                  {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {data.contributions.length === 0 ? (
                  <tr><td colSpan={reviewerRole === 'checker' ? 4 : 3}>{copy.noDeposits}</td></tr>
                ) : data.contributions.map((c) => {
                  const revDecisions = activeDecisions.filter((d) => d.command === 'correctFinancialEvent' && d.subjectRef === c.accountId);
                  return (
                    <tr key={c.id}>
                      <td>{c.accountNumber} ({c.kind})</td>
                      <td>{c.valueDate}</td>
                      <td>{c.amount}</td>
                      {reviewerRole === 'checker' && (
                        <td>
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendDepositCommand({
                                command: 'reverseDepositContribution',
                                originalEventId: c.eventId,
                                sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                                businessDate: String(fd.get('businessDate') ?? businessDate),
                                decisionId: String(fd.get('decisionId') ?? ''),
                              });
                            }}
                          >
                            <input name="sourceRef" className="form-control" defaultValue={`dep-rev-${c.id.slice(0, 8)}`} required />
                            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                            <select name="decisionId" className="form-control" required defaultValue={revDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {revDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                              {copy.reverseCollectionBtn}
                            </button>
                          </form>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-quote-settlement-title">
          <div className="card-header">
            <h2 id="customer-quote-settlement-title">{copy.customerQuoteSettlementTitle}</h2>
          </div>
          {reviewerRole === 'maker' && data.activePolicyVersionId ? (
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void sendDepositCommand({
                  command: 'quoteSettlement',
                  accountId: String(fd.get('accountId') ?? ''),
                  requestKey: String(fd.get('requestKey') ?? '').trim(),
                  settlementType: String(fd.get('settlementType') ?? 'MATURITY'),
                  requestedDate: String(fd.get('requestedDate') ?? businessDate),
                  businessDate: String(fd.get('businessDate') ?? businessDate),
                  evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                  policyVersionId: data.activePolicyVersionId,
                });
              }}
            >
              <label className="workspace-field">
                <span>{copy.opsAccountId}</span>
                <select name="accountId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerNone}</option>
                  {data.accounts.filter((a) => a.status === 'active').map((a) => (
                    <option key={a.id} value={a.id}>{a.accountNumber} ({a.kind})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.settlementType}</span>
                <select name="settlementType" className="form-control" defaultValue="MATURITY">
                  <option value="MATURITY">MATURITY</option>
                  <option value="PREMATURE_CLOSURE">PREMATURE_CLOSURE</option>
                  <option value="RENEWAL">RENEWAL</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="requestKey" className="form-control" defaultValue="settle-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="requestedDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" defaultValue={'d'.repeat(64)} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerQuoteSettlementBtn}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-settlements-title">
        <div className="card-header">
          <h2 id="customer-settlements-title">{copy.settlements}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.opsAccountId}</th>
                <th>{copy.settlementType}</th>
                <th>{copy.netPayable}</th>
                <th>{copy.statusLabel}</th>
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {data.settlements.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 5 : 4}>{copy.noSettlements}</td></tr>
              ) : data.settlements.map((s) => {
                const closeDecisions = activeDecisions.filter((d) => d.command === 'closeDeposit' && d.subjectRef === s.accountId);
                const renewDecisions = activeDecisions.filter((d) => d.command === 'renewDeposit' && d.subjectRef === s.accountId);
                return (
                  <tr key={s.id}>
                    <td>{s.accountNumber}</td>
                    <td>{s.settlementType}</td>
                    <td>{s.netPayable}</td>
                    <td>{s.status}{s.reviewReason ? ` (${s.reviewReason})` : ''}</td>
                    {reviewerRole === 'checker' && (
                      <td>
                        {s.status === 'QUOTED' && s.settlementType !== 'RENEWAL' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendDepositCommand({
                                command: 'executeSettlement',
                                settlementId: s.id,
                                expectedQuoteHash: s.quoteHash,
                                businessDate: s.businessDate,
                                approvalDecisionId: String(fd.get('approvalDecisionId') ?? ''),
                                decisionId: String(fd.get('decisionId') ?? ''),
                              });
                            }}
                          >
                            <select name="approvalDecisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerTermsDecisionLabel}</option>
                              {closeDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerPostingDecisionLabel}</option>
                              {closeDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerExecuteSettlementBtn}</button>
                          </form>
                        )}
                        {s.status === 'QUOTED' && s.settlementType === 'RENEWAL' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendDepositCommand({
                                command: 'renewDeposit',
                                settlementId: s.id,
                                expectedQuoteHash: s.quoteHash,
                                businessDate: s.businessDate,
                                newProductCode: String(fd.get('newProductCode') ?? renewProductCode),
                                tenureMonths: Number(fd.get('tenureMonths') ?? 12),
                                newEvidenceHash: renewEvidenceHash,
                                approvalDecisionId: String(fd.get('approvalDecisionId') ?? ''),
                                liabilityDecisionId: String(fd.get('liabilityDecisionId') ?? ''),
                                renewalDecisionId: String(fd.get('renewalDecisionId') ?? ''),
                              });
                            }}
                          >
                            <select name="newProductCode" className="form-control" defaultValue={renewProductCode}>
                              {data.products.filter((p) => p.kind === 'FD').map((p) => (
                                <option key={p.versionId} value={p.productCode}>{p.productCode}</option>
                              ))}
                            </select>
                            <input name="tenureMonths" type="number" className="form-control" defaultValue={12} required />
                            <select name="approvalDecisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {renewDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>)}
                            </select>
                            <select name="liabilityDecisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerPostingDecisionLabel}</option>
                              {closeDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>)}
                            </select>
                            <select name="renewalDecisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerRenewDepositBtn}</option>
                              {renewDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 10)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerRenewDepositBtn}</button>
                          </form>
                        )}
                        {s.status === 'PAYMENT_PENDING' && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendDepositCommand({
                                command: 'settleMaturityPayout',
                                settlementId: s.id,
                                businessDate: String(fd.get('businessDate') ?? businessDate),
                                decisionId: String(fd.get('decisionId') ?? ''),
                                settlementLineId: String(fd.get('settlementLineId') ?? ''),
                              });
                            }}
                          >
                            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {closeDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <select name="settlementLineId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerBankLineLabel}</option>
                              {debitBankLines.map((l) => <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>{copy.customerPayoutMaturityBtn}</button>
                          </form>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-accrual-corrections-title">
        <div className="card-header">
          <h2 id="customer-accrual-corrections-title">{copy.accrualCorrections}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.opsAccountId}</th>
                <th>{copy.netDelta}</th>
                <th>{copy.statusLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.corrections.length === 0 ? (
                <tr><td colSpan={3}>{copy.noAccrualCorrections}</td></tr>
              ) : data.corrections.map((c) => (
                <tr key={c.id}>
                  <td>{c.accountNumber}</td>
                  <td>{c.netDelta}</td>
                  <td>{c.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
