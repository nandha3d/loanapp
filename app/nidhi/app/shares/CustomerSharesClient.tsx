'use client';

import { useMemo, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import CustomerPolicyDecisionPanel from '@/components/nidhi/CustomerPolicyDecisionPanel';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_SHARES_API_PATH } from '@/lib/nidhi/edition';

const subscribeToHydration = () => () => {};

type SharesData = {
  shareTerms: {
    id: string;
    nominalValue: string;
    minimumFdShares: number;
    minimumRdShares: number;
    minimumAge: number;
  } | null;
  pendingShareTerms: {
    id: string;
    policyVersionId: string;
    nominalValue: string;
    minimumFdShares: number;
    minimumRdShares: number;
    minimumAge: number;
  }[];
  activePolicyVersionId: string | null;
  policyDecisions: {
    id: string;
    command: string;
    subjectRef: string;
    status: string;
    consumed: boolean;
    evaluatedAt: string;
  }[];
  bankLines: {
    id: string;
    postingDate: string;
    reference: string;
    description: string;
    direction: 'CREDIT' | 'DEBIT';
    amount: string;
    bankLabel: string;
  }[];
  approvedMembers: { id: string; memberNumber: string; name: string; customerCode: string }[];
  applications: {
    id: string;
    memberProfileId: string;
    memberNumber: string;
    memberName: string;
    shareClass: string;
    shareCount: number;
    nominalValue: string;
    totalAmount: string;
    funded: boolean;
    allotment: { id: string; certificateNo: string; range: string; date: string } | null;
    createdAt: string;
  }[];
  certificates: {
    id: string;
    allotmentId: string;
    serialNumber: string;
    range: string;
    shareCount: number;
    status: string;
    issuedAt: string;
  }[];
  transfers: {
    id: string;
    requestKey: string;
    shares: number;
    status: string;
    reason: string;
    createdAt: string;
  }[];
  dividends: {
    id: string;
    fyCode: string;
    resolutionRef: string;
    eligibleShares: number;
    dividendRatePct: string;
    totalGross: string;
    status: string;
    recordDate: string;
  }[];
  exits: {
    id: string;
    requestKey: string;
    exitType: string;
    status: string;
    blockerReason: string | null;
    createdAt: string;
  }[];
};

type CertificatePreview = {
  id: string;
  serialNumber: string;
  distinctiveFrom: number;
  distinctiveTo: number;
  shareCount: number;
  templateVersion: string;
  artifactHash: string;
  status: string;
  issuedAt: string;
  memberNumber: string;
  memberName: string;
  customerCode: string;
};

export default function CustomerSharesClient({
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
  data: SharesData;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(subscribeToHydration, () => true, () => false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ error: boolean; message: string }>();
  const [certPreview, setCertPreview] = useState<CertificatePreview | null>(null);
  const [decisionKind, setDecisionKind] = useState<
    'approveShareTerms' | 'shareSubscription' | 'shareAllotment' | 'transferShares' | 'declareDividend'
  >('shareSubscription');
  const [selectedTermsId, setSelectedTermsId] = useState(data.pendingShareTerms[0]?.id ?? '');
  const [selectedAppId, setSelectedAppId] = useState(data.applications[0]?.id ?? '');
  const [decisionDate, setDecisionDate] = useState(businessDate);
  const [resolutionHash, setResolutionHash] = useState('e'.repeat(64));
  const [transferKey, setTransferKey] = useState('xfer-01');
  const [transferFromId, setTransferFromId] = useState(data.approvedMembers[0]?.id ?? '');
  const [transferToId, setTransferToId] = useState(data.approvedMembers[1]?.id ?? '');
  const [transferShares, setTransferShares] = useState('1');
  const [transferReason, setTransferReason] = useState('Approved share transfer');
  const [divPhase, setDivPhase] = useState<'terms' | 'posting'>('terms');
  const [divFyCode, setDivFyCode] = useState('FY2026-27');
  const [divResolutionRef, setDivResolutionRef] = useState('div-res-01');
  const [divRecordDate, setDivRecordDate] = useState(businessDate);
  const [divProfit, setDivProfit] = useState('100000.00');
  const [divRatePct, setDivRatePct] = useState('5.00');
  const [divCapPct, setDivCapPct] = useState('25.00');
  const [divFaceValue, setDivFaceValue] = useState(data.shareTerms?.nominalValue ?? '10.00');
  const [divEvidenceHash, setDivEvidenceHash] = useState('f'.repeat(64));

  const numbers = new Intl.NumberFormat(language);
  const activeDecisions = useMemo(
    () => data.policyDecisions.filter((d) => !d.consumed && d.status === 'ALLOW'),
    [data.policyDecisions],
  );
  const creditBankLines = useMemo(
    () => data.bankLines.filter((l) => l.direction === 'CREDIT'),
    [data.bankLines],
  );

  async function sendShareCommand(payload: Record<string, unknown>, resetForm?: HTMLFormElement) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(NIDHI_CUSTOMER_SHARES_API_PATH, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-branch-id': activeBranchId,
        },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setNotice({ error: false, message: copy.dividendSaved });
      resetForm?.reset();
      router.refresh();
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function openCertificatePreview(certificateId: string) {
    setBusy(true);
    setNotice(undefined);
    try {
      const res = await fetch(`${NIDHI_CUSTOMER_SHARES_API_PATH}?certificateId=${encodeURIComponent(certificateId)}`, {
        headers: { 'x-branch-id': activeBranchId },
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || copy.readError);
      setCertPreview(json.data as CertificatePreview);
    } catch (err) {
      setNotice({ error: true, message: err instanceof Error ? err.message : copy.readError });
    } finally {
      setBusy(false);
    }
  }

  async function submitFormCommand(
    event: FormEvent<HTMLFormElement>,
    buildPayload: (fd: FormData) => Record<string, unknown>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    await sendShareCommand(buildPayload(new FormData(form)), form);
  }

  return (
    <div className="workspace-stack">
      {notice && (
        <p className={notice.error ? 'workspace-alert workspace-alert--error' : 'workspace-alert workspace-alert--ok'} role="status">
          {notice.message}
        </p>
      )}

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-request-shares-title">
          <div className="card-header">
            <h2 id="customer-request-shares-title">{copy.customerRequestSharesTitle}</h2>
            {data.shareTerms && (
              <span className="badge badge-pending">
                {copy.customerShareNominalValue}: {data.shareTerms.nominalValue}
              </span>
            )}
          </div>
          {reviewerRole === 'maker' ? (
            data.approvedMembers.length === 0 ? (
              <p className="workspace-muted">{copy.noMembers}</p>
            ) : (
              <form
                className="workspace-form-grid"
                onSubmit={(e) =>
                  void submitFormCommand(e, (fd) => ({
                    command: 'requestShares',
                    memberId: String(fd.get('memberId') ?? ''),
                    shareCount: Number(fd.get('shareCount') ?? 0),
                    idempotencyKey: String(fd.get('idempotencyKey') ?? '').trim(),
                  }))
                }
              >
                <label className="workspace-field">
                  <span>{copy.members}</span>
                  <select name="memberId" className="form-control" required defaultValue="">
                    <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                    {data.approvedMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.memberNumber} &middot; {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="workspace-field">
                  <span>{copy.customerShareCountLabel}</span>
                  <input name="shareCount" type="number" min={1} step={1} className="form-control" required />
                </label>
                <label className="workspace-field workspace-field--full">
                  <span>{copy.opsRequestRef}</span>
                  <input name="idempotencyKey" className="form-control" required minLength={4} maxLength={64} />
                </label>
                <div className="workspace-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                    {copy.customerRequestSharesBtn}
                  </button>
                </div>
              </form>
            )
          ) : (
            <p className="workspace-muted">{copy.customerMakerRequiredNote}</p>
          )}
        </section>

        {reviewerRole === 'maker' && (
          <section className="card workspace-panel" aria-labelledby="customer-shares-policy-decision-title">
            <div className="card-header">
              <h2 id="customer-shares-policy-decision-title">{copy.customerPolicyDecisionSection}</h2>
            </div>
            <div className="workspace-form-grid">
              <label className="workspace-field">
                <span>{copy.customerCommandLabel}</span>
                <select
                  name="shareDecisionKind"
                  className="form-control"
                  value={decisionKind}
                  onChange={(e) =>
                    setDecisionKind(
                      e.target.value as
                        | 'approveShareTerms'
                        | 'shareSubscription'
                        | 'shareAllotment'
                        | 'transferShares'
                        | 'declareDividend',
                    )
                  }
                >
                  <option value="approveShareTerms">approveShareTerms</option>
                  <option value="shareSubscription">shareSubscription</option>
                  <option value="shareAllotment">shareAllotment</option>
                  <option value="transferShares">transferShares</option>
                  <option value="declareDividend">declareDividend</option>
                </select>
              </label>
              {decisionKind === 'approveShareTerms' && (
                <label className="workspace-field">
                  <span>{copy.customerShareTermsTitle}</span>
                  <select
                    name="selectedTermsId"
                    className="form-control"
                    value={selectedTermsId}
                    onChange={(e) => setSelectedTermsId(e.target.value)}
                  >
                    <option value="">{copy.customerNone}</option>
                    {data.pendingShareTerms.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id.slice(0, 12)} ({t.nominalValue})
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(decisionKind === 'shareSubscription' || decisionKind === 'shareAllotment') && (
                <>
                  <label className="workspace-field">
                    <span>{copy.customerShareApplicationsTitle}</span>
                    <select
                      name="selectedAppId"
                      className="form-control"
                      value={selectedAppId}
                      onChange={(e) => setSelectedAppId(e.target.value)}
                    >
                      <option value="">{copy.customerNone}</option>
                      {data.applications.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.memberNumber} ({a.shareCount} / {a.totalAmount})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsValueDate}</span>
                    <input
                      name="shareDecisionDate"
                      type="date"
                      className="form-control"
                      value={decisionDate}
                      onChange={(e) => setDecisionDate(e.target.value)}
                    />
                  </label>
                  {decisionKind === 'shareAllotment' && (
                    <label className="workspace-field workspace-field--full">
                      <span>{copy.customerResolutionHashLabel}</span>
                      <input
                        name="shareResolutionHash"
                        className="form-control"
                        value={resolutionHash}
                        onChange={(e) => setResolutionHash(e.target.value)}
                      />
                    </label>
                  )}
                </>
              )}
              {decisionKind === 'transferShares' && (
                <>
                  <label className="workspace-field">
                    <span>{copy.opsRequestRef}</span>
                    <input name="xferKey" className="form-control" value={transferKey} onChange={(e) => setTransferKey(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerFromMemberLabel}</span>
                    <select name="xferFrom" className="form-control" value={transferFromId} onChange={(e) => setTransferFromId(e.target.value)}>
                      {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerToMemberLabel}</span>
                    <select name="xferTo" className="form-control" value={transferToId} onChange={(e) => setTransferToId(e.target.value)}>
                      {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerShareCountLabel}</span>
                    <input name="xferShares" type="number" min={1} className="form-control" value={transferShares} onChange={(e) => setTransferShares(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.remarksLabel}</span>
                    <input name="xferReason" className="form-control" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
                  </label>
                </>
              )}
              {decisionKind === 'declareDividend' && (
                <>
                  <label className="workspace-field">
                    <span>{copy.customerPhaseLabel}</span>
                    <select name="divPhase" className="form-control" value={divPhase} onChange={(e) => setDivPhase(e.target.value as 'terms' | 'posting')}>
                      <option value="terms">terms</option>
                      <option value="posting">posting</option>
                    </select>
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerFyCodeLabel}</span>
                    <input name="divFyCode" className="form-control" value={divFyCode} onChange={(e) => setDivFyCode(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsRequestRef}</span>
                    <input name="divResolutionRef" className="form-control" value={divResolutionRef} onChange={(e) => setDivResolutionRef(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.opsValueDate}</span>
                    <input name="divRecordDate" type="date" className="form-control" value={divRecordDate} onChange={(e) => setDivRecordDate(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerDistributableProfitLabel}</span>
                    <input name="divProfit" className="form-control" value={divProfit} onChange={(e) => setDivProfit(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerDividendRatePctLabel}</span>
                    <input name="divRatePct" className="form-control" value={divRatePct} onChange={(e) => setDivRatePct(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerStatutoryCapPctLabel}</span>
                    <input name="divCapPct" className="form-control" value={divCapPct} onChange={(e) => setDivCapPct(e.target.value)} />
                  </label>
                  <label className="workspace-field">
                    <span>{copy.customerShareNominalValue}</span>
                    <input name="divFaceValue" className="form-control" value={divFaceValue} onChange={(e) => setDivFaceValue(e.target.value)} />
                  </label>
                  <label className="workspace-field workspace-field--full">
                    <span>{copy.approvalHash}</span>
                    <input name="divEvidenceHash" className="form-control" value={divEvidenceHash} onChange={(e) => setDivEvidenceHash(e.target.value)} />
                  </label>
                </>
              )}
            </div>
            <div className="workspace-subtable">
              <CustomerPolicyDecisionPanel
                key={decisionKind}
                copy={copy}
                activeBranchId={activeBranchId}
                reviewerRole={reviewerRole}
                title={copy.customerRecordDecisionBtn}
                targetKind={decisionKind}
                rules={
                  decisionKind === 'declareDividend'
                    ? ['N12', 'N13']
                    : ['N02', 'N03']
                }
                buildTarget={() => {
                  if (decisionKind === 'approveShareTerms') {
                    return selectedTermsId ? { termsId: selectedTermsId } : null;
                  }
                  if (decisionKind === 'shareSubscription') {
                    return selectedAppId ? { applicationId: selectedAppId, businessDate: decisionDate } : null;
                  }
                  if (decisionKind === 'shareAllotment') {
                    return selectedAppId
                      ? { applicationId: selectedAppId, businessDate: decisionDate, resolutionHash: resolutionHash.trim() }
                      : null;
                  }
                  if (decisionKind === 'transferShares') {
                    return transferFromId && transferToId
                      ? {
                          requestKey: transferKey.trim(),
                          fromMemberId: transferFromId,
                          toMemberId: transferToId,
                          shares: Number(transferShares),
                          reason: transferReason.trim(),
                        }
                      : null;
                  }
                  return {
                    phase: divPhase,
                    fyCode: divFyCode.trim(),
                    resolutionRef: divResolutionRef.trim(),
                    recordDate: divRecordDate,
                    businessDate: decisionDate,
                    distributableProfit: divProfit.trim(),
                    dividendRatePct: divRatePct.trim(),
                    statutoryCapPct: divCapPct.trim(),
                    faceValue: divFaceValue.trim(),
                    evidenceHash: divEvidenceHash.trim(),
                  };
                }}
                onRecorded={() => router.refresh()}
              />
            </div>
          </section>
        )}
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-share-terms-title">
        <div className="card-header">
          <h2 id="customer-share-terms-title">{copy.customerShareTermsTitle}</h2>
        </div>
        {reviewerRole === 'maker' && data.activePolicyVersionId && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) =>
              void submitFormCommand(e, (fd) => ({
                command: 'proposeShareTerms',
                policyVersionId: String(fd.get('policyVersionId') ?? ''),
                nominalValue: String(fd.get('nominalValue') ?? '10.00').trim(),
                minimumFdShares: Number(fd.get('minimumFdShares') ?? 1),
                minimumRdShares: Number(fd.get('minimumRdShares') ?? 1),
                minimumAge: Number(fd.get('minimumAge') ?? 18),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              }))
            }
          >
            <input type="hidden" name="policyVersionId" value={data.activePolicyVersionId} />
            <label className="workspace-field">
              <span>{copy.customerShareNominalValue}</span>
              <input name="nominalValue" className="form-control" defaultValue="10.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerMinFdShares}</span>
              <input name="minimumFdShares" type="number" min={1} className="form-control" defaultValue={1} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerMinRdShares}</span>
              <input name="minimumRdShares" type="number" min={1} className="form-control" defaultValue={1} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerMinAgeLabel}</span>
              <input name="minimumAge" type="number" min={18} max={120} className="form-control" defaultValue={18} required />
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" defaultValue={'a'.repeat(64)} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                {copy.customerProposeShareTermsBtn}
              </button>
            </div>
          </form>
        )}
        {reviewerRole === 'checker' && data.pendingShareTerms.length > 0 && (
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerShareNominalValue}</th>
                  <th>{copy.customerMinFdShares}</th>
                  <th>{copy.customerMinRdShares}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.pendingShareTerms.map((term) => (
                  <tr key={term.id}>
                    <td>{term.nominalValue}</td>
                    <td>{term.minimumFdShares}</td>
                    <td>{term.minimumRdShares}</td>
                    <td>
                      <form
                        className="workspace-inline-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const decisionId = String(new FormData(e.currentTarget).get('decisionId') ?? '');
                          void sendShareCommand({ command: 'approveShareTerms', termsId: term.id, decisionId });
                        }}
                      >
                        <select name="decisionId" className="form-control" required defaultValue="">
                          <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                          {activeDecisions.filter((d) => d.command === 'approveShareTerms' && d.subjectRef === term.id).map((d) => (
                            <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                          ))}
                        </select>
                        <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                          {copy.approveButton}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card workspace-panel" aria-labelledby="customer-share-applications-title">
        <div className="card-header">
          <h2 id="customer-share-applications-title">{copy.customerShareApplicationsTitle}</h2>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.memberNumber}</th>
                <th>{copy.customerShareCountLabel}</th>
                <th>{copy.netPayable}</th>
                <th>{copy.statusLabel}</th>
                <th>{copy.customerCertificateLabel}</th>
                {reviewerRole === 'checker' && <th>{copy.customerActionsLabel}</th>}
              </tr>
            </thead>
            <tbody>
              {data.applications.length === 0 ? (
                <tr><td colSpan={reviewerRole === 'checker' ? 6 : 5}>{copy.noShareLifecycle}</td></tr>
              ) : data.applications.map((app) => {
                const subDecisions = activeDecisions.filter((d) => d.command === 'allotShares' && d.subjectRef === app.memberProfileId.toLowerCase());
                return (
                  <tr key={app.id}>
                    <td>{app.memberNumber} &middot; {app.memberName}</td>
                    <td>{numbers.format(app.shareCount)}</td>
                    <td>{app.totalAmount}</td>
                    <td>
                      <span className={`badge ${app.allotment ? 'badge-approved' : 'badge-pending'}`}>
                        {app.allotment ? copy.policyApproved : app.funded ? copy.fundingPending : copy.policyPending}
                      </span>
                    </td>
                    <td>{app.allotment ? `${app.allotment.certificateNo} (${app.allotment.range})` : '-'}</td>
                    {reviewerRole === 'checker' && (
                      <td>
                        {!app.funded && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendShareCommand({
                                command: 'postShareSubscription',
                                applicationId: app.id,
                                businessDate: String(fd.get('businessDate') ?? businessDate),
                                decisionId: String(fd.get('decisionId') ?? ''),
                                settlementLineId: String(fd.get('settlementLineId') ?? ''),
                              });
                            }}
                          >
                            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {subDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <select name="settlementLineId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerBankLineLabel}</option>
                              {creditBankLines.map((l) => (
                                <option key={l.id} value={l.id}>{l.reference || l.id.slice(0, 10)} ({l.amount})</option>
                              ))}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                              {copy.customerPostSubscriptionBtn}
                            </button>
                          </form>
                        )}
                        {app.funded && !app.allotment && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendShareCommand({
                                command: 'allotShares',
                                applicationId: app.id,
                                businessDate: String(fd.get('businessDate') ?? businessDate),
                                resolutionHash: String(fd.get('resolutionHash') ?? '').trim(),
                                decisionId: String(fd.get('decisionId') ?? ''),
                              });
                            }}
                          >
                            <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
                            <input name="resolutionHash" className="form-control" defaultValue={'e'.repeat(64)} required />
                            <select name="decisionId" className="form-control" required defaultValue="">
                              <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                              {subDecisions.map((d) => <option key={d.id} value={d.id}>{d.id.slice(0, 12)}</option>)}
                            </select>
                            <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                              {copy.customerAllotSharesBtn}
                            </button>
                          </form>
                        )}
                        {app.allotment && (
                          <form
                            className="workspace-inline-form"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const fd = new FormData(e.currentTarget);
                              void sendShareCommand({
                                command: 'issueShareCertificate',
                                allotmentId: app.allotment!.id,
                                serialNumber: String(fd.get('serialNumber') ?? '').trim(),
                                templateVersion: 'v1',
                              });
                            }}
                          >
                            <input name="serialNumber" className="form-control" defaultValue={`CERT-${app.allotment.certificateNo}`} required />
                            <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                              {copy.customerIssueCertificateBtn}
                            </button>
                          </form>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="workspace-grid-2">
        <section className="card workspace-panel" aria-labelledby="customer-share-certs-title">
          <div className="card-header">
            <h2 id="customer-share-certs-title">{copy.customerCertificateLabel}</h2>
          </div>
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.customerCertificateLabel}</th>
                  <th>{copy.customerShareCountLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.certificates.length === 0 ? (
                  <tr><td colSpan={4}>{copy.noShareLifecycle}</td></tr>
                ) : data.certificates.map((cert) => (
                  <tr key={cert.id}>
                    <td>{cert.serialNumber} ({cert.range})</td>
                    <td>{numbers.format(cert.shareCount)}</td>
                    <td>{cert.status}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={busy || !ready}
                        onClick={() => void openCertificatePreview(cert.id)}
                      >
                        {copy.customerViewDetailBtn}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {certPreview && (
            <div className="workspace-subtable">
              <dl className="workspace-kv-list">
                <div><dt>{copy.customerCertificateLabel}</dt><dd>{certPreview.serialNumber}</dd></div>
                <div><dt>{copy.memberNumber}</dt><dd>{certPreview.memberNumber} &middot; {certPreview.memberName}</dd></div>
                <div><dt>{copy.customerShareCountLabel}</dt><dd>{certPreview.shareCount} ({certPreview.distinctiveFrom}-{certPreview.distinctiveTo})</dd></div>
                <div><dt>{copy.fileChecksum}</dt><dd><code>{certPreview.artifactHash}</code></dd></div>
              </dl>
            </div>
          )}
        </section>

        <section className="card workspace-panel" aria-labelledby="customer-share-transfer-title">
          <div className="card-header">
            <h2 id="customer-share-transfer-title">{copy.customerShareTransferTitle}</h2>
          </div>
          {reviewerRole === 'checker' && (
            <form
              className="workspace-form-grid"
              onSubmit={(e) =>
                void submitFormCommand(e, (fd) => ({
                  command: 'executeShareTransfer',
                  requestKey: String(fd.get('requestKey') ?? '').trim(),
                  fromMemberId: String(fd.get('fromMemberId') ?? ''),
                  toMemberId: String(fd.get('toMemberId') ?? ''),
                  shares: Number(fd.get('shares') ?? 1),
                  reason: String(fd.get('reason') ?? '').trim(),
                  decisionId: String(fd.get('decisionId') ?? ''),
                }))
              }
            >
              <label className="workspace-field">
                <span>{copy.opsRequestRef}</span>
                <input name="requestKey" className="form-control" defaultValue="xfer-01" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerFromMemberLabel}</span>
                <select name="fromMemberId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerToMemberLabel}</span>
                <select name="toMemberId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerSelectMemberLabel}</option>
                  {data.approvedMembers.map((m) => <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>)}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.customerShareCountLabel}</span>
                <input name="shares" type="number" min={1} className="form-control" defaultValue={1} required />
              </label>
              <label className="workspace-field">
                <span>{copy.remarksLabel}</span>
                <input name="reason" className="form-control" defaultValue="Approved share transfer" required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerDecisionIdLabel}</span>
                <select name="decisionId" className="form-control" required defaultValue="">
                  <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                  {activeDecisions.filter((d) => d.command === 'transferShares').map((d) => (
                    <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                  ))}
                </select>
              </label>
              <div className="workspace-form-actions">
                <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                  {copy.customerExecuteTransferBtn}
                </button>
              </div>
            </form>
          )}
          <div className="table-container workspace-subtable">
            <table className="table">
              <thead>
                <tr>
                  <th>{copy.opsRequestRef}</th>
                  <th>{copy.customerShareCountLabel}</th>
                  <th>{copy.statusLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.transfers.length === 0 ? (
                  <tr><td colSpan={3}>{copy.noShareLifecycle}</td></tr>
                ) : data.transfers.map((t) => (
                  <tr key={t.id}>
                    <td>{t.requestKey}</td>
                    <td>{t.shares}</td>
                    <td>{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card workspace-panel" aria-labelledby="customer-dividend-list-title">
        <div className="card-header">
          <h2 id="customer-dividend-list-title">{copy.dividendPayments}</h2>
        </div>
        {reviewerRole === 'checker' && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) =>
              void submitFormCommand(e, (fd) => ({
                command: 'declareDividend',
                fyCode: String(fd.get('fyCode') ?? '').trim(),
                resolutionRef: String(fd.get('resolutionRef') ?? '').trim(),
                recordDate: String(fd.get('recordDate') ?? businessDate),
                businessDate: String(fd.get('businessDate') ?? businessDate),
                distributableProfit: String(fd.get('distributableProfit') ?? '').trim(),
                dividendRatePct: String(fd.get('dividendRatePct') ?? '').trim(),
                statutoryCapPct: String(fd.get('statutoryCapPct') ?? '').trim(),
                faceValue: String(fd.get('faceValue') ?? '').trim(),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
                termsDecisionId: String(fd.get('termsDecisionId') ?? ''),
                decisionId: String(fd.get('decisionId') ?? ''),
              }))
            }
          >
            <label className="workspace-field">
              <span>{copy.customerFyCodeLabel}</span>
              <input name="fyCode" className="form-control" defaultValue="FY2026-27" required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsRequestRef}</span>
              <input name="resolutionRef" className="form-control" defaultValue="div-res-01" required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="recordDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerDistributableProfitLabel}</span>
              <input name="distributableProfit" className="form-control" defaultValue="100000.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerDividendRatePctLabel}</span>
              <input name="dividendRatePct" className="form-control" defaultValue="5.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerStatutoryCapPctLabel}</span>
              <input name="statutoryCapPct" className="form-control" defaultValue="25.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerShareNominalValue}</span>
              <input name="faceValue" className="form-control" defaultValue={data.shareTerms?.nominalValue ?? '10.00'} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerTermsDecisionLabel}</span>
              <select name="termsDecisionId" className="form-control" required defaultValue="">
                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                {activeDecisions.filter((d) => d.command === 'payDividend').map((d) => (
                  <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerPostingDecisionLabel}</span>
              <select name="decisionId" className="form-control" required defaultValue="">
                <option value="" disabled>{copy.customerDecisionIdLabel}</option>
                {activeDecisions.filter((d) => d.command === 'payDividend').map((d) => (
                  <option key={d.id} value={d.id}>{d.id.slice(0, 14)}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" defaultValue={'f'.repeat(64)} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || !ready}>
                {copy.customerDeclareDividendBtn}
              </button>
            </div>
          </form>
        )}
        {reviewerRole === 'maker' && data.dividends.length > 0 && (
          <form
            className="workspace-form-grid workspace-subtable"
            onSubmit={(e) =>
              void submitFormCommand(e, (fd) => ({
                command: 'prepareDividendBatch',
                declarationId: String(fd.get('declarationId') ?? ''),
                memberProfileId: String(fd.get('memberProfileId') ?? ''),
                batchKey: String(fd.get('batchKey') ?? '').trim(),
                businessDate: String(fd.get('businessDate') ?? businessDate),
                taxAmount: String(fd.get('taxAmount') ?? '0.00').trim(),
                evidenceHash: String(fd.get('evidenceHash') ?? '').trim(),
              }))
            }
          >
            <label className="workspace-field">
              <span>{copy.dividendEntitlement}</span>
              <select name="declarationId" className="form-control" required defaultValue={data.dividends[0]?.id ?? ''}>
                {data.dividends.map((div) => (
                  <option key={div.id} value={div.id}>{div.fyCode} &middot; {div.resolutionRef}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.memberNumber}</span>
              <select name="memberProfileId" className="form-control" required defaultValue={data.approvedMembers[0]?.id ?? ''}>
                {data.approvedMembers.map((m) => (
                  <option key={m.id} value={m.id}>{m.memberNumber} &middot; {m.name}</option>
                ))}
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.opsRequestRef}</span>
              <input name="batchKey" className="form-control" defaultValue="div-batch-01" required />
            </label>
            <label className="workspace-field">
              <span>{copy.opsValueDate}</span>
              <input name="businessDate" type="date" className="form-control" defaultValue={businessDate} required />
            </label>
            <label className="workspace-field">
              <span>{copy.customerTaxAmountLabel}</span>
              <input name="taxAmount" className="form-control" defaultValue="0.00" required />
            </label>
            <label className="workspace-field">
              <span>{copy.approvalHash}</span>
              <input name="evidenceHash" className="form-control" defaultValue={'f'.repeat(64)} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-secondary" disabled={busy || !ready}>
                {copy.customerPrepareDividendBatchBtn}
              </button>
            </div>
          </form>
        )}
        <div className="table-container workspace-subtable">
          <table className="table">
            <thead>
              <tr>
                <th>{copy.dividendEntitlement}</th>
                <th>{copy.dividendGross}</th>
                <th>{copy.statusLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.dividends.length === 0 ? (
                <tr><td colSpan={3}>{copy.dividendNoEntitlements}</td></tr>
              ) : data.dividends.map((div) => (
                <tr key={div.id}>
                  <td>{div.fyCode} &middot; {div.resolutionRef}</td>
                  <td>{div.totalGross}</td>
                  <td>{div.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
