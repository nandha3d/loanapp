'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerCollateralCustodyPanel from '@/components/nidhi/CustomerCollateralCustodyPanel';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { CollateralCustodyRecord } from '@/lib/nidhi/collateralCustody';
import {
  Drawer,
  InlineNotice,
  MetricStrip,
  PageHeader,
  SectionTabs,
  type MetricItem,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_LENDING_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type LendingData = {
  summary: {
    totalLoans: number;
    pendingFunding: number;
    activeLoans: number;
    approvedTerms: number;
  };
  loans: {
    id: string;
    loanId: string;
    loanCode: string;
    memberNumber: string;
    memberName: string;
    collateralClass: string;
    principal: string;
    outstandingPrincipal: string;
    interestRate: string;
    tenure: number;
    status: string;
    npaBucket: string;
    collateralReleaseStatus: string;
    funded: boolean;
  }[];
  terms: {
    id: string;
    collateralClass: string;
    maxLtvPct: string;
    maxTenureMonths: number;
    maxRateSpreadPct: string;
    memberExposureCap: string;
    maxValuationAgeDays: number;
  }[];
  pendingTerms: {
    id: string;
    collateralClass: string;
    maxLtvPct: string;
    maxTenureMonths: number;
    maxRateSpreadPct: string;
    memberExposureCap: string;
    maxValuationAgeDays: number;
    evidenceHash: string;
  }[];
  activePolicyVersionId: string | null;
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
  checkerUsers: { id: string; username: string }[];
  approvedMembers: { id: string; customerId: string; memberNumber: string; name: string }[];
  unencumberedFds: { id: string; accountNumber: string; customerId: string; memberNumber: string; amount: string; maturityDate: string }[];
  collateralCustody: CollateralCustodyRecord[];
  pendingLifecycleApprovals: {
    id: string;
    entityType: string;
    entityId: string;
    requestedById: string;
    reviewNote: string;
    createdAt: string;
  }[];
};

type LendingDecisionKind = 'sanctionLoan' | 'fundLoanApproval' | 'fundLoanLedger' | 'settleLoan';

export default function CustomerLendingClient({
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
  data: LendingData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [collateralFilter, setCollateralFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'portfolio' | 'pipeline' | 'custody' | 'terms' | 'policy'>('portfolio');
  const [quoteDrawerOpen, setQuoteDrawerOpen] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [selectedClass, setSelectedClass] = useState<'FD_LIEN' | 'GOLD' | 'PROPERTY'>('FD_LIEN');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quoteOutput, setQuoteOutput] = useState<Record<string, unknown> | null>(null);

  const [decisionKind, setDecisionKind] = useState<LendingDecisionKind>('sanctionLoan');
  const [sLoanCode, setSLoanCode] = useState('');
  const [sCustomerId, setSCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [sCollateralId, setSCollateralId] = useState(data.unencumberedFds[0]?.id ?? '');
  const [sPrincipal, setSPrincipal] = useState('');
  const [sTenure, setSTenure] = useState('');
  const [sRate, setSRate] = useState('');
  const [sStartDate, setSStartDate] = useState(businessDate);
  const [sTermsId, setSTermsId] = useState(data.terms[0]?.id ?? '');
  const [dLoanId, setDLoanId] = useState(data.loans[0]?.loanId ?? '');
  const [dSettlementLineId, setDSettlementLineId] = useState(
    data.bankLines.find((l) => l.direction === 'DEBIT')?.id ?? '',
  );
  const [dSourceRef, setDSourceRef] = useState('');
  const [dReleasedById, setDReleasedById] = useState(data.checkerUsers[0]?.id ?? '');

  const numbers = new Intl.NumberFormat(language);

  const memberFds = useMemo(
    () => data.unencumberedFds.filter((fd) => !selectedCustomerId || fd.customerId === selectedCustomerId),
    [data.unencumberedFds, selectedCustomerId],
  );

  const filteredLoans = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.loans.filter((l) => {
      if (collateralFilter !== 'all' && l.collateralClass !== collateralFilter) return false;
      if (!q) return true;
      return (
        l.loanCode.toLowerCase().includes(q) ||
        l.memberNumber.toLowerCase().includes(q) ||
        l.memberName.toLowerCase().includes(q)
      );
    });
  }, [data.loans, collateralFilter, query]);

  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const debitBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'DEBIT'),
    [data.bankLines],
  );

  async function postLending(payload: Record<string, unknown>, onQuote = false) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_LENDING_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      if (onQuote) {
        setQuoteOutput((json?.data as Record<string, unknown>) ?? null);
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

  function handleQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const collateralId = String(fd.get('collateralId') ?? '').trim();
    void postLending(
      {
        command: 'quoteLoan',
        customerId: String(fd.get('customerId') ?? ''),
        collateralClass: String(fd.get('collateralClass') ?? 'FD_LIEN'),
        ...(collateralId ? { collateralId } : {}),
        requestedPrincipal: String(fd.get('requestedPrincipal') ?? '').trim(),
        tenureMonths: Number(fd.get('tenureMonths') ?? 6),
        annualRatePct: Number(fd.get('annualRatePct') ?? 12),
      },
      true,
    );
  }

  const [historyLoanId, setHistoryLoanId] = useState(data.loans[0]?.loanId ?? '');
  const [scheduleHistory, setScheduleHistory] = useState<{
    id: string;
    version: number;
    shiftDays: number;
    reason: string;
    businessDate: string;
    outstandingPrincipal: string;
  }[]>([]);
  const activeLoans = useMemo(
    () => data.loans.filter((l) => l.status === 'active' || l.status === 'overdue'),
    [data.loans],
  );
  const pendingReschedules = useMemo(
    () =>
      data.pendingLifecycleApprovals
        .filter((a) => a.entityType === 'nidhi_loan_reschedule')
        .flatMap((a) => {
          try {
            const note = JSON.parse(a.reviewNote) as {
              loanId: string;
              firstDueDate: string;
              shiftDays: number;
              reason: string;
              intentHash: string;
            };
            return [{ approvalId: a.id, ...note }];
          } catch {
            return [];
          }
        }),
    [data.pendingLifecycleApprovals],
  );

  async function loadScheduleHistory(loanId: string) {
    if (!loanId) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(`${NIDHI_CUSTOMER_LENDING_API_PATH}?scheduleHistoryLoanId=${encodeURIComponent(loanId)}`);
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setNotice({ error: true, message: body?.error ?? copy.readError });
        return;
      }
      setScheduleHistory(Array.isArray(body?.data) ? body.data : []);
    } finally {
      setBusy(false);
    }
  }

  const pendingLoans = data.loans.filter((l) => l.status === 'sanctioned' && !l.funded);
  const metrics: MetricItem[] = [
    { id: 'total-loans', label: copy.securedLoansWorkbench, value: numbers.format(data.summary.totalLoans), icon: 'account_balance_wallet' },
    { id: 'pending-funding', label: copy.customerPendingFunding, value: numbers.format(data.summary.pendingFunding), icon: 'hourglass_top' },
    { id: 'active-loans', label: copy.customerActiveLoans, value: numbers.format(data.summary.activeLoans), icon: 'trending_up' },
    { id: 'approved-terms', label: copy.lendingTermsTitle, value: numbers.format(data.summary.approvedTerms), icon: 'verified_user' },
  ];

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.securedLoansWorkbench}
        subtitle={copy.customerLoanQuoteNote}
        actions={reviewerRole ? (
          <button type="button" className="btn btn-primary" disabled={!ready} onClick={() => setQuoteDrawerOpen(true)}>
            {copy.customerLoanQuoteTitle}
          </button>
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <MetricStrip items={metrics} ariaLabel={copy.securedLoansWorkbench} />

      <SectionTabs
        ariaLabel={copy.securedLoansWorkbench}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'portfolio', label: copy.customerActiveLoans, count: data.loans.length, icon: 'account_balance_wallet' },
          { id: 'pipeline', label: copy.customerSanctionLoanTitle, count: pendingLoans.length, icon: 'hourglass_top' },
          { id: 'custody', label: copy.collateralCustodyTab, count: data.collateralCustody.length, icon: 'inventory_2' },
          { id: 'terms', label: copy.lendingTermsTitle, count: data.terms.length, icon: 'verified_user' },
          { id: 'policy', label: copy.customerPolicyDecisionSection, icon: 'policy' },
        ]}
      />

      <Drawer
        open={quoteDrawerOpen}
        onClose={() => setQuoteDrawerOpen(false)}
        title={copy.customerLoanQuoteTitle}
        subtitle={copy.customerLoanQuoteNote}
        wide
        closeLabel={copy.uiClose}
      >
        <section className="card workspace-panel" aria-labelledby="customer-loan-quote-title">
          <div className="card-header">
            <h2 id="customer-loan-quote-title">{copy.customerLoanQuoteTitle}</h2>
          </div>
          <p className="workspace-muted">{copy.customerLoanQuoteNote}</p>
          {reviewerRole ? (
            data.approvedMembers.length === 0 ? (
              <p className="workspace-muted">{copy.noMembers}</p>
            ) : (
              <form className="workspace-form-grid" onSubmit={handleQuote}>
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
                  <span>{copy.collateralClass}</span>
                  <select
                    name="collateralClass"
                    className="form-control"
                    value={selectedClass}
                    onChange={(e) => setSelectedClass(e.target.value as 'FD_LIEN' | 'GOLD' | 'PROPERTY')}
                  >
                    <option value="FD_LIEN">FD_LIEN</option>
                    <option value="GOLD">GOLD</option>
                    <option value="PROPERTY">PROPERTY</option>
                  </select>
                </label>
                {selectedClass === 'FD_LIEN' ? (
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.securedFdOptional}</span>
                    <select name="collateralId" className="form-control" defaultValue="">
                      <option value="">-</option>
                      {memberFds.map((fd) => (
                        <option key={fd.id} value={fd.id}>
                          {fd.accountNumber} &middot; {fd.amount} ({fd.maturityDate})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.packetBarcodeLabel}</span>
                    <select name="collateralId" className="form-control" defaultValue="">
                      <option value="">-</option>
                      {data.collateralCustody
                        .filter((c) => c.collateralClass === selectedClass && c.customerId === selectedCustomerId && c.status !== 'RELEASED' && c.status !== 'DISPOSED')
                        .map((c) => (
                          <option key={c.collateralRecordId} value={c.collateralRecordId}>
                            {c.barcode} &middot; {c.marketValue} (Max {c.maxLoanable})
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label className="workspace-field">
                  <span>{copy.requestedPrincipal}</span>
                  <input name="requestedPrincipal" className="form-control" defaultValue="25000.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.tenureMonths}</span>
                  <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={6} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.annualRatePct}</span>
                  <input name="annualRatePct" type="number" min={0} max={50} step="0.01" className="form-control" defaultValue={12} required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.quoteLoanBtn}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}

          {quoteOutput && (
            <div className="workspace-subtable">
              <dl className="workspace-kv-list">
                <div><dt>{copy.memberNumber}</dt><dd>{String(quoteOutput.memberNumber ?? '-')}</dd></div>
                <div><dt>{copy.quoteMaxEligible}</dt><dd>{String(quoteOutput.maxEligibleAmount ?? '-')}</dd></div>
                <div><dt>{copy.quoteLtvPct}</dt><dd>{String(quoteOutput.ltvPct ?? '-')}%</dd></div>
                <div><dt>{copy.quoteMaxAllowedRate}</dt><dd>{String(quoteOutput.maxAllowedRatePct ?? '-')}%</dd></div>
                <div><dt>{copy.quoteTotalPayable}</dt><dd>{String(quoteOutput.totalPayable ?? '-')}</dd></div>
                <div><dt>{copy.approvalHash}</dt><dd><code>{String(quoteOutput.quoteHash ?? '-').slice(0, 16)}...</code></dd></div>
              </dl>
              {Array.isArray(quoteOutput.schedule) && quoteOutput.schedule.length > 0 && (
                <div className="table-container workspace-subtable">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>{copy.opsValueDate}</th>
                        <th>{copy.quoteOpeningPrincipal}</th>
                        <th>{copy.quotePrincipalDue}</th>
                        <th>{copy.quoteInterestDue}</th>
                        <th>{copy.quoteTotalDue}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(quoteOutput.schedule as Array<{
                        instalmentNo: number;
                        dueDate: string;
                        openingPrincipal: string;
                        principalComponent: string;
                        interestComponent: string;
                        totalDue: string;
                      }>).map((row) => (
                        <tr key={row.instalmentNo}>
                          <td>{row.instalmentNo}</td>
                          <td>{row.dueDate}</td>
                          <td>{row.openingPrincipal}</td>
                          <td>{row.principalComponent}</td>
                          <td>{row.interestComponent}</td>
                          <td>{row.totalDue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </Drawer>

        {activeTab === 'policy' && reviewerRole === 'maker' && (
          <section className="card workspace-panel" aria-labelledby="customer-lending-policy-decision-title">
            <div className="card-header">
              <h2 id="customer-lending-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
            </div>
            <div className="workspace-form-grid">
              <label className="workspace-field workspace-field--full">
                <span>{copy.customerCommandLabel}</span>
                <select
                  name="lendingDecisionKind"
                  className="form-control"
                  value={decisionKind}
                  onChange={(e) => setDecisionKind(e.target.value as LendingDecisionKind)}
                >
                  <option value="sanctionLoan">sanctionLoan</option>
                  <option value="fundLoanApproval">fundLoanApproval</option>
                  <option value="fundLoanLedger">fundLoanLedger</option>
                  <option value="settleLoan">settleLoan</option>
                </select>
              </label>
              {decisionKind === 'sanctionLoan' ? (
                <>
                  <label className="workspace-field">
                    <span>{copy.loanCode}</span>
                    <input name="sLoanCode" className="form-control" value={sLoanCode} onChange={(e) => setSLoanCode(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.members}</span>
                    <select name="sCustomerId" className="form-control" value={sCustomerId} onChange={(e) => setSCustomerId(e.target.value)}>
                      {data.approvedMembers.map((m) => (
                        <option key={m.id} value={m.customerId}>{m.memberNumber} &middot; {m.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.securedFdOptional}</span>
                    <select name="sCollateralId" className="form-control" value={sCollateralId} onChange={(e) => setSCollateralId(e.target.value)}>
                      <option value="">{copy.customerNone}</option>
                      {data.unencumberedFds.map((fd) => (
                        <option key={fd.id} value={fd.id}>{fd.accountNumber} ({fd.amount})</option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.lendingTermsTitle}</span>
                    <select name="sTermsId" className="form-control" value={sTermsId} onChange={(e) => setSTermsId(e.target.value)}>
                      {data.terms.map((t) => (
                        <option key={t.id} value={t.id}>{t.collateralClass} ({t.maxLtvPct}%)</option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.requestedPrincipal}</span>
                    <input name="sPrincipal" className="form-control" value={sPrincipal} onChange={(e) => setSPrincipal(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.tenureMonths}</span>
                    <input name="sTenure" type="number" className="form-control" value={sTenure} onChange={(e) => setSTenure(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.annualRatePct}</span>
                    <input name="sRate" type="number" step="0.01" className="form-control" value={sRate} onChange={(e) => setSRate(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsValueDate}</span>
                    <input name="sStartDate" type="date" className="form-control" value={sStartDate} onChange={(e) => setSStartDate(e.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <label className="workspace-field">
                    <span>{copy.loanCode}</span>
                    <select name="dLoanId" className="form-control" value={dLoanId} onChange={(e) => setDLoanId(e.target.value)}>
                      <option value="">{copy.customerNone}</option>
                      {data.loans.map((l) => (
                        <option key={l.id} value={l.loanId}>{l.loanCode} ({l.status})</option>
                      ))}
                    </select>
                  </label>
                  {decisionKind === 'fundLoanApproval' && (
                    <label className="workspace-field">
                      <span>{copy.settlementLineId}</span>
                      <select name="dSettlementLineId" className="form-control" value={dSettlementLineId} onChange={(e) => setDSettlementLineId(e.target.value)}>
                        <option value="">{copy.customerNone}</option>
                        {debitBankLines.map((l) => (
                          <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {decisionKind === 'fundLoanLedger' && (
                    <label className="workspace-field">
                      <span>{copy.opsRequestRef}</span>
                      <input name="dSourceRef" className="form-control" value={dSourceRef} onChange={(e) => setDSourceRef(e.target.value)} />
                    </label>
                  )}
                  {decisionKind === 'settleLoan' && (
                    <label className="workspace-field">
                      <span>{copy.customerCheckerUserLabel}</span>
                      <select name="dReleasedById" className="form-control" value={dReleasedById} onChange={(e) => setDReleasedById(e.target.value)}>
                        <option value="">{copy.customerNone}</option>
                        {data.checkerUsers.map((u) => (
                          <option key={u.id} value={u.id}>{u.username}</option>
                        ))}
                      </select>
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
                rules={
                  decisionKind === 'sanctionLoan'
                    ? ['N01', 'N02', 'N03', 'N08', 'N09', 'N10']
                    : decisionKind === 'settleLoan'
                      ? ['N09', 'N13']
                      : ['N01', 'N02', 'N03', 'N08', 'N09', 'N10', 'N13']
                }
                existingObligationRequired={decisionKind === 'settleLoan'}
                buildTarget={() => {
                  if (decisionKind === 'sanctionLoan') {
                    if (!sCustomerId || !sCollateralId || !sTermsId || !data.activePolicyVersionId) return null;
                    return {
                      loanCode: sLoanCode.trim(),
                      customerId: sCustomerId,
                      collateralClass: 'FD_LIEN',
                      collateralId: sCollateralId,
                      requestedPrincipal: sPrincipal.trim(),
                      tenureMonths: Number(sTenure),
                      annualRatePct: Number(sRate),
                      startDate: sStartDate,
                      lendingTermsId: sTermsId,
                      policyVersionId: data.activePolicyVersionId,
                    };
                  }
                  if (!dLoanId) return null;
                  if (decisionKind === 'fundLoanApproval') {
                    return dSettlementLineId
                      ? { loanId: dLoanId, settlementLineId: dSettlementLineId, businessDate }
                      : null;
                  }
                  if (decisionKind === 'fundLoanLedger') {
                    return { loanId: dLoanId, sourceRef: dSourceRef.trim(), sequence: 1, businessDate };
                  }
                  return dReleasedById ? { loanId: dLoanId, releasedById: dReleasedById } : null;
                }}
                onRecorded={() => router.refresh()}
              />
            </div>
          </section>
        )}
        {activeTab === 'pipeline' && reviewerRole !== 'maker' && (
          <section className="card workspace-panel" aria-labelledby="customer-sanction-loan-title">
            <div className="card-header">
              <h2 id="customer-sanction-loan-title">{copy.customerSanctionLoanTitle}</h2>
            </div>
            {reviewerRole === 'checker' && data.activePolicyVersionId && data.terms.length > 0 ? (
              <form
                className="workspace-form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  void postLending({
                    command: 'sanctionLoan',
                    loanCode: String(fd.get('loanCode') ?? '').trim(),
                    customerId: String(fd.get('customerId') ?? ''),
                    collateralClass: 'FD_LIEN',
                    collateralId: String(fd.get('collateralId') ?? ''),
                    requestedPrincipal: String(fd.get('requestedPrincipal') ?? '').trim(),
                    tenureMonths: Number(fd.get('tenureMonths') ?? 6),
                    annualRatePct: Number(fd.get('annualRatePct') ?? 12),
                    startDate: String(fd.get('startDate') ?? businessDate),
                    lendingTermsId: String(fd.get('lendingTermsId') ?? ''),
                    policyVersionId: data.activePolicyVersionId,
                    decisionId: String(fd.get('decisionId') ?? ''),
                  });
                }}
              >
                <label className="workspace-field">
                  <span>{copy.loanCode}</span>
                  <input name="loanCode" className="form-control" defaultValue="ln-nidhi-01" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.members}</span>
                  <select name="customerId" className="form-control" required defaultValue={data.approvedMembers[0]?.customerId ?? ''}>
                    {data.approvedMembers.map((m) => (
                      <option key={m.id} value={m.customerId}>{m.memberNumber} &middot; {m.name}</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.securedFdOptional}</span>
                  <select name="collateralId" className="form-control" required defaultValue={data.unencumberedFds[0]?.id ?? ''}>
                    {data.unencumberedFds.map((fd) => (
                      <option key={fd.id} value={fd.id}>{fd.accountNumber} ({fd.amount})</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.lendingTermsTitle}</span>
                  <select name="lendingTermsId" className="form-control" required defaultValue={data.terms[0]?.id ?? ''}>
                    {data.terms.map((t) => (
                      <option key={t.id} value={t.id}>{t.collateralClass} ({t.maxLtvPct}%)</option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.requestedPrincipal}</span>
                  <input name="requestedPrincipal" className="form-control" defaultValue="25000.00" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.tenureMonths}</span>
                  <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={6} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.annualRatePct}</span>
                  <input name="annualRatePct" type="number" min={0} max={50} step="0.01" className="form-control" defaultValue={12} required />
                </label>
                <label className="workspace-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="startDate" type="date" className="form-control" defaultValue={businessDate} required />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.customerDecisionIdLabel}</span>
                  <select name="decisionId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                    {activeDecisions.filter((d) => d.command === 'sanctionSecuredLoan').map((d) => (
                      <option key={d.id} value={d.id}>{d.id} ({d.subjectRef})</option>
                    ))}
                  </select>
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerSanctionLoanBtn}
                  </button>
                </div>
              </form>
            ) : (
              <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
            )}
          </section>
        )}

      {activeTab === 'pipeline' && (
      <section className="card workspace-panel" aria-labelledby="customer-checker-loans-title">
        <div className="card-header">
          <h2 id="customer-checker-loans-title">{copy.customerCheckerActionsTitle}</h2>
        </div>
        {reviewerRole === 'checker' ? (
          pendingLoans.length === 0 ? (
            <p className="workspace-muted">{copy.customerNoLoans}</p>
          ) : (
            <form
              className="workspace-form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                const fd = new FormData(e.currentTarget);
                void postLending({
                  command: 'fundLoan',
                  loanId: String(fd.get('loanId') ?? ''),
                  sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                  sequence: Number(fd.get('sequence') ?? 1),
                  businessDate: String(fd.get('businessDate') ?? businessDate),
                  fundingDecisionId: String(fd.get('fundingDecisionId') ?? '').trim(),
                  ledgerDecisionId: String(fd.get('ledgerDecisionId') ?? '').trim(),
                  settlementLineId: String(fd.get('settlementLineId') ?? '').trim(),
                });
              }}
            >
              <label className="workspace-field workspace-field--full">
                <span>{copy.loanCode}</span>
                <select name="loanId" className="form-control" required defaultValue={pendingLoans[0]?.loanId}>
                  {pendingLoans.map((l) => (
                    <option key={l.id} value={l.loanId}>{l.loanCode} &middot; {l.memberName} &middot; {l.principal}</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="sourceRef" className="form-control" defaultValue="loan-fund-01" required minLength={4} />
              </label>
              <label className="workspace-field">
                <span>{copy.sequenceLabel}</span>
                <input name="sequence" type="number" min={1} defaultValue={1} className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" defaultValue={businessDate} className="form-control" required />
              </label>
              <label className="workspace-field">
                <span>{copy.fundingDecisionId}</span>
                <select name="fundingDecisionId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                  {activeDecisions.filter((d) => d.command === 'fundSecuredLoan').map((d) => (
                    <option key={d.id} value={d.id}>{d.id} ({d.subjectRef.slice(0, 12)})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.ledgerDecisionId}</span>
                <select name="ledgerDecisionId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                  {activeDecisions.filter((d) => d.command === 'fundSecuredLoan').map((d) => (
                    <option key={d.id} value={d.id}>{d.id} ({d.subjectRef.slice(0, 12)})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.settlementLineId}</span>
                <select name="settlementLineId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerBankLineLabel}</option>
                  {debitBankLines.map((l) => (
                    <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>
                  ))}
                </select>
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.fundLoanBtn}
                </button>
              </div>
            </form>
          )
        ) : (
          <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
        )}
      </section>
      )}

      {activeTab === 'pipeline' && pendingReschedules.length > 0 && (
      <section className="card workspace-panel" aria-labelledby="customer-pending-reschedules-title">
        <div className="card-header">
          <h2 id="customer-pending-reschedules-title">{copy.nidhiReschedulePendingTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.loanCode}</th>
                <th>{copy.nidhiFirstDueDateLabel}</th>
                <th>{copy.nidhiShiftDaysLabel}</th>
                <th>{copy.notesLabel}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {pendingReschedules.map((item) => (
                <tr key={item.approvalId}>
                  <td>{item.loanId}</td>
                  <td>{item.firstDueDate}</td>
                  <td>{item.shiftDays}</td>
                  <td>{item.reason}</td>
                  <td>
                    {reviewerRole === 'checker' ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy || !ready}
                        onClick={() =>
                          void postLending({
                            command: 'approveLoanReschedule',
                            approvalId: item.approvalId,
                            expectedHash: item.intentHash,
                          })
                        }
                      >
                        {copy.nidhiApproveRescheduleBtn}
                      </button>
                    ) : (
                      <span className="workspace-muted">{copy.customerCheckerRequiredNote}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === 'portfolio' && (
      <section className="card workspace-panel" aria-labelledby="customer-loan-portfolio-title">
        <div className="card-header">
          <h2 id="customer-loan-portfolio-title">{copy.customerLoanPortfolioTitle}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input id="lending-search" name="query" type="search" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={copy.search} />
            </label>
            <label className="workspace-filter">
              <span>{copy.collateralClass}</span>
              <select id="lending-collateral-filter" name="collateralFilter" className="form-control" value={collateralFilter} onChange={(e) => setCollateralFilter(e.target.value)}>
                <option value="all">{copy.customerAllCollaterals}</option>
                <option value="FD_LIEN">FD_LIEN</option>
                <option value="GOLD">GOLD</option>
                <option value="PROPERTY">PROPERTY</option>
              </select>
            </label>
          </div>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.loanCode}</th>
                <th>{copy.members}</th>
                <th>{copy.collateralClass}</th>
                <th>{copy.outstandingPrincipal}</th>
                <th>{copy.annualRatePct}</th>
                <th>{copy.npaBucket}</th>
                <th>{copy.statusLabel}</th>
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {filteredLoans.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 8 : 7}>{copy.customerNoLoans}</td></tr>
              ) : filteredLoans.map((l) => {
                const closeDecisions = activeDecisions.filter((d) => d.command === 'recoverLoan' && d.subjectRef === l.loanId);
                return (
                  <tr key={l.id}>
                    <td>{l.loanCode}</td>
                    <td>{l.memberNumber} &middot; {l.memberName}</td>
                    <td>{l.collateralClass} ({l.collateralReleaseStatus})</td>
                    <td>{l.outstandingPrincipal}</td>
                    <td>{l.interestRate}% ({l.tenure}m)</td>
                    <td>{l.npaBucket}</td>
                    <td><span className={`badge ${l.status === 'active' ? 'badge-approved' : 'badge-pending'}`}>{l.status}</span></td>
                    {reviewerRole === 'checker' && (
                      <td>
                        {(l.status === 'active' || l.status === 'overdue') ? (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const closureDecisionId = String(new FormData(e.currentTarget).get('closureDecisionId') ?? '');
                              void postLending({ command: 'settleLoan', loanId: l.loanId, closureDecisionId });
                            }}
                          >
                            <select name="closureDecisionId" className="form-control" required defaultValue={closeDecisions[0]?.id ?? ''}>
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {closeDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                              {copy.customerSettleLoanBtn}
                            </button>
                          </form>
                        ) : (
                          copy.customerNone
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
      )}

      {activeTab === 'portfolio' && (
      <section className="card workspace-panel" aria-labelledby="customer-loan-reschedule-title">
        <div className="card-header">
          <h2 id="customer-loan-reschedule-title">{copy.nidhiRescheduleSectionTitle}</h2>
        </div>
        {reviewerRole === 'maker' && activeLoans.length > 0 && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void postLending({
                command: 'proposeLoanReschedule',
                loanId: String(fd.get('loanId') ?? ''),
                firstDueDate: String(fd.get('firstDueDate') ?? ''),
                shiftDays: Number(fd.get('shiftDays') ?? 1),
                reason: String(fd.get('reason') ?? '').trim(),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.loanCode}</span>
              <select name="loanId" className="form-control" required defaultValue={activeLoans[0]?.loanId}>
                {activeLoans.map((l) => (
                  <option key={l.id} value={l.loanId}>{l.loanCode} &middot; {l.memberName}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiFirstDueDateLabel}</span>
              <input name="firstDueDate" type="date" defaultValue={businessDate} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.nidhiShiftDaysLabel}</span>
              <input name="shiftDays" type="number" min={1} max={365} defaultValue={7} className="form-control" required />
            </label>
            <label className="workspace-field">
              <span>{copy.notesLabel}</span>
              <input name="reason" className="form-control" minLength={5} required />
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.customerEvidenceRefLabel}</span>
              <input name="evidenceHash" className="form-control" pattern="[a-fA-F0-9]{64}" required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {copy.nidhiProposeRescheduleBtn}
              </button>
            </div>
          </form>
        )}
        <div className="workspace-form-grid" style={{ marginTop: 12 }}>
          <label className="workspace-field">
            <span>{copy.nidhiScheduleHistoryTitle}</span>
            <select
              className="form-control"
              value={historyLoanId}
              onChange={(e) => setHistoryLoanId(e.target.value)}
            >
              {data.loans.map((l) => (
                <option key={l.id} value={l.loanId}>{l.loanCode} &middot; {l.memberName}</option>
              ))}
            </select>
          </label>
          <div className="workspace-form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={busy || !ready || !historyLoanId}
              onClick={() => void loadScheduleHistory(historyLoanId)}
            >
              {copy.nidhiLoadScheduleHistoryBtn}
            </button>
          </div>
        </div>
        {scheduleHistory.length > 0 && (
          <div className="table-container" style={{ marginTop: 12 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.versionLabel}</th>
                  <th>{copy.nidhiShiftDaysLabel}</th>
                  <th>{copy.outstandingPrincipal}</th>
                  <th>{copy.notesLabel}</th>
                </tr>
              </thead>
              <tbody>
                {scheduleHistory.map((rev) => (
                  <tr key={rev.id}>
                    <td>v{rev.version}</td>
                    <td>{rev.shiftDays}</td>
                    <td>{rev.outstandingPrincipal}</td>
                    <td>{rev.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {activeTab === 'terms' && (
      <section className="card workspace-panel" aria-labelledby="customer-lending-terms-title">
        <div className="card-header">
          <h2 id="customer-lending-terms-title">{copy.lendingTermsTitle}</h2>
        </div>
        {reviewerRole === 'maker' && data.activePolicyVersionId && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const fd = new FormData(e.currentTarget);
              void postLending({
                command: 'proposeTerms',
                policyVersionId: data.activePolicyVersionId,
                collateralClass: String(fd.get('collateralClass') ?? 'FD_LIEN'),
                maxLtvPct: String(fd.get('maxLtvPct') ?? '75.00').trim(),
                maxTenureMonths: Number(fd.get('maxTenureMonths') ?? 36),
                maxRateSpreadPct: String(fd.get('maxRateSpreadPct') ?? '5.00').trim(),
                memberExposureCap: String(fd.get('memberExposureCap') ?? '500000.00').trim(),
                maxValuationAgeDays: Number(fd.get('maxValuationAgeDays') ?? 30),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              });
            }}
          >
            <label className="workspace-field">
              <span>{copy.collateralClass}</span>
              <select name="collateralClass" className="form-control" defaultValue="FD_LIEN">
                <option value="FD_LIEN">FD_LIEN</option>
                <option value="GOLD">GOLD</option>
                <option value="PROPERTY">PROPERTY</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.maxLtvPct}</span>
              <input name="maxLtvPct" className="form-control" defaultValue="75.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.maxTenureMonths}</span>
              <input name="maxTenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={36} required />
            </label>
            <label className="workspace-field">
              <span>{copy.maxRateSpreadPct}</span>
              <input name="maxRateSpreadPct" className="form-control" defaultValue="5.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.memberExposureCap}</span>
              <input name="memberExposureCap" className="form-control" defaultValue="500000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" defaultValue={'a'.repeat(64)} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                {copy.customerProposeTermsBtn}
              </button>
            </div>
          </form>
        )}
        {reviewerRole === 'checker' && data.pendingTerms.length > 0 && (
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.collateralClass}</th>
                  <th>{copy.maxLtvPct}</th>
                  <th>{copy.maxTenureMonths}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.pendingTerms.map((pt) => (
                  <tr key={pt.id}>
                    <td>{pt.collateralClass}</td>
                    <td>{pt.maxLtvPct}%</td>
                    <td>{pt.maxTenureMonths}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={busy || !ready}
                        onClick={() => void postLending({ command: 'approveTerms', termsId: pt.id, evidenceHash: pt.evidenceHash })}
                      >
                        {copy.approveButton}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.collateralClass}</th>
                <th>{copy.maxLtvPct}</th>
                <th>{copy.maxTenureMonths}</th>
                <th>{copy.maxRateSpreadPct}</th>
                <th>{copy.memberExposureCap}</th>
              </tr>
            </thead>
            <tbody>
              {data.terms.length === 0 ? (
                <tr><td colSpan={5}>{copy.securedApprovalRequired}</td></tr>
              ) : data.terms.map((t) => (
                <tr key={t.id}>
                  <td>{t.collateralClass}</td>
                  <td>{t.maxLtvPct}%</td>
                  <td>{t.maxTenureMonths}</td>
                  <td>{t.maxRateSpreadPct}%</td>
                  <td>{t.memberExposureCap}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === 'custody' && (
        <CustomerCollateralCustodyPanel
          copy={copy}
          reviewerRole={reviewerRole}
          ready={ready}
          businessDate={businessDate}
          approvedMembers={data.approvedMembers}
          loans={data.loans}
          custodyRecords={data.collateralCustody}
          pendingApprovals={data.pendingLifecycleApprovals}
          runCommand={async (payload, successMsg) => {
            setBusy(true);
            setNotice(undefined);
            try {
              const res = await fetch(NIDHI_CUSTOMER_LENDING_API_PATH, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-branch-id': activeBranchId,
                },
                body: JSON.stringify(payload),
              });
              const json = await res.json().catch(() => null);
              if (!res.ok) throw new Error(json?.error || copy.readError);
              if (successMsg) {
                setNotice({ error: false, message: successMsg });
                router.refresh();
              }
              return (json?.data as Record<string, unknown>) ?? null;
            } catch (err) {
              setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
              return null;
            } finally {
              setBusy(false);
            }
          }}
        />
      )}
    </div>
  );
}
