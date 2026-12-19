'use client';

import { useState, type FormEvent } from 'react';
import { DataTable, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import type { Phase3Copy, Phase3OverviewData, Phase3PostFn } from './phase3Types';

export default function Phase3SectionTax({
  copy,
  data,
  busy,
  postPhase3,
}: {
  copy: Phase3Copy;
  data: Phase3OverviewData;
  busy: boolean;
  postPhase3: Phase3PostFn;
}) {
  const { actor, tax, members, businessDateIso } = data;
  const isMaker = actor.reviewerRole === 'maker' && !actor.isReadOnlyViewer;
  const isChecker = actor.reviewerRole === 'checker' && !actor.isReadOnlyViewer;

  const [regimeFilter, setRegimeFilter] = useState('ALL');
  const [policyCode, setPolicyCode] = useState('tax-2026-res');
  const [taxRegime, setTaxRegime] = useState<'ITA_1961' | 'ITA_2025' | 'SANDBOX_NO_WITHHOLDING'>('ITA_2025');
  const [legislationRef, setLegislationRef] = useState('Income-tax Act, 2025 · Section 393');
  const [statutorySectionRef, setStatutorySectionRef] = useState('Section 393 Table Item (From 2026-04-01)');
  const [residencyType, setResidencyType] = useState<'RESIDENT' | 'NON_RESIDENT'>('RESIDENT');
  const [payeeCategory, setPayeeCategory] = useState<'RESIDENT_INDIVIDUAL' | 'SENIOR_CITIZEN' | 'NON_RESIDENT' | 'UNVERIFIED_PAN' | 'ALL_SANDBOX'>('RESIDENT_INDIVIDUAL');
  const [thresholdAmount, setThresholdAmount] = useState('40000.00');
  const [thresholdMode, setThresholdMode] = useState<'FULL_BASE_ON_CROSSING' | 'INCREMENTAL_ABOVE_THRESHOLD'>('FULL_BASE_ON_CROSSING');
  const [ratePct, setRatePct] = useState('10.00');
  const [missingPanRatePct, setMissingPanRatePct] = useState('20.00');
  const [caEvidenceRef, setCaEvidenceRef] = useState('ca-tax-memo-sandbox-2026');
  const [appliesFrom, setAppliesFrom] = useState('2026-04-01');
  const [appliesUntil, setAppliesUntil] = useState('2027-04-01');
  const [taxReviewNote, setTaxReviewNote] = useState('');

  // Simulator inputs (P3-S09)
  const [simMemberId, setSimMemberId] = useState(members[0]?.id ?? '');
  const [simDate, setSimDate] = useState(businessDateIso);
  const [simGross, setSimGross] = useState('10000.00');
  const [simPolicyCode, setSimPolicyCode] = useState('');
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);

  // Remittance inputs (P3-S10)
  const [remRef, setRemRef] = useState('');
  const [challanRef, setChallanRef] = useState('');
  const [remAmount, setRemAmount] = useState('');

  const filteredPolicies = tax.policies.filter((p) => regimeFilter === 'ALL' || p.taxRegime === regimeFilter);

  const taxColumns: DataColumn<(typeof tax.policies)[number]>[] = [
    { key: 'code', label: copy.customerWithholdingPolicyCode, render: (w) => <strong>{w.policyCode} (v{w.revisionNumber})</strong> },
    { key: 'reg', label: copy.ph3TaxRegimeLabel, render: (w) => `${w.taxRegime} · ${w.statutorySectionRef ?? w.legislationRef}` },
    { key: 'cat', label: copy.ph3PayeeCategoryLabel, render: (w) => `${w.payeeCategory} (${w.residencyType})` },
    { key: 'thr', label: copy.customerWithholdingThreshold, render: (w) => `INR ${w.thresholdAmount} · ${w.thresholdMode}` },
    { key: 'rate', label: copy.customerWithholdingRate, render: (w) => `${Number(w.ratePct).toFixed(2)}% / No-PAN ${Number(w.missingPanRatePct).toFixed(2)}%` },
    { key: 'win', label: copy.customerPeriodFromLabel, render: (w) => `${w.appliesFrom} -> ${w.appliesUntil}` },
    { key: 'st', label: copy.statusLabel, render: (w) => <StatusBadge status={w.approvedAt ? (w.isSyntheticNoWithholding ? 'SANDBOX_ONLY' : 'APPROVED') : w.status} /> },
    {
      key: 'act',
      label: copy.customerActionsCol,
      render: (w) => (
        <div className="ph1-action-row">
          {isChecker && !w.approvedAt && w.status === 'SUBMITTED' && w.makerId !== actor.userId && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() =>
                  void postPhase3({
                    action: 'reviewTaxPolicy',
                    payload: { policyId: w.id, action: 'APPROVE', reason: taxReviewNote || 'Verified against CA memo & tax law table item' },
                  })
                }
              >
                {copy.approveButton}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() =>
                  void postPhase3({
                    action: 'reviewTaxPolicy',
                    payload: { policyId: w.id, action: 'RETURN', reason: taxReviewNote || 'Returned for statutory tax table verification' },
                  })
                }
              >
                {copy.ph1ReturnBtn}
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  function handleSubmitTaxPolicy(submitForReview: boolean) {
    void postPhase3({
      action: submitForReview ? 'submitTaxPolicy' : 'saveTaxPolicyDraft',
      payload: {
        policyCode: policyCode.trim(),
        taxRegime,
        legislationRef: legislationRef.trim(),
        statutorySectionRef: statutorySectionRef.trim(),
        residencyType,
        payeeCategory,
        productScopes: ['FD', 'RD'],
        triggerEvent: 'EARLIER_OF_CREDIT_OR_PAYMENT',
        thresholdAmount: thresholdAmount.trim(),
        thresholdMode,
        aggregationScope: 'COMPANY_PAN_TAX_YEAR',
        ratePct: ratePct.trim(),
        missingPanRatePct: missingPanRatePct.trim(),
        isSyntheticNoWithholding: taxRegime === 'SANDBOX_NO_WITHHOLDING',
        caEvidenceRef: caEvidenceRef.trim(),
        appliesFrom,
        appliesUntil,
      },
    });
  }

  function handleSimulateTax(e: FormEvent) {
    e.preventDefault();
    if (!simMemberId) return;
    void postPhase3(
      {
        action: 'simulateTaxCalculation',
        payload: {
          memberProfileId: simMemberId,
          triggerDate: simDate,
          grossInterest: simGross.trim(),
          payeeCategory,
          residencyType,
          ...(simPolicyCode.trim() ? { policyCode: simPolicyCode.trim() } : {}),
        },
      },
      (res) => {
        if (res && typeof res === 'object') setSimResult(res as Record<string, unknown>);
      },
    );
  }

  return (
    <div className="nidhi-page-stack">
      {/* P3-S07 Tax Policy Catalogue */}
      <section className="card workspace-panel" data-testid="screen-p3-s07">
        <div className="ph1-card-head">
          <h3><span className="sr-only">P3-S07 </span>{copy.ph3TaxCatalogueTitle}</h3>
          <select className="form-control" style={{ maxWidth: '240px' }} value={regimeFilter} onChange={(e) => setRegimeFilter(e.target.value)}>
            <option value="ALL">All Regimes</option>
            <option value="ITA_1961">ITA 1961 (Pre-Apr 2026)</option>
            <option value="ITA_2025">ITA 2025 (From Apr 2026)</option>
            <option value="SANDBOX_NO_WITHHOLDING">Synthetic Sandbox Only</option>
          </select>
        </div>
        <div className="nidhi-table-scroll">
          <DataTable copy={copy} columns={taxColumns} rows={filteredPolicies} rowKey={(r) => r.id} emptyTitle={copy.noPolicyVersions} emptyDescription="Create a withholding tax policy rule below." />
        </div>
      </section>

      {/* P3-S08 Tax Rules & Declarations Editor */}
      {isMaker && (
        <section className="card workspace-panel" data-testid="screen-p3-s08">
          <h3><span className="sr-only">P3-S08 </span>{copy.ph3TaxEditorTitle}</h3>
          <div className="workspace-form-grid">
            <label className="workspace-field">
              <span>{copy.customerWithholdingPolicyCode}</span>
              <input className="form-control" value={policyCode} onChange={(e) => setPolicyCode(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.ph3TaxRegimeLabel}</span>
              <select className="form-control" value={taxRegime} onChange={(e) => setTaxRegime(e.target.value as 'ITA_1961' | 'ITA_2025' | 'SANDBOX_NO_WITHHOLDING')}>
                <option value="ITA_2025">ITA_2025 (Sec 393 · From 2026-04-01)</option>
                <option value="ITA_1961">ITA_1961 (Sec 194A · Pre-2026-04-01)</option>
                <option value="SANDBOX_NO_WITHHOLDING">SANDBOX_NO_WITHHOLDING (Training Only)</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingLegislation}</span>
              <input className="form-control" value={legislationRef} onChange={(e) => setLegislationRef(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.ph3StatutorySectionLabel}</span>
              <input className="form-control" value={statutorySectionRef} onChange={(e) => setStatutorySectionRef(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingResidency}</span>
              <select className="form-control" value={residencyType} onChange={(e) => setResidencyType(e.target.value as 'RESIDENT' | 'NON_RESIDENT')}>
                <option value="RESIDENT">RESIDENT</option>
                <option value="NON_RESIDENT">NON_RESIDENT</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.ph3PayeeCategoryLabel}</span>
              <select className="form-control" value={payeeCategory} onChange={(e) => setPayeeCategory(e.target.value as typeof payeeCategory)}>
                <option value="RESIDENT_INDIVIDUAL">RESIDENT_INDIVIDUAL</option>
                <option value="SENIOR_CITIZEN">SENIOR_CITIZEN</option>
                <option value="NON_RESIDENT">NON_RESIDENT</option>
                <option value="UNVERIFIED_PAN">UNVERIFIED_PAN</option>
                <option value="ALL_SANDBOX">ALL_SANDBOX</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingThreshold}</span>
              <input className="form-control" value={thresholdAmount} onChange={(e) => setThresholdAmount(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.ph3ThresholdModeLabel}</span>
              <select className="form-control" value={thresholdMode} onChange={(e) => setThresholdMode(e.target.value as typeof thresholdMode)}>
                <option value="FULL_BASE_ON_CROSSING">FULL_BASE_ON_CROSSING</option>
                <option value="INCREMENTAL_ABOVE_THRESHOLD">INCREMENTAL_ABOVE_THRESHOLD</option>
              </select>
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingRate}</span>
              <input className="form-control" value={ratePct} onChange={(e) => setRatePct(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.customerWithholdingMissingPanRate}</span>
              <input className="form-control" value={missingPanRatePct} onChange={(e) => setMissingPanRatePct(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.ph3CaEvidenceRefLabel}</span>
              <input className="form-control" value={caEvidenceRef} onChange={(e) => setCaEvidenceRef(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.customerPeriodFromLabel}</span>
              <input type="date" className="form-control" value={appliesFrom} onChange={(e) => setAppliesFrom(e.target.value)} />
            </label>
            <label className="workspace-field">
              <span>{copy.customerPeriodToLabel}</span>
              <input type="date" className="form-control" value={appliesUntil} onChange={(e) => setAppliesUntil(e.target.value)} />
            </label>
            <div className="workspace-form-actions" style={{ gridColumn: '1 / -1' }}>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => handleSubmitTaxPolicy(false)}>
                {copy.ph1SaveDraftBtn}
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => handleSubmitTaxPolicy(true)} data-testid="submit-tax-policy-btn">
                {copy.customerEvidenceSubmit}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* P3-S09 Tax Simulator & Checker Review */}
      <section className="card workspace-panel" data-testid="screen-p3-s09">
        <h3><span className="sr-only">P3-S09 </span>{copy.ph3TaxSimTitle}</h3>
        <form className="workspace-form-grid" onSubmit={handleSimulateTax}>
          <label className="workspace-field">
            <span>{copy.members}</span>
            <select className="form-control" value={simMemberId} onChange={(e) => setSimMemberId(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name} ({m.memberNumber} · PAN {m.maskedPan})</option>
              ))}
            </select>
          </label>
          <label className="workspace-field">
            <span>{copy.ph3TriggerDateLabel}</span>
            <input type="date" className="form-control" value={simDate} onChange={(e) => setSimDate(e.target.value)} />
          </label>
          <label className="workspace-field">
            <span>{copy.ph3GrossInterestLabel}</span>
            <input className="form-control" value={simGross} onChange={(e) => setSimGross(e.target.value)} />
          </label>
          <label className="workspace-field">
            <span>{copy.customerWithholdingPolicyCode}</span>
            <input className="form-control" value={simPolicyCode} onChange={(e) => setSimPolicyCode(e.target.value)} placeholder="Auto resolve active rule" />
          </label>
          <div className="workspace-form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !simMemberId}>{copy.ph3RunSimBtn}</button>
          </div>
        </form>
        {isChecker && (
          <label className="workspace-field" style={{ marginTop: '0.75rem' }}>
            <span>{copy.ph3ReviewNotesLabel}</span>
            <input className="form-control" value={taxReviewNote} onChange={(e) => setTaxReviewNote(e.target.value)} placeholder="Checker note for tax approval or return" />
          </label>
        )}
        {simResult && (
          <pre className="ph1-code-pre" style={{ marginTop: '0.75rem' }}>
            {JSON.stringify(simResult, null, 2)}
          </pre>
        )}
      </section>

      {/* P3-S10 Tax Control & Reconciliation */}
      <section className="card workspace-panel" data-testid="screen-p3-s10">
        <h3><span className="sr-only">P3-S10 </span>{copy.ph3TaxReconTitle}</h3>
        <dl className="ph1-card-dl">
          <div><dt>Booked Gross Interest</dt><dd>INR {tax.reconciliation.bookedGrossTotal}</dd></div>
          <div><dt>Booked Withholding Tax</dt><dd>INR {tax.reconciliation.bookedTaxTotal}</dd></div>
          <div><dt>Net Interest Payable</dt><dd>INR {tax.reconciliation.bookedNetTotal}</dd></div>
          <div><dt>Approved Adjustments</dt><dd>INR {tax.reconciliation.approvedAdjustmentTotal}</dd></div>
          <div><dt>Approved Remitted</dt><dd>INR {tax.reconciliation.approvedRemittedTotal}</dd></div>
          <div><dt>Outstanding Tax Payable</dt><dd><strong>INR {tax.reconciliation.outstandingTaxPayable}</strong></dd></div>
        </dl>
        {isMaker && (
          <form
            className="workspace-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void postPhase3({
                action: 'manageTaxControl',
                payload: {
                  kind: 'REMITTANCE_PROPOSE',
                  remittanceRef: remRef.trim(),
                  challanRef: challanRef.trim(),
                  taxYearCode: 'FY_2026_27',
                  taxRegime: 'ITA_2025',
                  remittanceDate: businessDateIso,
                  amount: remAmount.trim(),
                },
              });
            }}
          >
            <label className="workspace-field"><span>Remittance Ref</span><input className="form-control" value={remRef} onChange={(e) => setRemRef(e.target.value)} required /></label>
            <label className="workspace-field"><span>Challan Ref</span><input className="form-control" value={challanRef} onChange={(e) => setChallanRef(e.target.value)} required /></label>
            <label className="workspace-field"><span>Amount (INR)</span><input className="form-control" value={remAmount} onChange={(e) => setRemAmount(e.target.value)} required /></label>
            <div className="workspace-form-actions"><button type="submit" className="btn btn-secondary" disabled={busy}>Record Synthetic Remittance</button></div>
          </form>
        )}
      </section>
    </div>
  );
}
