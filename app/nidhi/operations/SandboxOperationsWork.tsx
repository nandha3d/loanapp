'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_OPERATIONS_COMMAND_PATH } from '@/lib/nidhi/edition';

type Props = {
  view: 'accrual-corrections' | 'settlements' | 'payouts' | 'banking';
  reviewer: 'maker' | 'checker';
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
  dateLabel: string;
  principalLabel: string;
};

export default function SandboxOperationsWork({
  view,
  reviewer,
  branchId,
  today,
  copy,
  dateLabel,
  principalLabel,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();

  async function submit(event: FormEvent<HTMLFormElement>, build: (form: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_OPERATIONS_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
        body: JSON.stringify(build(new FormData(form))),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(copy.readError);
      const data = payload?.data;
      if (typeof data?.artifact === 'string') {
        const url = URL.createObjectURL(new Blob([data.artifact], { type: 'text/plain' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'nidhi-bank-payout-sandbox.txt';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else if (typeof data?.xml === 'string') {
        const url = URL.createObjectURL(new Blob([data.xml], { type: 'application/xml' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'nidhi-tally-sandbox.xml';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      form.reset();
      setNotice({
        error: false,
        message: data?.status === 'REVIEW_REQUIRED' ? copy.opsReviewRequired : data?.netPayable
          ? `${copy.netPayable} ₹${data.netPayable}` : data?.netDelta !== undefined
          ? `${copy.netDelta} ₹${data.netDelta}` : copy.dividendSaved,
      });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-ops-work-title">
      <div className="card-header">
        <h2 id="nidhi-ops-work-title">
          {view === 'accrual-corrections' ? copy.accrualCorrections
            : view === 'settlements' ? copy.settlements
              : view === 'payouts' ? copy.payouts
                : copy.bankingAndTally}
        </h2>
      </div>
      {notice && (
        <p className={notice.error ? 'nidhi-error' : 'nidhi-page-link'} role={notice.error ? 'alert' : 'status'}>
          {notice.message}
        </p>
      )}

      {view === 'accrual-corrections' && reviewer === 'maker' && (
        <form
          className="nidhi-filter"
          onSubmit={(e) => submit(e, (f) => ({
            command: 'quoteAccrualCorrection',
            correction: {
              accountId: f.get('accountId'),
              requestKey: f.get('requestKey'),
              correctionType: f.get('correctionType'),
              businessDate: f.get('businessDate'),
              valueDate: f.get('valueDate'),
              reason: f.get('reason'),
              ...(f.get('amount') ? { amount: f.get('amount'), mode: 'BRANCH_CASH' } : {}),
              ...(f.get('targetContributionId') ? { targetContributionId: f.get('targetContributionId') } : {}),
            },
          }))}
        >
          <label>{copy.opsAccountId}<input className="form-control" name="accountId" required maxLength={128} /></label>
          <label>{copy.opsRequestRef}<input className="form-control" name="requestKey" required maxLength={128} /></label>
          <label>{copy.accrualCorrections}
            <select className="form-control" name="correctionType" defaultValue="BACKDATED_CONTRIBUTION">
              <option value="BACKDATED_CONTRIBUTION">{copy.opsBackdatedContribution}</option>
              <option value="CONTRIBUTION_REVERSAL">{copy.opsReverseContribution}</option>
              <option value="REPOST_REVERSED_ACCRUAL">{copy.opsRepostAccrual}</option>
            </select>
          </label>
          <label>{dateLabel}<input className="form-control" name="businessDate" type="date" defaultValue={today} required /></label>
          <label>{copy.opsValueDate}<input className="form-control" name="valueDate" type="date" defaultValue={today} required /></label>
          <label>{copy.opsContributionId}<input className="form-control" name="targetContributionId" maxLength={128} /></label>
          <label>{principalLabel}<input className="form-control" name="amount" maxLength={20} /></label>
          <label>{copy.correctionReason}<input className="form-control" name="reason" required minLength={3} maxLength={200} /></label>
          <button className="btn btn-primary" type="submit" disabled={pending}>{copy.opsQuote}</button>
        </form>
      )}

      {view === 'settlements' && reviewer === 'maker' && (
        <form
          className="nidhi-filter"
          onSubmit={(e) => submit(e, (f) => ({
            command: 'quoteSettlement',
            settlement: {
              accountId: String(f.get('accountId') ?? ''),
              requestKey: String(f.get('requestKey') ?? ''),
              settlementType: String(f.get('settlementType') ?? 'MATURITY'),
              requestedDate: String(f.get('requestedDate') ?? today),
              businessDate: String(f.get('businessDate') ?? today),
              evidenceHash: String(f.get('evidenceHash') ?? ''),
              policyVersionId: String(f.get('policyVersionId') ?? ''),
            },
          }))}
        >
          <label>{copy.opsAccountId}<input className="form-control" name="accountId" required maxLength={128} /></label>
          <label>{copy.opsRequestRef}<input className="form-control" name="requestKey" required maxLength={128} /></label>
          <label>{copy.settlementType}
            <select className="form-control" name="settlementType" defaultValue="MATURITY">
              <option value="MATURITY">{copy.maturityDate}</option>
              <option value="PREMATURE_CLOSURE">{copy.opsEarlyClosure}</option>
              <option value="DECEASED_CLAIM">{copy.opsDeceasedClaim}</option>
              <option value="RENEWAL">{copy.opsRenewal}</option>
            </select>
          </label>
          <label>{copy.opsValueDate}<input className="form-control" name="requestedDate" type="date" defaultValue={today} required /></label>
          <label>{dateLabel}<input className="form-control" name="businessDate" type="date" defaultValue={today} required /></label>
          <label>{copy.opsPolicyVersion}<input className="form-control" name="policyVersionId" required maxLength={128} /></label>
          <label>{copy.approvalHash}<input className="form-control" name="evidenceHash" required minLength={64} maxLength={64} /></label>
          <button className="btn btn-primary" type="submit" disabled={pending}>{copy.opsQuote}</button>
        </form>
      )}

      {view === 'payouts' && reviewer === 'maker' && (
        <form
          className="nidhi-filter"
          onSubmit={(e) => submit(e, (f) => ({
            command: 'createPayoutBatch',
            batchKey: String(f.get('batchKey') ?? ''),
            businessDate: String(f.get('businessDate') ?? today),
            cutoffDate: String(f.get('cutoffDate') ?? today),
          }))}
        >
          <label>{copy.payoutBatchKey}<input className="form-control" name="batchKey" required maxLength={64} /></label>
          <label>{dateLabel}<input className="form-control" name="businessDate" type="date" defaultValue={today} required /></label>
          <label>{copy.forecastThrough}<input className="form-control" name="cutoffDate" type="date" defaultValue={today} required /></label>
          <button className="btn btn-primary" type="submit" disabled={pending}>{copy.dividendPrepare}</button>
        </form>
      )}

      {view === 'payouts' && reviewer === 'checker' && (
        <form
          className="nidhi-filter"
          onSubmit={(e) => submit(e, (f) => ({
            command: 'approvePayoutBatch',
            batchId: String(f.get('batchId') ?? ''),
            payloadHash: String(f.get('payloadHash') ?? ''),
            decisionId: String(f.get('decisionId') ?? ''),
          }))}
        >
          <label>{copy.payoutBatchKey}<input className="form-control" name="batchId" required maxLength={64} /></label>
          <label>{copy.fileChecksum}<input className="form-control" name="payloadHash" required maxLength={64} /></label>
          <label>{copy.dividendDecision}<input className="form-control" name="decisionId" required maxLength={128} /></label>
          <button className="btn btn-primary" type="submit" disabled={pending}>{copy.dividendApprove}</button>
        </form>
      )}

      {view === 'banking' && reviewer === 'checker' && (
        <>
          <form
            className="nidhi-filter"
            onSubmit={(e) => submit(e, (f) => ({
              command: 'exportBankPayout',
              payoutBatchId: String(f.get('payoutBatchId') ?? ''),
            }))}
          >
            <label>{copy.payoutBatchKey}<input className="form-control" name="payoutBatchId" required maxLength={64} /></label>
            <button className="btn btn-primary" type="submit" disabled={pending}>{copy.dividendDownload}</button>
          </form>
          <form
            className="nidhi-filter"
            onSubmit={(e) => submit(e, (f) => ({
              command: 'exportTallyManifest',
              manifest: {
                from: String(f.get('from') ?? today),
                to: String(f.get('to') ?? today),
              },
            }))}
          >
            <label>{dateLabel}<input className="form-control" name="from" type="date" defaultValue={today} required /></label>
            <label>{copy.maturityDate}<input className="form-control" name="to" type="date" defaultValue={today} required /></label>
            <button className="btn btn-primary" type="submit" disabled={pending}>{copy.bankingAndTally}</button>
          </form>
        </>
      )}
    </section>
  );
}
