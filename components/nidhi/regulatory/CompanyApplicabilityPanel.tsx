'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { InlineNotice, StatusBadge } from '@/components/nidhi/ui';
import EvidenceUploader, { type UploadedWorkflowArtifact } from '@/components/nidhi/workflow/EvidenceUploader';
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
  gazetteDate?: string | null;
  ndh4FilingRef?: string | null;
  ndh4FiledAt?: string | null;
  commencementFilingRef?: string | null;
  commencementVerified: boolean;
  fitAndProperVerified: boolean;
  operatingStatus: string;
  registeredState: string;
  registeredDistrict: string;
  threeConsecutiveProfitYears: boolean;
  fieldCollectionPermitted?: boolean;
  auditedDepositTotal: string | null;
  auditedStatementDate: string | null;
  auditedPaidUpCapital: string | null;
  auditedFreeReserves: string | null;
  accumulatedLosses: string | null;
  intangibleAssets: string | null;
  priorYearDividendPct?: string | null;
  externalDepositRateCapPct: string | null;
  externalRateSourceRef?: string | null;
  highestOfferedDepositRatePct: string | null;
  savingsBenchmarkRatePct: string | null;
  governanceRecordsJson?: unknown;
  evidenceArtifactIdsJson?: unknown;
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

  const govObj = active?.governanceRecordsJson && typeof active.governanceRecordsJson === 'object' && !Array.isArray(active.governanceRecordsJson)
    ? (active.governanceRecordsJson as Record<string, unknown>)
    : null;
  const initialWorkingDays = Array.isArray(govObj?.approvedWorkingDays)
    ? govObj.approvedWorkingDays.map(String).join(', ')
    : '';

  const [legalName, setLegalName] = useState(active?.legalName ?? '');
  const [incorporationDate, setIncorporationDate] = useState(active?.incorporationDate ?? '');
  const [declarationStatus, setDeclarationStatus] = useState<'DECLARED' | 'PENDING_DECLARATION' | 'REJECTED' | 'UNDECLARED' | 'DEEMED_REVIEW_REQUIRED'>(
    (active?.declarationStatus as 'DECLARED') ?? 'PENDING_DECLARATION',
  );
  const [gazetteReference, setGazetteReference] = useState(active?.gazetteReference ?? '');
  const [gazetteDate, setGazetteDate] = useState(active?.gazetteDate ?? '');
  const [ndh4FilingRef, setNdh4FilingRef] = useState(active?.ndh4FilingRef ?? '');
  const [ndh4FiledAt, setNdh4FiledAt] = useState(active?.ndh4FiledAt ?? '');
  const [commencementFilingRef, setCommencementFilingRef] = useState(active?.commencementFilingRef ?? '');
  const [operatingStatus, setOperatingStatus] = useState<'SANDBOX_ACTIVE' | 'RESTRICTED_SERVICING_ONLY' | 'SUSPENDED'>(
    (active?.operatingStatus as 'SANDBOX_ACTIVE') ?? 'RESTRICTED_SERVICING_ONLY',
  );
  const [registeredState, setRegisteredState] = useState(active?.registeredState ?? '');
  const [registeredDistrict, setRegisteredDistrict] = useState(active?.registeredDistrict ?? '');
  const [auditedPaidUpCapital, setAuditedPaidUpCapital] = useState(active?.auditedPaidUpCapital ?? '');
  const [auditedFreeReserves, setAuditedFreeReserves] = useState(active?.auditedFreeReserves ?? '');
  const [accumulatedLosses, setAccumulatedLosses] = useState(active?.accumulatedLosses ?? '0.00');
  const [intangibleAssets, setIntangibleAssets] = useState(active?.intangibleAssets ?? '0.00');
  const [auditedDepositTotal, setAuditedDepositTotal] = useState(active?.auditedDepositTotal ?? '');
  const [auditedStatementDate, setAuditedStatementDate] = useState(active?.auditedStatementDate ?? '');
  const [priorYearDividendPct, setPriorYearDividendPct] = useState(active?.priorYearDividendPct ?? '');
  const [externalRateCap, setExternalRateCap] = useState(active?.externalDepositRateCapPct ?? '');
  const [externalRateSourceRef, setExternalRateSourceRef] = useState(active?.externalRateSourceRef ?? '');
  const [highestOfferedDepositRatePct, setHighestOfferedDepositRatePct] = useState(active?.highestOfferedDepositRatePct ?? '');
  const [savingsBenchmarkRatePct, setSavingsBenchmarkRatePct] = useState(active?.savingsBenchmarkRatePct ?? '');
  const [commencementVerified, setCommencementVerified] = useState(Boolean(active?.commencementVerified));
  const [fitAndProperVerified, setFitAndProperVerified] = useState(Boolean(active?.fitAndProperVerified));
  const [threeConsecutiveProfitYears, setThreeConsecutiveProfitYears] = useState(Boolean(active?.threeConsecutiveProfitYears));
  const [fieldCollectionPermitted, setFieldCollectionPermitted] = useState(Boolean(active?.fieldCollectionPermitted));
  const [isSyntheticTraining, setIsSyntheticTraining] = useState(Boolean(active?.isSyntheticTraining));
  const [approvedWorkingDaysText, setApprovedWorkingDaysText] = useState(initialWorkingDays);
  const [artifacts, setArtifacts] = useState<UploadedWorkflowArtifact[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'warning'; message: string } | null>(null);

  const liveCalc = useMemo(() => {
    const paidUp = Number(auditedPaidUpCapital || 0);
    const reserves = Number(auditedFreeReserves || 0);
    const losses = Number(accumulatedLosses || 0);
    const intangibles = Number(intangibleAssets || 0);
    if (![paidUp, reserves, losses, intangibles].every(Number.isFinite) || (!auditedPaidUpCapital && !auditedFreeReserves)) {
      return { nof: null as string | null, depositCeiling: null as string | null };
    }
    const nofVal = paidUp + reserves - losses - intangibles;
    const capVal = Math.max(0, nofVal * 20);
    return { nof: nofVal.toFixed(2), depositCeiling: capVal.toFixed(2) };
  }, [auditedPaidUpCapital, auditedFreeReserves, accumulatedLosses, intangibleAssets]);

  const previewNof = (
    Number(auditedPaidUpCapital || 0) +
    Number(auditedFreeReserves || 0) -
    Number(accumulatedLosses || 0) -
    Number(intangibleAssets || 0)
  ).toFixed(2);

  const auditedNof =
    active?.auditedPaidUpCapital && active?.auditedFreeReserves
      ? (
          Number(active.auditedPaidUpCapital) +
          Number(active.auditedFreeReserves) -
          Number(active.accumulatedLosses ?? 0) -
          Number(active.intangibleAssets ?? 0)
        ).toFixed(2)
      : null;
  const activeDepositCeiling = auditedNof ? Math.max(0, Number(auditedNof) * 20).toFixed(2) : null;

  function loadSyntheticTemplate() {
    setLegalName('Navodaya Nidhi Limited (Synthetic Sandbox)');
    setIncorporationDate('2017-06-15');
    setDeclarationStatus('DECLARED');
    setGazetteReference('G.S.R. 258(E)');
    setGazetteDate('2020-04-15');
    setNdh4FilingRef('NDH4-SANDBOX-01');
    setNdh4FiledAt('2020-05-01');
    setCommencementFilingRef('INC20A-SANDBOX-01');
    setOperatingStatus('SANDBOX_ACTIVE');
    setRegisteredState('Tamil Nadu');
    setRegisteredDistrict('Chennai');
    setAuditedPaidUpCapital('1500000.00');
    setAuditedFreeReserves('3000000.00');
    setAccumulatedLosses('100000.00');
    setIntangibleAssets('50000.00');
    setAuditedDepositTotal('45000000.00');
    setAuditedStatementDate('2026-03-31');
    setPriorYearDividendPct('10.00');
    setExternalRateCap('12.50');
    setExternalRateSourceRef('RBI-NBFC-ND-SANDBOX');
    setHighestOfferedDepositRatePct('10.00');
    setSavingsBenchmarkRatePct('3.50');
    setCommencementVerified(true);
    setFitAndProperVerified(true);
    setThreeConsecutiveProfitYears(true);
    setFieldCollectionPermitted(false);
    setApprovedWorkingDaysText('2026-10-29, 2026-10-30, 2026-10-31');
    setIsSyntheticTraining(true);
    setNotice({ tone: 'warning', message: copy.wp29SyntheticTemplateLoadedMsg });
  }

  async function handlePropose(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const workingDays = approvedWorkingDaysText
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));
      const existingEvidence = Array.isArray(active?.evidenceArtifactIdsJson)
        ? active.evidenceArtifactIdsJson.map(String)
        : [];
      const evidenceIds = [
        ...existingEvidence,
        ...artifacts.map((a) => a.evidenceId),
      ].filter((id) => /^[a-z0-9][a-z0-9_.-]{0,127}$/.test(id));
      const res = await fetch(NIDHI_CUSTOMER_REGULATORY_API_PATH, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-branch-id': activeBranchId },
        body: JSON.stringify({
          command: 'proposeApplicabilityProfile',
          legalName,
          incorporationDate,
          declarationStatus,
          gazetteReference: gazetteReference || null,
          gazetteDate: gazetteDate || null,
          ndh4FilingRef: ndh4FilingRef || null,
          ndh4FiledAt: ndh4FiledAt || null,
          commencementFilingRef: commencementFilingRef || null,
          commencementVerified,
          fitAndProperVerified,
          operatingStatus,
          registeredState,
          registeredDistrict,
          threeConsecutiveProfitYears,
          fieldCollectionPermitted,
          auditedPaidUpCapital: auditedPaidUpCapital || null,
          auditedFreeReserves: auditedFreeReserves || null,
          accumulatedLosses: accumulatedLosses || '0.00',
          intangibleAssets: intangibleAssets || '0.00',
          auditedDepositTotal: auditedDepositTotal || null,
          auditedStatementDate: auditedStatementDate || null,
          priorYearDividendPct: priorYearDividendPct || null,
          externalDepositRateCapPct: externalRateCap || null,
          externalRateSourceRef: externalRateSourceRef || null,
          highestOfferedDepositRatePct: highestOfferedDepositRatePct || null,
          savingsBenchmarkRatePct: savingsBenchmarkRatePct || null,
          isSyntheticTraining,
          effectiveFrom: incorporationDate,
          governanceRecordsJson: workingDays.length > 0 ? { approvedWorkingDays: workingDays } : null,
          evidenceArtifactIdsJson: evidenceIds.length > 0 ? evidenceIds : null,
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
            <div><dt>{copy.wp29DepositCeilingLabel}</dt><dd>{activeDepositCeiling ? `₹${activeDepositCeiling}` : copy.wp29NotCalculatedMissingInputs}</dd></div>
            <div><dt>{copy.wp29AuditedDepositsLabel}</dt><dd>{active.auditedDepositTotal ? `₹${active.auditedDepositTotal}` : copy.wp29NotCalculatedMissingInputs}</dd></div>
            <div><dt>{copy.wp29ExternalRateCapLabel}</dt><dd>{active.externalDepositRateCapPct ? `${active.externalDepositRateCapPct}% (${active.externalRateSourceRef || copy.wp29NotConfiguredLabel})` : copy.wp29NotCalculatedMissingInputs}</dd></div>
            <div><dt>{copy.wp29SyntheticFixtureLabel}</dt><dd>{active.isSyntheticTraining ? copy.wp29SyntheticOnlyBadge : copy.wp29ProductionCandidateBadge}</dd></div>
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
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadSyntheticTemplate} disabled={busy}>
              {copy.wp29LoadSyntheticTemplateBtn}
            </button>
          </div>
          {isSyntheticTraining && (
            <InlineNotice tone="warning" message={copy.wp29SyntheticTemplateLoadedMsg} />
          )}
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
                <option value="DEEMED_REVIEW_REQUIRED">DEEMED_REVIEW_REQUIRED</option>
                <option value="UNDECLARED">UNDECLARED</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.wp29OperatingStatusLabel}</span>
              <select className="form-control" value={operatingStatus} onChange={(e) => setOperatingStatus(e.target.value as typeof operatingStatus)}>
                <option value="RESTRICTED_SERVICING_ONLY">RESTRICTED_SERVICING_ONLY</option>
                <option value="SANDBOX_ACTIVE">SANDBOX_ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.wp29GazetteRefLabel}</span>
              <input type="text" className="form-control" value={gazetteReference} onChange={(e) => setGazetteReference(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29GazetteDateLabel}</span>
              <input type="date" className="form-control" value={gazetteDate} onChange={(e) => setGazetteDate(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29Ndh4RefLabel}</span>
              <input type="text" className="form-control" value={ndh4FilingRef} onChange={(e) => setNdh4FilingRef(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29Ndh4FiledDateLabel}</span>
              <input type="date" className="form-control" value={ndh4FiledAt} onChange={(e) => setNdh4FiledAt(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29CommencementRefLabel}</span>
              <input type="text" className="form-control" value={commencementFilingRef} onChange={(e) => setCommencementFilingRef(e.target.value)} />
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
              <span>{copy.wp29AuditedStatementDateLabel}</span>
              <input type="date" className="form-control" value={auditedStatementDate} onChange={(e) => setAuditedStatementDate(e.target.value)} required />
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
              <span>{copy.wp29AccumulatedLossesLabel}</span>
              <input type="text" className="form-control" value={accumulatedLosses} onChange={(e) => setAccumulatedLosses(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29IntangibleAssetsLabel}</span>
              <input type="text" className="form-control" value={intangibleAssets} onChange={(e) => setIntangibleAssets(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29AuditedDepositsLabel}</span>
              <input type="text" className="form-control" value={auditedDepositTotal} onChange={(e) => setAuditedDepositTotal(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29AuditedStatementDateLabel}</span>
              <input type="date" className="form-control" value={auditedStatementDate} onChange={(e) => setAuditedStatementDate(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29ExternalRateCapLabel}</span>
              <input type="text" className="form-control" value={externalRateCap} onChange={(e) => setExternalRateCap(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29ExternalRateSourceLabel}</span>
              <input type="text" className="form-control" value={externalRateSourceRef} onChange={(e) => setExternalRateSourceRef(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29HighestOfferedRateLabel}</span>
              <input type="text" className="form-control" value={highestOfferedDepositRatePct} onChange={(e) => setHighestOfferedDepositRatePct(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29SavingsBenchmarkRateLabel}</span>
              <input type="text" className="form-control" value={savingsBenchmarkRatePct} onChange={(e) => setSavingsBenchmarkRatePct(e.target.value)} required />
            </label>
            <label className="workspace-field">
              <span>{copy.wp29PriorYearDividendLabel}</span>
              <input type="text" className="form-control" value={priorYearDividendPct} onChange={(e) => setPriorYearDividendPct(e.target.value)} />
            </label>
            <label className="workspace-field workspace-field--full">
              <span>{copy.wp29WorkingDaysLabel}</span>
              <input type="text" className="form-control" placeholder="2026-10-29, 2026-10-30, 2026-10-31" value={approvedWorkingDaysText} onChange={(e) => setApprovedWorkingDaysText(e.target.value)} />
            </label>
            <div className="workspace-field workspace-field--full" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={commencementVerified} onChange={(e) => setCommencementVerified(e.target.checked)} />
                <span>{copy.wp29CommencementVerifiedLabel}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={fitAndProperVerified} onChange={(e) => setFitAndProperVerified(e.target.checked)} />
                <span>{copy.wp29FitAndProperVerifiedLabel}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={threeConsecutiveProfitYears} onChange={(e) => setThreeConsecutiveProfitYears(e.target.checked)} />
                <span>{copy.wp29ThreeProfitYearsLabel}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={fieldCollectionPermitted} onChange={(e) => setFieldCollectionPermitted(e.target.checked)} />
                <span>{copy.wp29FieldCollectionLabel}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={isSyntheticTraining} onChange={(e) => setIsSyntheticTraining(e.target.checked)} />
                <span>{copy.wp29SyntheticFixtureLabel}</span>
              </label>
            </div>
            <div className="workspace-field workspace-field--full" style={{ padding: '10px 14px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg)' }}>
              <strong>{copy.wp29CalculatedPreviewTitle}:</strong>{' '}
              <span>{copy.wp29AuditedNofLabel}: {liveCalc.nof ? `₹${liveCalc.nof}` : copy.wp29NotCalculatedMissingInputs}</span>{' · '}
              <span>{copy.wp29DepositCeilingLabel}: {liveCalc.depositCeiling ? `₹${liveCalc.depositCeiling}` : copy.wp29NotCalculatedMissingInputs}</span>
            </div>
            <div className="workspace-field workspace-field--full">
              <EvidenceUploader
                copy={copy}
                activeBranchId={activeBranchId}
                category="DOCUMENT"
                subjectRef="applicability-declaration"
                disabled={busy}
                artifacts={artifacts}
                onUploaded={(artifact) => setArtifacts((prev) => [...prev, artifact])}
              />
            </div>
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
