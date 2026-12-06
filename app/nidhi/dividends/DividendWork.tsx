'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_DIVIDEND_COMMAND_PATH } from '@/lib/nidhi/edition';
import type { listNidhiDividendPaymentWork } from '@/lib/nidhi/membership/dividendPayouts';

type Work = Awaited<ReturnType<typeof listNidhiDividendPaymentWork>>;
type Props = {
  copy: typeof en.nidhi;
  dateLabel: string;
  statusLabel: string;
  today: string;
  reviewer: 'maker' | 'checker';
  branchId: string;
  options: Work['options'];
  batches: Array<Work['batches'][number] & { intentRef?: string }>;
};

export default function DividendWork({ copy, dateLabel, statusLabel, today, reviewer, branchId, options, batches }: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const status: Record<string, string> = { DRAFT: copy.policyPending, APPROVED: copy.policyApproved,
    EXPORTED: copy.dividendExported, SETTLED: copy.dividendConfirmed };

  async function submit(event: FormEvent<HTMLFormElement>, build: (form: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_DIVIDEND_COMMAND_PATH, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId }, body: JSON.stringify(build(new FormData(form))) });
      if (!response.ok) throw new Error('DIVIDEND_COMMAND_FAILED');
      const { data } = await response.json();
      if (typeof data?.artifact === 'string') {
        const url = URL.createObjectURL(new Blob([data.artifact], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'nidhi-dividend-sandbox.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      form.reset();
      setNotice({ error: false, message: copy.dividendSaved });
      router.refresh();
    } catch {
      setNotice({ error: true, message: copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      {notice && <p className={notice.error ? 'nidhi-error' : 'nidhi-page-link'} role={notice.error ? 'alert' : 'status'}>{notice.message}</p>}
      {reviewer === 'maker' && <section className="card nidhi-policy-list" aria-labelledby="dividend-draft-title">
        <div className="card-header"><h2 id="dividend-draft-title">{copy.dividendPrepare}</h2></div>
        {options.length === 0 ? <p className="nidhi-empty">{copy.dividendNoEntitlements}</p> :
          <form className="nidhi-filter" onSubmit={(event) => submit(event, (form) => {
            const { declarationId, memberProfileId } = options[Number(form.get('entitlement'))];
            return { command: 'draft', payment: { declarationId, memberProfileId,
              batchKey: form.get('batchKey'), businessDate: form.get('businessDate'),
              taxAmount: form.get('taxAmount'), evidenceHash: form.get('evidenceHash') } };
          })}>
            <label className="nidhi-search">{copy.dividendEntitlement}
              <select className="form-control" name="entitlement" required defaultValue="">
                <option value="" disabled>{copy.dividendSelect}</option>
                {options.map((row, index) => <option key={row.declarationId + row.memberProfileId} value={index}>
                  {row.memberNumber} · {row.fyCode} / {row.resolutionRef} · ₹{row.grossAmount}
                </option>)}
              </select>
            </label>
            <label>{copy.payoutBatchKey}<input className="form-control" name="batchKey" maxLength={128} required /></label>
            <label>{dateLabel}<input className="form-control" name="businessDate" type="date" defaultValue={today} required /></label>
            <label>{copy.withholdingTax}<input className="form-control" name="taxAmount" inputMode="decimal" maxLength={19} required /></label>
            <label className="nidhi-search">{copy.approvalHash}
              <input className="form-control" name="evidenceHash" minLength={64} maxLength={64} required />
            </label>
            <button className="btn btn-primary" type="submit" disabled={pending}>{copy.dividendPrepare}</button>
          </form>}
      </section>}
      <section className="card nidhi-policy-list" aria-labelledby="dividend-review-title">
        <div className="card-header"><h2 id="dividend-review-title">{copy.dividendReview}</h2></div>
        {batches.length === 0 && <p className="nidhi-empty">{copy.noPayoutBatches}</p>}
        {batches.map((batch) => <article className="nidhi-policy-item" key={batch.id}>
          <div className="nidhi-search">
            <h2>{batch.batchKey}</h2>
            <dl className="nidhi-dividend-totals">
              <div><dt>{copy.memberNumber}</dt><dd>{batch.memberNumber}</dd></div>
              <div><dt>{statusLabel}</dt><dd>{status[batch.status] ?? copy.reviewReasons}</dd></div>
              <div><dt>{copy.dividendGross}</dt><dd>₹{batch.totalGross}</dd></div>
              <div><dt>{copy.withholdingTax}</dt><dd>₹{batch.totalTax}</dd></div>
              <div><dt>{copy.netPayable}</dt><dd>₹{batch.totalNet}</dd></div>
            </dl>
            {batch.intentRef && <dl className="nidhi-dividend-references">
              <div><dt>{copy.approvalHash}</dt><dd>{batch.evidenceHash}</dd></div>
              <div><dt>{copy.dividendIntent}</dt><dd>{batch.intentRef}</dd></div>
            </dl>}
          </div>
          {reviewer === 'checker' && batch.intentRef && <form className="nidhi-policy-form"
            onSubmit={(event) => submit(event, (form) => ({ command: 'approve', batchId: batch.id,
              payloadHash: batch.payloadHash, decisionId: form.get('decisionId') }))}>
            <label>{copy.dividendDecision}<input className="form-control" name="decisionId" maxLength={128} required /></label>
            <button className="btn btn-primary" type="submit" disabled={pending}>{copy.dividendApprove}</button>
          </form>}
          {reviewer === 'checker' && ['APPROVED', 'EXPORTED'].includes(batch.status) && <form className="nidhi-policy-form"
            onSubmit={(event) => submit(event, () => ({ command: 'export', batchId: batch.id }))}>
            <button className="btn btn-secondary" type="submit" disabled={pending}>{copy.dividendDownload}</button>
          </form>}
        </article>)}
      </section>
    </>
  );
}
