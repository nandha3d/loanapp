'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_LENDING_API_PATH } from '@/lib/nidhi/edition';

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
  approvedMembers: { id: string; customerId: string; memberNumber: string; name: string }[];
  unencumberedFds: { id: string; accountNumber: string; customerId: string; memberNumber: string; amount: string; maturityDate: string }[];
};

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
  const [collateralFilter, setCollateralFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [selectedClass, setSelectedClass] = useState<'FD_LIEN' | 'GOLD' | 'PROPERTY'>('FD_LIEN');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quoteOutput, setQuoteOutput] = useState<Record<string, unknown> | null>(null);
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

  const pendingLoans = data.loans.filter((l) => l.status === 'sanctioned' && !l.funded);

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <section className="workspace-metrics" aria-label={copy.securedLoansWorkbench}>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">account_balance_wallet</span>
          <div><h2 className="stat-label">{copy.securedLoansWorkbench}</h2><p className="stat-value">{numbers.format(data.summary.totalLoans)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">hourglass_top</span>
          <div><h2 className="stat-label">{copy.customerPendingFunding}</h2><p className="stat-value">{numbers.format(data.summary.pendingFunding)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">trending_up</span>
          <div><h2 className="stat-label">{copy.customerActiveLoans}</h2><p className="stat-value">{numbers.format(data.summary.activeLoans)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">verified_user</span>
          <div><h2 className="stat-label">{copy.lendingTermsTitle}</h2><p className="stat-value">{numbers.format(data.summary.approvedTerms)}</p></div>
        </article>
      </section>

      <div className="workspace-grid-2">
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
                {selectedClass === 'FD_LIEN' && (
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
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {copy.quoteLoanBtn}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}

          {quoteOutput && (
            <dl className="workspace-kv-list workspace-subtable">
              <div><dt>{copy.statusLabel}</dt><dd>{String(quoteOutput.eligible ?? quoteOutput.status ?? '-')}</dd></div>
              <div><dt>{copy.requestedPrincipal}</dt><dd>{String(quoteOutput.requestedPrincipal ?? '-')}</dd></div>
              <div><dt>{copy.maxLtvPct}</dt><dd>{String(quoteOutput.maxLtvPct ?? '-')}%</dd></div>
              <div><dt>{copy.annualRatePct}</dt><dd>{String(quoteOutput.annualRatePct ?? '-')}%</dd></div>
            </dl>
          )}
        </section>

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
                  <input name="sourceRef" className="form-control" required minLength={4} />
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
                  <input name="fundingDecisionId" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.ledgerDecisionId}</span>
                  <input name="ledgerDecisionId" className="form-control" required />
                </label>
                <label className="workspace-field">
                  <span>{copy.settlementLineId}</span>
                  <input name="settlementLineId" className="form-control" required />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    {copy.fundLoanBtn}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerCheckerRequiredNote}</p>
          )}
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-loan-portfolio-title">
        <div className="card-header">
          <h2 id="customer-loan-portfolio-title">{copy.customerLoanPortfolioTitle}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input type="search" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={copy.search} />
            </label>
            <label className="workspace-filter">
              <span>{copy.collateralClass}</span>
              <select className="form-control" value={collateralFilter} onChange={(e) => setCollateralFilter(e.target.value)}>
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
              </tr>
            </thead>
            <tbody>
              {filteredLoans.length === 0 ? (
                <tr><td colSpan={7}>{copy.customerNoLoans}</td></tr>
              ) : filteredLoans.map((l) => (
                <tr key={l.id}>
                  <td>{l.loanCode}</td>
                  <td>{l.memberNumber} &middot; {l.memberName}</td>
                  <td>{l.collateralClass}</td>
                  <td>{l.outstandingPrincipal}</td>
                  <td>{l.interestRate}% ({l.tenure}m)</td>
                  <td>{l.npaBucket}</td>
                  <td><span className={`badge ${l.status === 'active' ? 'badge-approved' : 'badge-pending'}`}>{l.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-lending-terms-title">
        <div className="card-header">
          <h2 id="customer-lending-terms-title">{copy.lendingTermsTitle}</h2>
        </div>
        <div className="table-container">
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
    </div>
  );
}
