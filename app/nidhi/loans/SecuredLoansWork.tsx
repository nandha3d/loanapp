'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_LOANS_COMMAND_PATH } from '@/lib/nidhi/edition';

type Props = {
  reviewer: 'maker' | 'checker';
  branchId: string;
  today: string;
  copy: typeof en.nidhi;
  customerLabel: string;
  submitLabel: string;
};

export default function SecuredLoansWork({
  reviewer,
  branchId,
  today,
  copy,
  customerLabel,
  submitLabel,
}: Props) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [quoteInfo, setQuoteInfo] = useState<{
    lendingTermsId: string;
    policyVersionId: string;
    maxEligibleAmount: string;
    maxAllowedRatePct: number;
    totalPayable: string;
    quoteHash: string;
  } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>, build: (form: FormData) => object) {
    event.preventDefault();
    const form = event.currentTarget;
    setPending(true);
    setNotice(undefined);
    try {
      const response = await fetch(NIDHI_LOANS_COMMAND_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': branchId },
        body: JSON.stringify(build(new FormData(form))),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error || copy.readError);
      const data = payload?.data;
      if (data?.quoteHash && data?.maxEligibleAmount) {
        setQuoteInfo({
          lendingTermsId: data.lendingTermsId,
          policyVersionId: data.policyVersionId,
          maxEligibleAmount: data.maxEligibleAmount,
          maxAllowedRatePct: data.maxAllowedRatePct,
          totalPayable: data.totalPayable,
          quoteHash: data.quoteHash,
        });
      } else {
        form.reset();
      }
      setNotice({
        error: false,
        message: data?.loanCode
          ? `${data.loanCode} (${data.status})`
          : data?.maxEligibleAmount
            ? `${copy.quoteLoanBtn}: ₹${data.totalPayable}`
            : copy.dividendSaved,
      });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="card nidhi-policy-list" aria-labelledby="nidhi-loans-work-title">
      <div className="card-header">
        <h2 id="nidhi-loans-work-title">{copy.securedLoansWorkbench}</h2>
      </div>
      {notice && (
        <p className={notice.error ? 'nidhi-error' : 'nidhi-status'} role="status">
          {notice.message}
        </p>
      )}
      {quoteInfo && (
        <div className="nidhi-status" role="status">
          <span>{copy.lendingTermsId}: {quoteInfo.lendingTermsId}</span>{' | '}
          <span>{copy.opsPolicyVersion}: {quoteInfo.policyVersionId}</span>{' | '}
          <span>{copy.requestedPrincipal}: ₹{quoteInfo.maxEligibleAmount}</span>{' | '}
          <span>{copy.annualRatePct}: {quoteInfo.maxAllowedRatePct}%</span>
        </div>
      )}

      <div className="nidhi-work-grid">
        <form
          className="nidhi-form-card"
          onSubmit={(e) =>
            submit(e, (fd) => ({
              command: 'quoteLoan',
              customerId: String(fd.get('customerId') ?? '').trim(),
              collateralClass: String(fd.get('collateralClass') ?? 'GOLD'),
              collateralId: String(fd.get('collateralId') ?? '').trim() || undefined,
              requestedPrincipal: String(fd.get('requestedPrincipal') ?? '').trim(),
              tenureMonths: Number(fd.get('tenureMonths') ?? 12),
              annualRatePct: Number(fd.get('annualRatePct') ?? 12),
            }))
          }
        >
          <h3>{copy.quoteLoanBtn}</h3>
          <label className="nidhi-field">
            <span>{customerLabel}</span>
            <input name="customerId" className="form-control" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.collateralClass}</span>
            <select name="collateralClass" className="form-control" defaultValue="GOLD">
              <option value="GOLD">GOLD</option>
              <option value="PROPERTY">PROPERTY</option>
              <option value="FD_LIEN">FD_LIEN</option>
            </select>
          </label>
          <label className="nidhi-field">
            <span>{copy.collateralId}</span>
            <input name="collateralId" className="form-control" />
          </label>
          <label className="nidhi-field">
            <span>{copy.requestedPrincipal}</span>
            <input name="requestedPrincipal" className="form-control" defaultValue="50000.00" required />
          </label>
          <label className="nidhi-field">
            <span>{copy.tenureMonths}</span>
            <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={12} required />
          </label>
          <label className="nidhi-field">
            <span>{copy.annualRatePct}</span>
            <input name="annualRatePct" type="number" step="0.01" className="form-control" defaultValue={14.0} required />
          </label>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {copy.quoteLoanBtn}
          </button>
        </form>

        {reviewer === 'maker' ? (
          <form
            className="nidhi-form-card"
            onSubmit={(e) =>
              submit(e, (fd) => ({
                command: 'proposeTerms',
                policyVersionId: String(fd.get('policyVersionId') ?? '').trim(),
                collateralClass: String(fd.get('collateralClass') ?? 'GOLD'),
                maxLtvPct: String(fd.get('maxLtvPct') ?? '75.00').trim(),
                maxTenureMonths: Number(fd.get('maxTenureMonths') ?? 36),
                maxRateSpreadPct: String(fd.get('maxRateSpreadPct') ?? '2.00').trim(),
                memberExposureCap: String(fd.get('memberExposureCap') ?? '500000.00').trim(),
                maxValuationAgeDays: Number(fd.get('maxValuationAgeDays') ?? 90),
                requireFirstNamedJointHolder: true,
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              }))
            }
          >
            <h3>{copy.proposeTermsBtn}</h3>
            <label className="nidhi-field">
              <span>{copy.opsPolicyVersion}</span>
              <input name="policyVersionId" className="form-control" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.collateralClass}</span>
              <select name="collateralClass" className="form-control" defaultValue="GOLD">
                <option value="GOLD">GOLD</option>
                <option value="PROPERTY">PROPERTY</option>
                <option value="FD_LIEN">FD_LIEN</option>
              </select>
            </label>
            <label className="nidhi-field">
              <span>{copy.maxLtvPct}</span>
              <input name="maxLtvPct" className="form-control" defaultValue="75.00" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.maxTenureMonths}</span>
              <input name="maxTenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={36} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.maxRateSpreadPct}</span>
              <input name="maxRateSpreadPct" className="form-control" defaultValue="2.00" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.memberExposureCap}</span>
              <input name="memberExposureCap" className="form-control" defaultValue="500000.00" required />
            </label>
            <label className="nidhi-field">
              <span>{copy.maxValuationAgeDays}</span>
              <input name="maxValuationAgeDays" type="number" min={1} max={365} className="form-control" defaultValue={90} required />
            </label>
            <label className="nidhi-field">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" minLength={64} maxLength={64} required />
            </label>
            <button type="submit" className="btn btn-primary" disabled={pending}>
              {copy.proposeTermsBtn}
            </button>
          </form>
        ) : (
          <>
            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'approveTerms',
                  termsId: String(fd.get('termsId') ?? '').trim(),
                  evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.approveTermsBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.lendingTermsId}</span>
                <input name="termsId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" minLength={64} maxLength={64} required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {copy.approveTermsBtn}
              </button>
            </form>

            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'sanctionLoan',
                  loanCode: String(fd.get('loanCode') ?? '').trim(),
                  customerId: String(fd.get('customerId') ?? '').trim(),
                  collateralClass: String(fd.get('collateralClass') ?? 'GOLD'),
                  collateralId: String(fd.get('collateralId') ?? '').trim(),
                  requestedPrincipal: String(fd.get('requestedPrincipal') ?? '').trim(),
                  tenureMonths: Number(fd.get('tenureMonths') ?? 12),
                  annualRatePct: Number(fd.get('annualRatePct') ?? 14),
                  startDate: String(fd.get('startDate') ?? today),
                  lendingTermsId: String(fd.get('lendingTermsId') ?? '').trim(),
                  policyVersionId: String(fd.get('policyVersionId') ?? '').trim(),
                  decisionId: String(fd.get('decisionId') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.sanctionLoanBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.loanCode}</span>
                <input name="loanCode" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{customerLabel}</span>
                <input name="customerId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.collateralClass}</span>
                <select name="collateralClass" className="form-control" defaultValue="GOLD">
                  <option value="GOLD">GOLD</option>
                  <option value="PROPERTY">PROPERTY</option>
                  <option value="FD_LIEN">FD_LIEN</option>
                </select>
              </label>
              <label className="nidhi-field">
                <span>{copy.collateralId}</span>
                <input name="collateralId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.requestedPrincipal}</span>
                <input name="requestedPrincipal" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.tenureMonths}</span>
                <input name="tenureMonths" type="number" min={1} max={120} className="form-control" defaultValue={12} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.annualRatePct}</span>
                <input name="annualRatePct" type="number" step="0.01" className="form-control" defaultValue={14.0} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.opsValueDate}</span>
                <input name="startDate" type="date" className="form-control" defaultValue={today} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.lendingTermsId}</span>
                <input name="lendingTermsId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.opsPolicyVersion}</span>
                <input name="policyVersionId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.dividendDecision}</span>
                <input name="decisionId" className="form-control" required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {submitLabel}
              </button>
            </form>

            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'fundLoan',
                  loanId: String(fd.get('loanId') ?? '').trim(),
                  sourceRef: String(fd.get('sourceRef') ?? '').trim(),
                  sequence: Number(fd.get('sequence') ?? 1),
                  businessDate: String(fd.get('businessDate') ?? today),
                  fundingDecisionId: String(fd.get('fundingDecisionId') ?? '').trim(),
                  ledgerDecisionId: String(fd.get('ledgerDecisionId') ?? '').trim(),
                  settlementLineId: String(fd.get('settlementLineId') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.fundLoanBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.loanCode}</span>
                <input name="loanId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.collectionRequestId}</span>
                <input name="sourceRef" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.sequenceLabel}</span>
                <input name="sequence" type="number" min={1} className="form-control" defaultValue={1} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.opsValueDate}</span>
                <input name="businessDate" type="date" className="form-control" defaultValue={today} required />
              </label>
              <label className="nidhi-field">
                <span>{copy.fundingDecisionId}</span>
                <input name="fundingDecisionId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.ledgerDecisionId}</span>
                <input name="ledgerDecisionId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.settlementLineId}</span>
                <input name="settlementLineId" className="form-control" required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {copy.fundLoanBtn}
              </button>
            </form>

            <form
              className="nidhi-form-card"
              onSubmit={(e) =>
                submit(e, (fd) => ({
                  command: 'settleLoan',
                  loanId: String(fd.get('loanId') ?? '').trim(),
                  closureDecisionId: String(fd.get('closureDecisionId') ?? '').trim(),
                }))
              }
            >
              <h3>{copy.settleLoanBtn}</h3>
              <label className="nidhi-field">
                <span>{copy.loanCode}</span>
                <input name="loanId" className="form-control" required />
              </label>
              <label className="nidhi-field">
                <span>{copy.closureDecisionId}</span>
                <input name="closureDecisionId" className="form-control" required />
              </label>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {copy.settleLoanBtn}
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
