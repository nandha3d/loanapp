'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_COLLECTIONS_COMMAND_PATH } from '@/lib/nidhi/edition';

type ReceiptDetail = {
  id: string;
  receiptRef: string;
  requestId: string;
  status: string;
  paymentMode: string;
  upiReference: string | null;
  collectionDate: string;
  totalAmount: string;
  memberNumber: string;
  customerName: string;
  customerCode: string;
  items: Array<{
    id: string;
    targetType: string;
    targetId: string;
    amount: string;
    principalAmt: string;
    interestAmt: string;
    penaltyAmt: string;
    eventId: string;
  }>;
};

type Props = {
  reviewer: 'maker' | 'checker';
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
  customerLabel: string;
  loanIdLabel: string;
  amountLabel: string;
  receipts: Array<{
    id: string;
    receiptRef: string;
    requestId: string;
    paymentMode: string;
    status: string;
    totalAmount: string;
    collectionDate: string;
  }>;
};

export default function CollectionsWork({
  reviewer,
  branchId,
  today,
  copy,
  customerLabel,
  loanIdLabel,
  amountLabel,
  receipts,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptDetail | null>(null);

  async function sendCommand(body: object, resetForm?: HTMLFormElement) {
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_COLLECTIONS_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      if (data?.items && data?.receiptRef) {
        setSelectedReceipt(data as ReceiptDetail);
      } else {
        setNotice({
          error: false,
          message: data?.receiptRef
            ? `${data.receiptRef}: ₹${data.totalAmount ?? '0.00'} (${data.status ?? 'POSTED'})`
            : `${copy.opsQuote}: ₹${data?.totalAmount ?? '0.00'} (${data?.idempotencyKey?.slice(0, 12) ?? ''})`,
        });
      }
      resetForm?.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  function onQuote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fd = new FormData(form);
    void sendCommand({
      command: 'quoteCollection',
      customerId: String(fd.get('customerId') ?? '').trim(),
      requestId: String(fd.get('requestId') ?? '').trim(),
      collectionDate: String(fd.get('collectionDate') ?? today),
      paymentMode: String(fd.get('paymentMode') ?? 'cash'),
      upiReference: String(fd.get('upiReference') ?? '').trim() || undefined,
      allocations: [
        {
          targetType: String(fd.get('targetType') ?? 'loan'),
          targetId: String(fd.get('targetId') ?? '').trim(),
          amount: String(fd.get('amount') ?? '').trim(),
        },
      ],
    });
  }

  return (
    <>
      <section className="card nidhi-policy-list" aria-labelledby="nidhi-collections-work-title">
        <div className="card-header">
          <h2 id="nidhi-collections-work-title">{copy.collectionsWorkbench}</h2>
        </div>
        {notice && (
          <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
            {notice.message}
          </p>
        )}
        <div className="nidhi-work-grid">
          <form className="nidhi-form-card" onSubmit={onQuote}>
            <h3>{copy.opsQuote}</h3>
            <label className="nidhi-field">
              <span>{customerLabel}</span>
              <input name="customerId" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.collectionRequestId}</span>
              <input name="requestId" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.opsValueDate}</span>
              <input name="collectionDate" type="date" className="form-control" defaultValue={today} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.paymentMode}</span>
              <select name="paymentMode" className="form-control" defaultValue="cash">
                <option value="cash">cash</option>
                <option value="verified_upi">verified_upi</option>
                <option value="cheque">cheque</option>
                <option value="bank_transfer">bank_transfer</option>
              </select>
            </label>
            <label className="nidhi-field">
              <span>{copy.upiReference}</span>
              <input name="upiReference" className="form-control" />
            </label>
            <label className="nidhi-field">
              <span>{copy.collectionTargetTypeLabel}</span>
              <select name="targetType" className="form-control" defaultValue="loan">
                <option value="loan">loan</option>
                <option value="rd_installment">rd_installment</option>
                <option value="fd_installment">fd_installment</option>
                <option value="fee">fee</option>
              </select>
            </label>
            <label className="nidhi-field">
              <span>{loanIdLabel}</span>
              <input name="targetId" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{amountLabel}</span>
              <input name="amount" className="form-control" defaultValue="1000.00" required />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.opsQuote}
            </button>
          </form>

          {reviewer === 'checker' && (
            <>
              <form
                className="nidhi-form-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  const reqId = String(fd.get('requestId') ?? '').trim();
                  void sendCommand(
                    {
                      command: 'postCashCollection',
                      memberProfileId: String(fd.get('memberProfileId') ?? '').trim(),
                      requestId: reqId,
                      collectionDate: String(fd.get('collectionDate') ?? today),
                      children: [
                        {
                          targetType: String(fd.get('targetType') ?? 'loan'),
                          targetId: String(fd.get('targetId') ?? '').trim(),
                          requestKey: String(fd.get('childRequestKey') ?? '').trim() || `${reqId}-1`,
                          amount: String(fd.get('amount') ?? '').trim(),
                          decisionId: String(fd.get('decisionId') ?? '').trim(),
                        },
                      ],
                    },
                    form,
                  );
                }}
              >
                <h3>{copy.postCashCollectionBtn}</h3>
                <label className="nidhi-field">
                  <span>{copy.memberProfileIdLabel}</span>
                  <input name="memberProfileId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.collectionRequestId}</span>
                  <input name="requestId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="collectionDate" type="date" className="form-control" defaultValue={today} required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.collectionTargetTypeLabel}</span>
                  <select name="targetType" className="form-control" defaultValue="loan">
                    <option value="loan">loan</option>
                    <option value="rd_installment">rd_installment</option>
                  </select>
                </label>
                <label className="nidhi-field">
                  <span>{loanIdLabel}</span>
                  <input name="targetId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.childRequestKeyLabel}</span>
                  <input name="childRequestKey" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{amountLabel}</span>
                  <input name="amount" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.dividendDecision}</span>
                  <input name="decisionId" className="form-control" required />
                </label>
                <button type="submit" className="btn btn-primary" disabled={pending}>
                  {copy.postCashCollectionBtn}
                </button>
              </form>

              <form
                className="nidhi-form-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  const reqId = String(fd.get('requestId') ?? '').trim();
                  void sendCommand(
                    {
                      command: 'confirmDigitalCollection',
                      memberProfileId: String(fd.get('memberProfileId') ?? '').trim(),
                      requestId: reqId,
                      collectionDate: String(fd.get('collectionDate') ?? today),
                      paymentMode: String(fd.get('paymentMode') ?? 'verified_upi'),
                      upiReference: String(fd.get('upiReference') ?? '').trim(),
                      settlementLineId: String(fd.get('settlementLineId') ?? '').trim(),
                      children: [
                        {
                          targetType: String(fd.get('targetType') ?? 'loan'),
                          targetId: String(fd.get('targetId') ?? '').trim(),
                          requestKey: String(fd.get('childRequestKey') ?? '').trim() || `${reqId}-1`,
                          amount: String(fd.get('amount') ?? '').trim(),
                          decisionId: String(fd.get('decisionId') ?? '').trim(),
                        },
                      ],
                    },
                    form,
                  );
                }}
              >
                <h3>{copy.confirmDigitalCollectionBtn}</h3>
                <label className="nidhi-field">
                  <span>{copy.memberProfileIdLabel}</span>
                  <input name="memberProfileId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.collectionRequestId}</span>
                  <input name="requestId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="collectionDate" type="date" className="form-control" defaultValue={today} required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.paymentMode}</span>
                  <select name="paymentMode" className="form-control" defaultValue="verified_upi">
                    <option value="verified_upi">verified_upi</option>
                    <option value="bank_transfer">bank_transfer</option>
                  </select>
                </label>
                <label className="nidhi-field">
                  <span>{copy.upiReference}</span>
                  <input name="upiReference" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.settlementLineId}</span>
                  <input name="settlementLineId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.collectionTargetTypeLabel}</span>
                  <select name="targetType" className="form-control" defaultValue="loan">
                    <option value="loan">loan</option>
                    <option value="rd_installment">rd_installment</option>
                  </select>
                </label>
                <label className="nidhi-field">
                  <span>{loanIdLabel}</span>
                  <input name="targetId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.childRequestKeyLabel}</span>
                  <input name="childRequestKey" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{amountLabel}</span>
                  <input name="amount" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.dividendDecision}</span>
                  <input name="decisionId" className="form-control" required />
                </label>
                <button type="submit" className="btn btn-primary" disabled={pending}>
                  {copy.confirmDigitalCollectionBtn}
                </button>
              </form>

              <form
                className="nidhi-form-card"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const fd = new FormData(form);
                  void sendCommand(
                    {
                      command: 'reverseCollection',
                      receiptId: String(fd.get('receiptId') ?? '').trim(),
                      sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                      businessDate: String(fd.get('businessDate') ?? today),
                      reason: String(fd.get('reason') ?? '').trim(),
                      decisionId: String(fd.get('decisionId') ?? '').trim(),
                    },
                    form,
                  );
                }}
              >
                <h3>{copy.reverseCollectionBtn}</h3>
                <label className="nidhi-field">
                  <span>{copy.receiptRef}</span>
                  <input name="receiptId" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.collectionRequestId}</span>
                  <input name="sourceRef" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.opsValueDate}</span>
                  <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.authorityReasonLabel}</span>
                  <input name="reason" className="form-control" required />
                </label>
                <label className="nidhi-field">
                  <span>{copy.dividendDecision}</span>
                  <input name="decisionId" className="form-control" required />
                </label>
                <button type="submit" className="btn btn-secondary" disabled={pending}>
                  {copy.reverseCollectionBtn}
                </button>
              </form>
            </>
          )}
        </div>
      </section>

      {selectedReceipt && (
        <section className="card nidhi-policy-list" aria-labelledby="nidhi-receipt-detail-title">
          <div className="card-header">
            <h2 id="nidhi-receipt-detail-title">{selectedReceipt.receiptRef}</h2>
            <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
              {copy.printReceiptBtn}
            </button>
          </div>
          <p className="nidhi-status">
            {selectedReceipt.customerName} ({selectedReceipt.memberNumber}) · {selectedReceipt.paymentMode} · ₹{selectedReceipt.totalAmount} · {selectedReceipt.status}
          </p>
          <div className="table-wrapper">
            <table className="nidhi-table">
              <thead>
                <tr>
                  <th scope="col">{copy.collectionTargetTypeLabel}</th>
                  <th scope="col">{loanIdLabel}</th>
                  <th scope="col">{amountLabel}</th>
                </tr>
              </thead>
              <tbody>
                {selectedReceipt.items.map((item) => (
                  <tr key={item.id}>
                    <td data-label={copy.collectionTargetTypeLabel}>{item.targetType}</td>
                    <td data-label={loanIdLabel}>{item.targetId}</td>
                    <td data-label={amountLabel}>{item.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="nidhi-receipts-title">
        <div className="card-header">
          <h2 id="nidhi-receipts-title">{copy.receiptRef}</h2>
        </div>
        <div className="table-wrapper">
          <table className="nidhi-table">
            <thead>
              <tr>
                <th scope="col">{copy.receiptRef}</th>
                <th scope="col">{copy.collectionRequestId}</th>
                <th scope="col">{copy.paymentMode}</th>
                <th scope="col">{copy.statusLabel}</th>
                <th scope="col">{amountLabel}</th>
                <th scope="col">{copy.opsValueDate}</th>
                <th scope="col">{copy.viewReceiptBtn}</th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}>
                  <td data-label={copy.receiptRef}>{r.receiptRef}</td>
                  <td data-label={copy.collectionRequestId}>{r.requestId}</td>
                  <td data-label={copy.paymentMode}>{r.paymentMode}</td>
                  <td data-label={copy.statusLabel}>{r.status}</td>
                  <td data-label={amountLabel}>{r.totalAmount}</td>
                  <td data-label={copy.opsValueDate}>{r.collectionDate}</td>
                  <td data-label={copy.viewReceiptBtn}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={pending}
                      onClick={() => void sendCommand({ command: 'getReceipt', receiptId: r.id })}
                    >
                      {copy.viewReceiptBtn}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
