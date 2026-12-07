'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type ComplianceData = {
  policyVersions: {
    id: string;
    versionCode: string;
    appliesFrom: string;
    appliesUntil: string;
    approved: boolean;
    approvedAt: string | null;
  }[];
  statutoryInputs: {
    id: string;
    asOfDate: string;
    sourceDocumentRef: string;
    evidenceHash: string | null;
    effectiveFrom: string;
    effectiveTo: string;
    paidUpEquityShareCapital: string;
    netOwnedFunds: string;
    eligibleUnencumberedReserve: string;
    approvedReserveReferenceDate: string;
    npaGrossAmount: string;
    npaProvisionHeld: string;
    caReviewerId: string;
    csReviewerId: string | null;
    approved: boolean;
  }[];
  snapshot: {
    asOfDate: string;
    policyVersionCode: string;
    expectedRule14ReferenceDate: string;
    overallStatus: 'COMPLIANT' | 'REVIEW_REQUIRED';
    reviewReasons: string[];
    metrics: {
      memberCount: number;
      paidUpEquityShareCapital: string;
      netOwnedFunds: string;
      depositCap: string;
      currentDepositsOutstanding: string;
      requiredRule14Reserve: string;
      eligibleUnencumberedReserve: string;
      reserveShortfall: string;
      npaGrossAmount: string;
      npaProvisionHeld: string;
    };
  } | null;
  reportCatalogue: {
    code: string;
    category: string;
    basis: string;
    scope: string;
    requiresCaCsSignoff: boolean;
  }[];
};

export default function CustomerComplianceClient({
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
  data: ComplianceData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);

  async function proposeInput(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'proposeStatutoryInput',
          asOfDate: String(fd.get('asOfDate') ?? businessDate),
          effectiveFrom: String(fd.get('effectiveFrom') ?? businessDate),
          effectiveTo: String(fd.get('effectiveTo') ?? businessDate),
          paidUpEquityShareCapital: String(fd.get('paidUpEquityShareCapital') ?? ''),
          netOwnedFunds: String(fd.get('netOwnedFunds') ?? ''),
          eligibleUnencumberedReserve: String(fd.get('eligibleUnencumberedReserve') ?? ''),
          approvedReserveReferenceDate: String(fd.get('approvedReserveReferenceDate') ?? businessDate),
          npaGrossAmount: String(fd.get('npaGrossAmount') ?? ''),
          npaProvisionHeld: String(fd.get('npaProvisionHeld') ?? ''),
          evidenceHash: String(fd.get('evidenceHash') ?? ''),
          sourceDocumentRef: String(fd.get('sourceDocumentRef') ?? ''),
          caReviewerId: String(fd.get('caReviewerId') ?? ''),
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.approvalError);
      setNotice({ error: false, message: copy.dividendSaved });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function approveInput(statutoryInputId: string, evidenceHash: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify({
          command: 'approveStatutoryInput',
          statutoryInputId,
          evidenceHash,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.approvalError);
      setNotice({ error: false, message: copy.dividendSaved });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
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

      <section className="card workspace-panel" aria-labelledby="customer-compliance-snapshot-title">
        <div className="card-header">
          <h2 id="customer-compliance-snapshot-title">{copy.complianceSnapshot}</h2>
          {data.snapshot && (
            <span className={`badge ${data.snapshot.overallStatus === 'COMPLIANT' ? 'badge-approved' : 'badge-pending'}`}>
              {data.snapshot.overallStatus}
            </span>
          )}
        </div>
        {data.snapshot ? (
          <div className="workspace-stack">
            <div className="workspace-metrics">
              <article className="card workspace-metric">
                <span className="material-icons-outlined" aria-hidden="true">event</span>
                <div><h3 className="stat-label">{copy.rule14ReferenceDate}</h3><p className="stat-value">{data.snapshot.expectedRule14ReferenceDate}</p></div>
              </article>
              <article className="card workspace-metric">
                <span className="material-icons-outlined" aria-hidden="true">account_balance</span>
                <div><h3 className="stat-label">{copy.depositCap}</h3><p className="stat-value">{data.snapshot.metrics.depositCap}</p></div>
              </article>
              <article className="card workspace-metric">
                <span className="material-icons-outlined" aria-hidden="true">savings</span>
                <div><h3 className="stat-label">{copy.requiredReserve}</h3><p className="stat-value">{data.snapshot.metrics.requiredRule14Reserve}</p></div>
              </article>
              <article className="card workspace-metric">
                <span className="material-icons-outlined" aria-hidden="true">groups</span>
                <div><h3 className="stat-label">{copy.members}</h3><p className="stat-value">{numbers.format(data.snapshot.metrics.memberCount)}</p></div>
              </article>
            </div>
            {data.snapshot.reviewReasons.length > 0 && (
              <p className="workspace-muted">
                <strong>{copy.reviewReasons}:</strong> {data.snapshot.reviewReasons.join(', ')}
              </p>
            )}
          </div>
        ) : (
          <p className="workspace-muted">{copy.complianceCheckerRequired}</p>
        )}
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-policy-versions-title">
          <div className="card-header">
            <h2 id="customer-policy-versions-title">{copy.policyReview}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsPolicyVersion}</th>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.policyVersions.length === 0 ? (
                  <tr><td colSpan={3}>{copy.noPolicyVersions}</td></tr>
                ) : data.policyVersions.map((pv) => (
                  <tr key={pv.id}>
                    <td>{pv.versionCode}</td>
                    <td>{pv.appliesFrom} - {pv.appliesUntil}</td>
                    <td>
                      <span className={`badge ${pv.approved ? 'badge-approved' : 'badge-pending'}`}>
                        {pv.approved ? copy.policyApproved : copy.policyPending}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-propose-statutory-title">
          <div className="card-header">
            <h2 id="customer-propose-statutory-title">{copy.customerProposeInputTitle}</h2>
          </div>
          {reviewerRole === 'maker' ? (
            <form className="workspace-form-grid" onSubmit={(e) => void proposeInput(e)}>
              <label className="workspace-field">
                <span>{copy.opsValueDate}</span>
                <input name="asOfDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodFromLabel}</span>
                <input name="effectiveFrom" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodToLabel}</span>
                <input name="effectiveTo" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.rule14ReferenceDate}</span>
                <input name="approvedReserveReferenceDate" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPaidUpEquityLabel}</span>
                <input name="paidUpEquityShareCapital" className="form-control" defaultValue="1000000.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerNofLabel}</span>
                <input name="netOwnedFunds" className="form-control" defaultValue="2000000.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerReserveHeldLabel}</span>
                <input name="eligibleUnencumberedReserve" className="form-control" defaultValue="500000.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerNpaGrossLabel}</span>
                <input name="npaGrossAmount" className="form-control" defaultValue="0.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerNpaProvisionLabel}</span>
                <input name="npaProvisionHeld" className="form-control" defaultValue="0.00" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerSourceDocRefLabel}</span>
                <input name="sourceDocumentRef" className="form-control" defaultValue="CA-CERT-SANDBOX-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerCaReviewerLabel}</span>
                <input name="caReviewerId" className="form-control" defaultValue="CA-SANDBOX-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" defaultValue={'a'.repeat(64)} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerProposeInputTitle}
                </button>
              </div>
            </form>
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-statutory-inputs-title">
        <div className="card-header">
          <h2 id="customer-statutory-inputs-title">{copy.customerStatutoryInputsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.opsValueDate}</th>
                <th>{copy.customerSourceDocRefLabel}</th>
                <th>{copy.customerNofLabel}</th>
                <th>{copy.customerNpaGrossLabel}</th>
                <th>{copy.statusLabel}</th>
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {data.statutoryInputs.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 6 : 5}>{copy.noPolicyVersions}</td></tr>
              ) : data.statutoryInputs.map((item) => (
                <tr key={item.id}>
                  <td>{item.asOfDate}</td>
                  <td>{item.sourceDocumentRef}</td>
                  <td>{item.netOwnedFunds}</td>
                  <td>{item.npaGrossAmount}</td>
                  <td>
                    <span className={`badge ${item.approved ? 'badge-approved' : 'badge-pending'}`}>
                      {item.approved ? copy.policyApproved : copy.policyPending}
                    </span>
                  </td>
                  {reviewerRole === 'checker' && (
                    <td>
                      {item.evidenceHash ? (
                        <details>
                          <summary>{copy.customerReviewEvidence}</summary>
                          <dl className="workspace-kv-list">
                            <div><dt>{copy.customerPeriodFromLabel}</dt><dd>{item.effectiveFrom}</dd></div>
                            <div><dt>{copy.customerPeriodToLabel}</dt><dd>{item.effectiveTo}</dd></div>
                            <div><dt>{copy.customerPaidUpEquityLabel}</dt><dd>{item.paidUpEquityShareCapital}</dd></div>
                            <div><dt>{copy.customerReserveHeldLabel}</dt><dd>{item.eligibleUnencumberedReserve}</dd></div>
                            <div><dt>{copy.rule14ReferenceDate}</dt><dd>{item.approvedReserveReferenceDate}</dd></div>
                            <div><dt>{copy.customerNpaProvisionLabel}</dt><dd>{item.npaProvisionHeld}</dd></div>
                            <div><dt>{copy.customerCaReviewerLabel}</dt><dd>{item.caReviewerId}</dd></div>
                            {item.csReviewerId && <div><dt>{copy.customerCsReviewerLabel}</dt><dd>{item.csReviewerId}</dd></div>}
                            <div><dt>{copy.fileChecksum}</dt><dd><code>{item.evidenceHash}</code></dd></div>
                          </dl>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busy || !ready}
                            onClick={() => {
                              if (item.evidenceHash) void approveInput(item.id, item.evidenceHash);
                            }}
                          >
                            {copy.customerApproveInputBtn}
                          </button>
                        </details>
                      ) : copy.customerNone}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-report-catalogue-title">
        <div className="card-header">
          <h2 id="customer-report-catalogue-title">{copy.reportCatalogue}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.reportCode}</th>
                <th>{copy.reportBasis}</th>
                <th>{copy.reportScope}</th>
                <th>{copy.reportSignoff}</th>
              </tr>
            </thead>
            <tbody>
              {data.reportCatalogue.map((rep) => (
                <tr key={rep.code}>
                  <td>{rep.code}</td>
                  <td>{rep.basis}</td>
                  <td>{rep.scope}</td>
                  <td>{rep.requiresCaCsSignoff ? copy.customerStatusActive : copy.customerNone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
