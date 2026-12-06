'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_COLLECTIONS_COMMAND_PATH } from '@/lib/nidhi/edition';

type Props = {
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
  customerLabel: string;
  loanIdLabel: string;
  amountLabel: string;
};

export default function CollectionsWork({
  branchId,
  today,
  copy,
  customerLabel,
  loanIdLabel,
  amountLabel,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_COLLECTIONS_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
        body: JSON.stringify({
          command: 'quoteCollection',
          customerId: String(fd.get('customerId') ?? '').trim(),
          requestId: String(fd.get('requestId') ?? '').trim(),
          collectionDate: String(fd.get('collectionDate') ?? today),
          paymentMode: String(fd.get('paymentMode') ?? 'cash'),
          upiReference: String(fd.get('upiReference') ?? '').trim() || undefined,
          allocations: [
            {
              targetType: 'loan',
              targetId: String(fd.get('loanId') ?? '').trim(),
              amount: String(fd.get('amount') ?? '').trim(),
            },
          ],
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      setNotice({
        error: false,
        message: `${copy.opsQuote}: ₹${data?.totalAmount ?? '0.00'} (${data?.idempotencyKey?.slice(0, 12) ?? ''})`,
      });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-collections-work-title">
      <div className="card-header">
        <h2 id="nidhi-collections-work-title">{copy.collectionsWorkbench}</h2>
      </div>
      {notice && (
        <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
          {notice.message}
        </p>
      )}
      <form className="nidhi-form-card" onSubmit={onSubmit}>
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
          <span>{loanIdLabel}</span>
          <input name="loanId" className="form-control" required />
        </label>
        <label className="nidhi-field">
          <span>{amountLabel}</span>
          <input name="amount" className="form-control" defaultValue="1000.00" required />
        </label>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {copy.opsQuote}
        </button>
      </form>
    </section>
  );
}
