'use client';

import { useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  InlineNotice,
  PageHeader,
  SectionTabs,
  StatusBadge,
} from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import CustomerRecoveryReportsPanel from '@/components/nidhi/CustomerRecoveryReportsPanel';
import CustomerGovernanceOpsPanel, { type GovernanceOpsData } from '@/components/nidhi/CustomerGovernanceOpsPanel';
import type {
  ClassificationHistoryRecord,
  ProvisionBatchRecord,
  RecoveryFollowUpCase,
  TrackedExportJob,
} from '@/lib/nidhi/recoveryLifecycle';
import { NIDHI_CUSTOMER_GOVERNANCE_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type ComplianceData = {
  policyVersions: {
    id: string;
    versionCode: string;
    evidenceHash: string | null;
    appliesFrom: string;
    appliesUntil: string;
    approved: boolean;
    approvedAt: string | null;
  }[];
  policyDecisions: {
    id: string;
    decisionRef: string;
    command: string;
    subjectRef: string;
    status: string;
    reason: string | null;
    factsRef: string | null;
    consumed: boolean;
    evaluatedAt: string;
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
    canDownload: boolean;
    currentOnly: boolean;
  }[];
  policyEvidence: {
    id: string;
    maker: string | null;
    evidenceRef: string;
    evidenceHash: string;
    reason: string;
    ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'>;
    expiresAt: string;
    targetKind: string;
    status: 'VERIFIED' | 'REJECTED' | 'PENDING';
    canVerify: boolean;
  }[];
  recoveryAndExports: {
    classifications: ClassificationHistoryRecord[];
    provisionBatches: ProvisionBatchRecord[];
    followUps: RecoveryFollowUpCase[];
    trackedExports: TrackedExportJob[];
  };
  governanceOps?: GovernanceOpsData;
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
  const [activeTab, setActiveTab] = useState<'overview' | 'policies' | 'evidence' | 'statutory' | 'reports' | 'governanceOps'>('overview');
  const [busy, setBusy] = useState(false);
  const [reportAsOf, setReportAsOf] = useState(businessDate);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const numbers = new Intl.NumberFormat(language);

  async function sendGovernanceCommand(payload: Record<string, unknown>) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_GOVERNANCE_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.approvalError);
      setNotice({ error: false, message: payload.command === 'verifyPolicyEvidence' ? copy.customerReviewSaved : copy.dividendSaved });
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function proposePolicyVersion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const rulesRaw = String(fd.get('ruleIds') ?? 'N01,N02,N03,N04,N05,N06,N07,N08,N09,N10,N11,N12,N13');
    const sourceUrl = String(fd.get('sourceUrl') ?? '').trim();
    const sourceSection = String(fd.get('sourceSection') ?? '').trim();
    const ruleIds = rulesRaw.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean);
    await sendGovernanceCommand({
      command: 'proposePolicyVersion',
      versionCode: String(fd.get('versionCode') ?? '').trim(),
      legalEntityRef: String(fd.get('legalEntityRef') ?? '').trim(),
      legalRegime: String(fd.get('legalRegime') ?? '').trim(),
      evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
      appliesFrom: String(fd.get('appliesFrom') ?? businessDate),
      appliesUntil: String(fd.get('appliesUntil') ?? businessDate),
      sourceRegister: ruleIds.map((ruleId) => ({
        ruleId,
        url: sourceUrl,
        section: sourceSection,
      })),
    });
  }

  async function proposeInput(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    await sendGovernanceCommand({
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
    });
  }

  return (
    <div className="workspace-stack">
      <PageHeader
        as="h2"
        title={copy.customerNavCompliance}
        subtitle={`${copy.forecastAsOf}: ${businessDate}`}
        scope={data.snapshot ? (
          <StatusBadge
            status={data.snapshot.overallStatus === 'COMPLIANT' ? 'APPROVED' : 'PENDING'}
            label={data.snapshot.overallStatus}
          />
        ) : undefined}
      />

      {notice && <InlineNotice tone={notice.error ? 'danger' : 'success'} message={notice.message} />}

      <SectionTabs
        ariaLabel={copy.customerNavCompliance}
        activeTab={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'overview', label: copy.complianceSnapshot, icon: 'gavel' },
          { id: 'policies', label: copy.policyReview, count: data.policyVersions.length, icon: 'policy' },
          { id: 'evidence', label: copy.customerEvidenceQueue, count: data.policyEvidence.length, icon: 'fact_check' },
          { id: 'statutory', label: copy.customerStatutoryInputsTitle, count: data.statutoryInputs.length, icon: 'assignment' },
          { id: 'reports', label: copy.reportCatalogue, count: data.reportCatalogue.length, icon: 'description' },
          { id: 'governanceOps', label: copy.nidhiGovernanceOpsTab, icon: 'admin_panel_settings' },
        ]}
      />

      {activeTab === 'overview' && (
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
      )}

      {activeTab === 'policies' && (
      <section className="card workspace-panel" aria-labelledby="customer-policy-versions-title">
          <div className="card-header">
            <h2 id="customer-policy-versions-title">{copy.policyReview}</h2>
          </div>
          {reviewerRole === 'maker' && (
            <form className="workspace-form-grid" onSubmit={(e) => void proposePolicyVersion(e)}>
              <label className="workspace-field">
                <span>{copy.opsPolicyVersion}</span>
                <input name="versionCode" className="form-control" defaultValue="v2026-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerLegalEntityRefLabel}</span>
                <input name="legalEntityRef" className="form-control" defaultValue="nidhi-entity-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerLegalRegimeLabel}</span>
                <input name="legalRegime" className="form-control" defaultValue="NIDHI_RULES_2014" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodFromLabel}</span>
                <input name="appliesFrom" type="date" className="form-control" defaultValue={businessDate} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodToLabel}</span>
                <input name="appliesUntil" type="date" className="form-control" defaultValue="2027-12-31" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerRuleOutcomeLabel}</span>
                <input name="ruleIds" className="form-control" defaultValue="N01,N02,N03,N04,N05,N06,N07,N08,N09,N10,N11,N12,N13" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerSourceUrlLabel}</span>
                <input name="sourceUrl" className="form-control" defaultValue="https://www.mca.gov.in/nidhi-rules" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerSourceSectionLabel}</span>
                <input name="sourceSection" className="form-control" defaultValue="Nidhi Rules 2014" required />
              </label>
              <label className="workspace-field workspace-field--full">
                <span>{copy.approvalHash}</span>
                <input name="evidenceHash" className="form-control" defaultValue={'b'.repeat(64)} required />
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerProposePolicyVersionBtn}
                </button>
              </div>
            </form>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsPolicyVersion}</th>
                  <th>{copy.opsValueDate}</th>
                  <th>{copy.statusLabel}</th>
                  {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
                </tr>
              </thead>
              <tbody>
                {data.policyVersions.length === 0 ? (
                  <tr><td colSpan={reviewerRole === 'checker' ? 4 : 3}>{copy.noPolicyVersions}</td></tr>
                ) : data.policyVersions.map((pv) => (
                  <tr key={pv.id}>
                    <td>{pv.versionCode}</td>
                    <td>{pv.appliesFrom} - {pv.appliesUntil}</td>
                    <td>
                      <span className={`badge ${pv.approved ? 'badge-approved' : 'badge-pending'}`}>
                        {pv.approved ? copy.policyApproved : copy.policyPending}
                      </span>
                    </td>
                    {reviewerRole === 'checker' && (
                      <td>
                        {!pv.approved && pv.evidenceHash ? (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busy || !ready}
                            onClick={() =>
                              void sendGovernanceCommand({
                                command: 'approvePolicyVersion',
                                versionId: pv.id,
                                signedHash: pv.evidenceHash,
                              })
                            }
                          >
                            {copy.customerApprovePolicyVersionBtn}
                          </button>
                        ) : (
                          copy.customerNone
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'statutory' && (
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
      )}

      {activeTab === 'evidence' && reviewerRole && (
        <section className="card workspace-panel" id="customer-policy-evidence" aria-labelledby="customer-policy-evidence-title">
          <div className="card-header"><h2 id="customer-policy-evidence-title">{copy.customerEvidenceQueue}</h2></div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerEvidenceDocumentRef}</th>
                  <th>{copy.customerRequestedByLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerReviewEvidence}</th>
                </tr>
              </thead>
              <tbody>
                {data.policyEvidence.length === 0 && (
                  <tr><td colSpan={4}>{copy.customerNoPolicyDecisions}</td></tr>
                )}
                {data.policyEvidence.map((item) => (
                  <tr key={item.id}>
                    <td>{item.evidenceRef}</td>
                    <td>{item.maker ?? copy.customerNone}</td>
                    <td>{item.status === 'VERIFIED' ? copy.customerEvidenceVerified :
                      item.status === 'REJECTED' ? copy.customerReviewRejected : copy.customerReviewPending}</td>
                    <td>
                      <details>
                        <summary>{copy.customerReviewEvidence}</summary>
                        <dl className="workspace-kv-list">
                          <div><dt>{copy.customerEvidenceRequest}</dt><dd><code>{item.id}</code></dd></div>
                          <div><dt>{copy.customerCommandLabel}</dt><dd>{item.targetKind}</dd></div>
                          <div><dt>{copy.fileChecksum}</dt><dd><code>{item.evidenceHash}</code></dd></div>
                          <div><dt>{copy.remarksLabel}</dt><dd>{item.reason}</dd></div>
                          {Object.entries(item.ruleOutcomes).map(([rule, outcome]) => (
                            <div key={rule}>
                              <dt>{(copy.customerPolicyRuleNames as Record<string, string>)[rule]}</dt>
                              <dd>{outcome === 'PASS' ? copy.customerRulePass : outcome === 'FAIL' ? copy.customerRuleFail : copy.customerRuleUnresolved}</dd>
                            </div>
                          ))}
                        </dl>
                        {item.canVerify && (
                          <form className="workspace-inline-form" onSubmit={(event) => {
                            event.preventDefault();
                            const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
                            const review = submitter?.value;
                            if (review !== 'VERIFIED' && review !== 'REJECTED') return;
                            void sendGovernanceCommand({
                              command: 'verifyPolicyEvidence', evidenceId: item.id, review,
                              notes: String(new FormData(event.currentTarget).get('notes') ?? ''),
                            });
                          }}>
                            <input name="notes" aria-label={copy.remarksLabel} className="form-control" required minLength={8} maxLength={500} />
                            <button type="submit" value="VERIFIED" className="btn btn-primary" disabled={busy || !ready}>{copy.customerEvidenceVerify}</button>
                            <button type="submit" value="REJECTED" className="btn btn-secondary" disabled={busy || !ready}>{copy.rejectButton}</button>
                          </form>
                        )}
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'policies' && (
      <section className="card workspace-panel" aria-labelledby="customer-policy-decisions-title">
        <div className="card-header">
          <h2 id="customer-policy-decisions-title">{copy.customerPolicyDecisionsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.customerDecisionIdLabel}</th>
                <th>{copy.customerCommandLabel}</th>
                <th>{copy.customerSubjectRefLabel}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerEvidenceRefLabel}</th>
                <th>{copy.opsValueDate}</th>
              </tr>
            </thead>
            <tbody>
              {data.policyDecisions.length === 0 ? (
                <tr><td colSpan={6}>{copy.customerNoPolicyDecisions}</td></tr>
              ) : data.policyDecisions.map((dec) => (
                <tr key={dec.id}>
                  <td><code>{dec.id}</code></td>
                  <td>{dec.command}</td>
                  <td><code>{dec.subjectRef.slice(0, 18)}</code></td>
                  <td>
                    <span className={`badge ${dec.status === 'ALLOW' ? 'badge-approved' : 'badge-pending'}`}>
                      {dec.status === 'ALLOW' ? copy.customerEvidenceVerified : dec.status === 'DENY' ? copy.customerRuleFail : copy.customerRuleUnresolved}
                      {dec.consumed ? ` · ${copy.customerConsumedTag}` : ''}
                    </span>
                  </td>
                  <td>{dec.factsRef ?? '-'}</td>
                  <td>{dec.evaluatedAt.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {activeTab === 'statutory' && (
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
                <tr><td colSpan={reviewerRole === 'checker' ? 6 : 5}>{copy.customerNoStatutoryInputs}</td></tr>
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
                              if (item.evidenceHash) {
                                void sendGovernanceCommand({
                                  command: 'approveStatutoryInput',
                                  statutoryInputId: item.id,
                                  evidenceHash: item.evidenceHash,
                                });
                              }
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
      )}

      {activeTab === 'reports' && (
      <section className="card workspace-panel" aria-labelledby="customer-report-catalogue-title">
        <div className="card-header">
          <h2 id="customer-report-catalogue-title">{copy.reportCatalogue}</h2>
          <label className="workspace-preference">
            <span>{copy.forecastAsOf}</span>
            <input
              type="date"
              className="form-control"
              value={reportAsOf}
              max={businessDate}
              onChange={(e) => setReportAsOf(e.target.value)}
            />
          </label>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.reportCode}</th>
                <th>{copy.reportBasis}</th>
                <th>{copy.reportScope}</th>
                <th>{copy.reportSignoff}</th>
                <th>{copy.customerActionsLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.reportCatalogue.map((rep) => {
                const params = new URLSearchParams({
                  report: rep.code,
                  asOf: reportAsOf || businessDate,
                  branchId: activeBranchId,
                });
                return (
                  <tr key={rep.code}>
                    <td>
                      {rep.code === 'LOAN_OUTSTANDING_AND_OVERDUE' ? copy.customerReportPostedPrincipal : rep.code}
                      {rep.currentOnly && <div className="workspace-cell-secondary">{copy.customerReportCurrentRegister}</div>}
                    </td>
                    <td>{rep.basis}</td>
                    <td>{rep.scope}</td>
                    <td>{rep.requiresCaCsSignoff ? copy.customerStatusActive : copy.customerNone}</td>
                    <td>
                      {!rep.canDownload ? copy.customerReportAccessRequired
                        : rep.currentOnly && reportAsOf && reportAsOf !== businessDate ? copy.customerReportCurrentRegister : <a
                        className="btn btn-secondary"
                        href={`${NIDHI_CUSTOMER_GOVERNANCE_API_PATH}?${params}`}
                      >
                        {copy.customerDownloadCsvBtn}
                      </a>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      )}
      {activeTab === 'reports' && (
        <CustomerRecoveryReportsPanel
          copy={copy}
          reviewerRole={reviewerRole}
          ready={ready}
          businessDate={businessDate}
          activeBranchId={activeBranchId}
          recoveryAndExports={data.recoveryAndExports}
          sendGovernanceCommand={sendGovernanceCommand}
        />
      )}
      {activeTab === 'governanceOps' && data.governanceOps && (
        <CustomerGovernanceOpsPanel
          copy={copy}
          reviewerRole={reviewerRole}
          ready={ready}
          activeBranchId={activeBranchId}
          governanceOps={data.governanceOps}
          sendGovernanceCommand={sendGovernanceCommand}
        />
      )}
    </div>
  );
}
