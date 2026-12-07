'use client';

import { useMemo, useState, type FormEvent } from 'react';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_COLLECTIONS_API_PATH } from '@/lib/nidhi/edition';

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
  const [selectedCustomerId, setSelectedCustomerId] = useState(data.approvedMembers[0]?.customerId ?? '');
  const [targetType, setTargetType] = useState<'loan' | 'rd_installment'>('loan');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quote, setQuote] = useState<QuoteSummary | null>(null);
  const [receiptDetail, setReceiptDetail] = useState<ReceiptDetail | null>(null);
  const numbers = new Intl.NumberFormat(language);

  const targets = useMemo(() => {
    const list = targetType === 'loan' ? data.loanTargets : data.rdTargets;
    return list.filter((t) => !selectedCustomerId || t.customerId === selectedCustomerId);
  }, [targetType, data.loanTargets, data.rdTargets, selectedCustomerId]);

  async function runQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const targetId = String(fd.get('targetId') ?? '');
    if (!targetId) return;
    setBusy(true);
    setNotice(undefined);
    try {
      const upiReference = String(fd.get('upiReference') ?? '').trim();
      const res = await fetch(NIDHI_CUSTOMER_COLLECTIONS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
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
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setQuote(json.data as QuoteSummary);
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function openReceipt(receiptId: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_COLLECTIONS_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({ command: 'getReceipt', receiptId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setReceiptDetail(json.data as ReceiptDetail);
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
          <div><h2 className="stat-label">{copy.reverseCollectionBtn}</h2><p className="stat-value">{numbers.format(data.summary.reversedReceipts)}</p></div>
        </article>
        <article className="card workspace-metric">
          <span className="material-icons-outlined" aria-hidden="true">assignment</span>
          <div><h2 className="stat-label">{copy.collectionTargetTypeLabel}</h2><p className="stat-value">{numbers.format(data.summary.activeTargets)}</p></div>
        </article>
      </section>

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
                  className="form-control"
                  value={targetType}
                  onChange={(e) => setTargetType(e.target.value as 'loan' | 'rd_installment')}
                >
                  <option value="loan">{copy.securedLoansWorkbench}</option>
                  <option value="rd_installment">{copy.recurringDeposit}</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.opsAccountId}</span>
                <select name="targetId" className="form-control" required defaultValue={targets[0]?.id ?? ''}>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>{t.code} ({t.suggestedAmount})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.paymentMode}</span>
                <select name="paymentMode" className="form-control" defaultValue="cash">
                  <option value="cash">cash</option>
                  <option value="verified_upi">verified_upi</option>
                  <option value="cheque">cheque</option>
                  <option value="bank_transfer">bank_transfer</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.requestedPrincipal}</span>
                <input name="amount" className="form-control" defaultValue={targets[0]?.suggestedAmount ?? '1000.00'} required />
              </label>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="collectionDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.collectionRequestId}</span>
                <input name="requestId" className="form-control" required minLength={4} />
              </label>
              <label className="workspace-field">
                <span>{copy.upiReference}</span>
                <input name="upiReference" className="form-control" />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || targets.length === 0}>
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
              ) : data.receipts.map((r) => (
                <tr key={r.id}>
                  <td>{r.receiptRef}</td>
                  <td>{r.customerName}</td>
                  <td>{r.collectionDate}</td>
                  <td>{r.paymentMode}</td>
                  <td>{r.totalAmount}</td>
                  <td><span className={`badge ${r.status === 'POSTED' ? 'badge-approved' : 'badge-pending'}`}>{r.status}</span></td>
                  <td>
                    {reviewerRole && (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void openReceipt(r.id)}>
                        {copy.viewReceiptBtn}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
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
