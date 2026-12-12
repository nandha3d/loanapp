'use client';

import { useState, type FormEvent } from 'react';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import type { en } from '@/i18n/en';
import { NIDHI_CUSTOMER_REGULATORY_API_PATH } from '@/lib/nidhi/edition';

export type ApplicabilityProfileItem = {
  id: string;
  revision: number;
  legalName: string;
  incorporationDate: string;
  cohort: string;
  declarationStatus: string;
  gazetteReference: string | null;
  commencementVerified: boolean;
  fitAndProperVerified: boolean;
  operatingStatus: string;
  registeredState: string;
  registeredDistrict: string;
  threeConsecutiveProfitYears: boolean;
  auditedDepositTotal: string | null;
  auditedStatementDate: string | null;
  auditedPaidUpCapital: string | null;
  auditedFreeReserves: string | null;
  accumulatedLosses: string | null;
  intangibleAssets: string | null;
  externalDepositRateCapPct: string | null;
  highestOfferedDepositRatePct: string | null;
  savingsBenchmarkRatePct: string | null;
  isSyntheticTraining: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
  approvedAt: string | null;
};

export default function CompanyApplicabilityPanel({
  copy,
  activeBranchId,
  reviewerRole,
  profiles,
  onMutated,
}: {
  copy: typeof en.nidhi;
  activeBranchId: string;
  reviewerRole: 'maker' | 'checker' | null;
  profiles: ApplicabilityProfileItem[];
  onMutated: () => void;
}) {
  const active = profiles.find((p) => Boolean(p.approvedAt)) ?? profiles[0] ?? null;
  const pending = profiles.find((p) => !p.approvedAt) ?? null;

  const [legalName, setLegalName] = useState(active?.legalName ?? 'Navodaya Nidhi Limited (Synthetic Sandbox)');
  const [incorporationDate, setIncorporationDate] = useState(active?.incorporationDate ?? '2017-06-15');
  const [declarationStatus, setDeclarationStatus] = useState<'DECLARED' | 'PENDING_DECLARATION' | 'REJECTED' | 'UNDECLARED' | 'DEEMED_REVIEW_REQUIRED'>(
    (active?.declarationStatus as 'DECLARED') ?? 'DECLARED',
  );
  const [gazetteReference, setGazetteReference] = useState(active?.gazetteReference ?? 'G.S.R. 258(E)');
  const [registeredState, setRegisteredState] = useState(active?.registeredState ?? 'Tamil Nadu');
  const [registeredDistrict, setRegisteredDistrict] = useState(active?.registeredDistrict ?? 'Chennai');
  const [auditedPaidUpCapital, setAuditedPaidUpCapital] = useState(active?.auditedPaidUpCapital ?? '1500000.00');
  const [auditedFreeReserves, setAuditedFreeReserves] = useState(active?.auditedFreeReserves ?? '3000000.00');
  const [auditedDepositTotal, setAuditedDepositTotal] = useState(active?.auditedDepositTotal ?? '45000000.00');
  const [externalRateCap, setExternalRateCap] = useState(active?.externalDepositRateCapPct ?? '12.50');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  const auditedNof =
    active?.auditedPaidUpCapital && active?.auditedFreeReserves
      ? (
          Number(active.auditedPaidUpCapital) +
          Number(active.auditedFreeReserves) -
          Number(active.accumulatedLosses ?? 0) -
          Number(active.intangibleAssets ?? 0)
        ).toFixed(2)
      : null;

  async function handlePropose(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'proposeApplicabilityProfile',
          legalName,
          incorporationDate,
          declarationStatus,
          gazetteReference,
          commencementVerified: true,
          fitAndProperVerified: true,
          operatingStatus: 'SANDBOX_ACTIVE',
          registeredState,
          registeredDistrict,
          threeConsecutiveProfitYears: true,
          auditedPaidUpCapital,
          auditedFreeReserves,
          auditedDepositTotal,
          auditedStatementDate: active?.auditedStatementDate ?? new Date().toISOString().slice(0, 10),
          externalDepositRateCapPct: externalRateCap,
          externalRateSourceRef: 'SRC-RBI-NBFC',
          highestOfferedDepositRatePct: active?.highestOfferedDepositRatePct ?? '10.00',
          savingsBenchmarkRatePct: active?.savingsBenchmarkRatePct ?? '3.50',
          isSyntheticTraining: true,
          effectiveFrom: incorporationDate,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setNotice({ tone: 'success', message: copy.wp29ApplicabilityProposedMsg });
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove(profileId: string) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({ command: 'approveApplicabilityProfile', profileId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || copy.approvalError);
      setNotice({ tone: 'success', message: copy.wp29ApplicabilityApprovedMsg });
      onMutated();
    } catch (err) {
      setNotice({ tone: 'danger', message: err instanceof Error ? err.message : copy.approvalError });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="workspace-stack" data-testid="wp29-company-applicability">
      <section className="card workspace-panel">
        <div className="card-header">
          <div>
            <h2>{copy.wp29ApplicabilityTitle}</h2>
            <p className="workspace-cell-secondary">{copy.wp29ApplicabilitySubtitle}</p>
          </div>
          <StatusBadge
            status={active?.approvedAt ? 'APPROVED' : 'PENDING'}
            label={active ? `${active.cohort} · Rev ${active.revision}` : copy.wp29NotConfiguredLabel}
          />
        </div>

        {notice && <InlineNotice tone={notice.tone} message={notice.message} />}

        {!active ? (
          <InlineNotice tone="warning" message={copy.wp29MissingApplicabilityNotice} />
        ) : (
          <dl className="workspace-kv-list">
            <div><dt>{copy.wp29LegalNameLabel}</dt><dd>{active.legalName}</dd></div>
            <div><dt>{copy.wp29CohortLabel}</dt><dd><strong>{active.cohort}</strong> ({active.incorporationDate})</dd></div>
            <div><dt>{copy.wp29DeclarationStatusLabel}</dt><dd>{active.declarationStatus} {active.gazetteReference ? `(${active.gazetteReference})` : ''}</dd></div>
            <div><dt>{copy.wp29OperatingStatusLabel}</dt><dd>{active.operatingStatus}</dd></div>
            <div><dt>{copy.wp29RegisteredLocationLabel}</dt><dd>{active.registeredDistrict}, {active.registeredState}</dd></div>
            <div><dt>{copy.wp29AuditedNofLabel}</dt><dd>{auditedNof ? `₹${auditedNof}` : copy.wp29NotCalculatedMissingInputs}</dd></div>
            <div><dt>{copy.wp29AuditedDepositsLabel}</dt><dd>{active.auditedDepositTotal ? `₹${active.auditedDepositTotal}` : copy.wp29NotCalculatedMissingInputs}</dd></div>
            <div><dt>{copy.wp29ExternalRateCapLabel}</dt><dd>{active.externalDepositRateCapPct ? `${active.externalDepositRateCapPct}%` : copy.wp29NotCalculatedMissingInputs}</dd></div>
          </dl>
        )}

        {pending && reviewerRole === 'checker' && (
          <div style={{ marginTop: '0.75rem' }}>
            <InlineNotice tone="info" message={`${copy.wp29PendingRevisionMsg} Rev ${pending.revision} (${pending.cohort})`} />
            <button type="button" className="btn btn-primary btn-sm" style={{ marginTop: '0.5rem' }} disabled={busy} onClick={() => void handleApprove(pending.id)}>
              {copy.wp29ApproveApplicabilityBtn}
            </button>
          </div>
        )}
      </section>

      {reviewerRole === 'maker' && (
        <section className="card workspace-panel">
          <div className="card-header">
            <h3>{copy.wp29ProposeApplicabilityTitle}</h3>
          </div>
          <form onSubmit={handlePropose} className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.wp29LegalNameLabel}</span>
              <input type="text" className="form-control" value={legalName} onChange={(e) => setLegalName(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29IncorpDateLabel}</span>
              <input type="date" className="form-control" value={incorporationDate} onChange={(e) => setIncorporationDate(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29DeclarationStatusLabel}</span>
              <select className="form-control" value={declarationStatus} onChange={(e) => setDeclarationStatus(e.target.value as typeof declarationStatus)}>
                <option value="DECLARED">DECLARED</option>
                <option value="PENDING_DECLARATION">PENDING_DECLARATION</option>
                <option value="UNDECLARED">UNDECLARED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.wp29GazetteRefLabel}</span>
              <input type="text" className="form-control" value={gazetteReference} onChange={(e) => setGazetteReference(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29RegisteredStateLabel}</span>
              <input type="text" className="form-control" value={registeredState} onChange={(e) => setRegisteredState(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29RegisteredDistrictLabel}</span>
              <input type="text" className="form-control" value={registeredDistrict} onChange={(e) => setRegisteredDistrict(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29PaidUpCapitalLabel}</span>
              <input type="text" className="form-control" value={auditedPaidUpCapital} onChange={(e) => setAuditedPaidUpCapital(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29FreeReservesLabel}</span>
              <input type="text" className="form-control" value={auditedFreeReserves} onChange={(e) => setAuditedFreeReserves(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29AuditedDepositsLabel}</span>
              <input type="text" className="form-control" value={auditedDepositTotal} onChange={(e) => setAuditedDepositTotal(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29ExternalRateCapLabel}</span>
              <input type="text" className="form-control" value={externalRateCap} onChange={(e) => setExternalRateCap(e.target.value)} required />
            </label>
            <div className="workspace-form-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {copy.wp29ProposeApplicabilityBtn}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
