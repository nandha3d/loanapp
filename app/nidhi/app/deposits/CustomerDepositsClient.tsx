'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_DEPOSITS_API_PATH } from '@/lib/nidhi/edition';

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
    accountNumber: string;
    settlementType: string;
    status: string;
    businessDate: string;
    fundedPrincipal: string;
    grossEarnedInterest: string;
    netPayable: string;
    reviewReason: string | null;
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
  const [kindFilter, setKindFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quote, setQuote] = useState<QuoteResult>();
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

  async function runQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_DEPOSITS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'quoteDeposit',
          productCode: String(fd.get('productCode') ?? ''),
          openedOn: String(fd.get('openedOn') ?? businessDate),
          tenureMonths: Number(fd.get('tenureMonths') ?? 12),
          amount: String(fd.get('amount') ?? '').trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setQuote(json.data as QuoteResult);
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function submitApplication(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!quote) return;
    const form = event.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_DEPOSITS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'applyDeposit',
          requestKey: String(fd.get('requestKey') ?? '').trim(),
          memberId: String(fd.get('memberId') ?? ''),
          productCode: quote.productCode,
          openedOn: quote.quote.openedOn,
          tenureMonths: quote.quote.tenureMonths,
          amount: String(fd.get('amount') ?? ''),
          quoteHash: quote.quoteHash,
          evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      form.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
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
            <p className="workspace-muted">{copy.noDeposits}</p>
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
                <button type="submit" className="btn btn-primary" disabled={busy}>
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
                  <button type="submit" className="btn btn-primary" disabled={busy}>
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

      <section className="card workspace-panel" aria-labelledby="customer-deposit-accounts-title">
        <div className="card-header">
          <h2 id="customer-deposit-accounts-title">{copy.customerDepositAccountsTitle}</h2>
          <div className="workspace-filters">
            <label className="workspace-filter">
              <span>{copy.search}</span>
              <input type="search" className="form-control" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={copy.search} />
            </label>
            <label className="workspace-filter">
              <span>{copy.depositType}</span>
              <select className="form-control" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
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
              </tr>
            </thead>
            <tbody>
              {filteredAccounts.length === 0 ? (
                <tr><td colSpan={8}>{copy.noDeposits}</td></tr>
              ) : filteredAccounts.map((a) => (
                <tr key={a.id}>
                  <td>{a.accountNumber}</td>
                  <td>{a.kind === 'FD' ? copy.fixedDeposit : copy.recurringDeposit}</td>
                  <td>{a.memberNumber} &middot; {a.memberName}</td>
                  <td>{a.contractedAmount}</td>
                  <td>{a.annualRate}%</td>
                  <td>{a.maturityDate}</td>
                  <td>{a.encumbered ? copy.customerLienLabel : copy.customerNoLienLabel}</td>
                  <td><span className={`badge ${a.status === 'active' ? 'badge-approved' : 'badge-pending'}`}>{a.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="workspace-grid-2">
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
                </tr>
              </thead>
              <tbody>
                {data.settlements.length === 0 ? (
                  <tr><td colSpan={4}>{copy.noSettlements}</td></tr>
                ) : data.settlements.map((s) => (
                  <tr key={s.id}>
                    <td>{s.accountNumber}</td>
                    <td>{s.settlementType}</td>
                    <td>{s.netPayable}</td>
                    <td>{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
