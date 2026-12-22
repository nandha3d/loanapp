'use client';

import { useState, type FormEvent } from 'react';
import { ActionButton, DataTable, ModalDialog, StatusBadge, type DataColumn } from '@/components/nidhi/ui';
import type { Phase3Copy, Phase3OverviewData, Phase3PostFn } from './phase3Types';

type LimitDialogMode = 'new' | 'edit' | 'revise';
type LimitRevisionRow = Phase3OverviewData['limits']['revisions'][number];

export default function Phase3SectionLimits({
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
  const { actor, upstream, limits, branches, activePolicyVersionId, businessDateIso } = data;
  const isMaker = actor.reviewerRole === 'maker' && !actor.isReadOnlyViewer;
  const isChecker = actor.reviewerRole === 'checker' && !actor.isReadOnlyViewer;

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<LimitDialogMode>('new');
  const [editRevisionId, setEditRevisionId] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(businessDateIso);
  const [effectiveTo, setEffectiveTo] = useState('2030-12-31');
  const [minFdMonths, setMinFdMonths] = useState(6);
  const [minRdMonths, setMinRdMonths] = useState(12);
  const [maxMonths, setMaxMonths] = useState(60);
  const [minSavingsMonths, setMinSavingsMonths] = useState('');
  const [maxRate, setMaxRate] = useState(
    upstream.externalRateCapPct ? Math.min(11, Number(upstream.externalRateCapPct)).toFixed(2) : '11.00',
  );
  const [savingsMaxRate, setSavingsMaxRate] = useState('4.00');
  const [maxLiability, setMaxLiability] = useState(
    limits.capacityProjection.statutoryMaxDepositCap ?? '30000000.00',
  );
  const [includePending, setIncludePending] = useState(true);
  const [externalRateRef, setExternalRateRef] = useState(upstream.externalRateSourceRef ?? '');
  const [mortgageRdRef, setMortgageRdRef] = useState('');
  const [allocBranchId, setAllocBranchId] = useState(branches[0]?.id ?? actor.activeBranchId);
  const [allocCap, setAllocCap] = useState('');
  const [branchAllocs, setBranchAllocs] = useState<Array<{ branchId: string; branchName: string; allocatedCap: string }>>([]);
  const [notes, setNotes] = useState('');
  const [reviewReason, setReviewReason] = useState('');

  function openLimitsDialog(mode: LimitDialogMode, rev?: LimitRevisionRow) {
    setDialogMode(mode);
    if (rev) {
      setEditRevisionId(mode === 'edit' ? rev.id : '');
      setEffectiveFrom(rev.effectiveFrom);
      setEffectiveTo(rev.effectiveTo);
      setMinFdMonths(rev.minimumFdMonths);
      setMinRdMonths(rev.minimumRdMonths);
      setMaxMonths(rev.maximumMonths);
      setMinSavingsMonths('');
      setMaxRate(Number(rev.maximumRate).toFixed(2));
      setSavingsMaxRate('4.00');
      setMaxLiability(rev.maximumDepositLiability);
      setIncludePending(true);
      setExternalRateRef(upstream.externalRateSourceRef ?? '');
      setMortgageRdRef('');
      setNotes(rev.notes ?? '');
      setBranchAllocs([]);
    } else {
      setEditRevisionId('');
      setEffectiveFrom(businessDateIso);
      setEffectiveTo('2030-12-31');
      setMinFdMonths(6);
      setMinRdMonths(12);
      setMaxMonths(60);
      setMinSavingsMonths('');
      setMaxRate(upstream.externalRateCapPct ? Math.min(11, Number(upstream.externalRateCapPct)).toFixed(2) : '11.00');
      setSavingsMaxRate('4.00');
      setMaxLiability(limits.capacityProjection.statutoryMaxDepositCap ?? '30000000.00');
      setIncludePending(true);
      setExternalRateRef(upstream.externalRateSourceRef ?? '');
      setMortgageRdRef('');
      setNotes('');
      setBranchAllocs([]);
    }
    setDialogOpen(true);
  }

  const revColumns: DataColumn<LimitRevisionRow>[] = [
    { key: 'rev', label: 'Rev', render: (r) => <strong>v{r.revisionNumber}</strong> },
    { key: 'win', label: copy.customerPeriodFromLabel, render: (r) => `${r.effectiveFrom} -> ${r.effectiveTo}` },
    { key: 'ten', label: copy.ph3TenureBoundsCol, render: (r) => `FD ${r.minimumFdMonths}-${r.maximumMonths}m · RD ${r.minimumRdMonths}-${r.maximumMonths}m` },
    { key: 'rate', label: copy.ph3MaxRateCol, render: (r) => `${Number(r.maximumRate).toFixed(2)}%` },
    { key: 'cap', label: copy.ph3CompanyCapCol, render: (r) => `INR ${r.maximumDepositLiability}` },
    { key: 'st', label: copy.statusLabel, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'act',
      label: copy.customerActionsCol,
      render: (r) => (
        <div className="ph1-action-row">
          {isMaker && ['DRAFT', 'RETURNED'].includes(r.status) && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => openLimitsDialog('edit', r)}
              >
                {copy.uiEditAction}
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="submit-limit-rev-btn"
                disabled={busy}
                onClick={() => void postPhase3({ action: 'submitDepositPolicy', revisionId: r.id })}
              >
                {copy.customerEvidenceSubmit}
              </button>
            </>
          )}
          {isMaker && ['ACTIVE', 'APPROVED', 'SCHEDULED_FUTURE'].includes(r.status) && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => openLimitsDialog('revise', r)}
            >
              {copy.uiNewRevisionAction}
            </button>
          )}
          {isChecker && r.status === 'SUBMITTED' && r.makerId !== actor.userId && (
            <>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() =>
                  void postPhase3({
                    action: 'reviewDepositPolicy',
                    revisionId: r.id,
                    decision: 'APPROVE',
                    businessDate: businessDateIso,
                    reason: reviewReason || 'Verified against Phase 1 NOF and RBI ceiling',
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
                    action: 'reviewDepositPolicy',
                    revisionId: r.id,
                    decision: 'RETURN',
                    businessDate: businessDateIso,
                    reason: reviewReason || 'Returned by Checker for revision',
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

  function addBranchAllocation() {
    if (!allocBranchId || !allocCap.trim()) return;
    const br = branches.find((b) => b.id === allocBranchId);
    setBranchAllocs((prev) => [
      ...prev.filter((p) => p.branchId !== allocBranchId),
      { branchId: allocBranchId, branchName: br?.name ?? allocBranchId, allocatedCap: allocCap.trim() },
    ]);
    setAllocCap('');
  }

  function removeBranchAllocation(branchId: string) {
    setBranchAllocs((prev) => prev.filter((p) => p.branchId !== branchId));
  }

  function handleSaveDraft(e: FormEvent) {
    e.preventDefault();
    if (!activePolicyVersionId) return;
    void postPhase3(
      {
        action: 'saveDepositPolicyDraft',
        payload: {
          ...(editRevisionId ? { revisionId: editRevisionId } : {}),
          policyVersionId: activePolicyVersionId,
          effectiveFrom,
          effectiveTo,
          minimumFdMonths: Number(minFdMonths),
          minimumRdMonths: Number(minRdMonths),
          maximumMonths: Number(maxMonths),
          ...(minSavingsMonths.trim() ? { minimumSavingsMonths: Number(minSavingsMonths) } : {}),
          maximumRate: maxRate.trim(),
          ...(savingsMaxRate.trim() ? { savingsMaxRate: savingsMaxRate.trim() } : {}),
          maximumDepositLiability: maxLiability.trim(),
          companyExposureIncludePending: includePending,
          ...(externalRateRef.trim() ? { externalRateSourceRef: externalRateRef.trim() } : {}),
          ...(mortgageRdRef.trim() ? { mortgageLinkedRdExceptionRef: mortgageRdRef.trim() } : {}),
          branchAllocations: branchAllocs.map((b) => ({
            branchId: b.branchId,
            branchName: b.branchName,
            allocatedCap: b.allocatedCap,
          })),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      },
      () => setDialogOpen(false),
    );
  }

  const dialogTitle =
    dialogMode === 'edit'
      ? `${copy.ph3EditDraftBtn} · ${copy.ph3TabLimits}`
      : dialogMode === 'revise'
        ? `${copy.uiNewRevisionAction} · ${copy.ph3TabLimits}`
        : copy.ph3NewLimitsRevBtn;

  return (
    <div className="nidhi-page-stack">
      {/* P3-S03 Deposit Policy Overview */}
      <section className="card workspace-panel" data-testid="screen-p3-s03">
        <div className="ph1-card-head">
          <div>
            <h3><span className="sr-only">P3-S03 </span>{copy.ph3LimitsOverviewTitle}</h3>
            <p className="muted">{copy.ph3LimitsOverviewDesc}</p>
          </div>
          <div className="ph1-action-row">
            <StatusBadge status={upstream.statApplicability} label={`NOF ${upstream.auditedNof ?? 'Missing'}`} />
            <StatusBadge status={upstream.rule14Status} label={`Rule 14 · ${upstream.rule14Status}`} />
            {isMaker && (
              <ActionButton
                type="button"
                variant="primary-pill"
                size="sm"
                icon="add"
                disabled={busy}
                testId="open-limits-dialog-btn"
                onClick={() => openLimitsDialog('new')}
              >
                {copy.ph3NewLimitsRevBtn}
              </ActionButton>
            )}
          </div>
        </div>
        <div className="nidhi-table-scroll">
          <DataTable
            copy={copy}
            columns={revColumns}
            rows={limits.revisions}
            rowKey={(r) => r.id}
            emptyTitle={copy.noPolicyVersions}
            emptyDescription={copy.ph3LimitsOverviewDesc}
          />
        </div>
      </section>

      {/* P3-S05 Capacity & Diagnostics */}
      <section className="card workspace-panel" data-testid="screen-p3-s05">
        <div className="ph1-card-head">
          <h3><span className="sr-only">P3-S05 </span>{copy.ph3CapacityTitle}</h3>
          <StatusBadge status={limits.capacityProjection.exceedsStatutoryCap ? 'FAIL' : 'PASS'} />
        </div>
        <dl className="ph1-card-dl">
          <div><dt>{copy.ph3StatutoryMaxLabel}</dt><dd>INR {limits.capacityProjection.statutoryMaxDepositCap ?? 'Unverified'}</dd></div>
          <div><dt>{copy.ph3CompanyCapCol}</dt><dd>INR {limits.capacityProjection.companyCeiling}</dd></div>
          <div><dt>{copy.ph3CountedLiabilityLabel}</dt><dd>INR {limits.capacityProjection.countedLiability}</dd></div>
          <div><dt>{copy.ph3PendingReservationsLabel}</dt><dd>INR {limits.capacityProjection.pendingReservations}</dd></div>
          <div><dt>{copy.ph3AvailableHeadroomLabel}</dt><dd><strong>INR {limits.capacityProjection.availableHeadroom}</strong></dd></div>
          <div><dt>{copy.ph3AsOfDateLabel}</dt><dd>{businessDateIso}</dd></div>
        </dl>
        {limits.impactedSchemes.length > 0 && (
          <div className="nidhi-table-scroll">
            <h4>{copy.ph3ImpactedSchemesTitle}</h4>
            <table className="nidhi-table">
              <thead>
                <tr>
                  <th>Scheme</th><th>Kind</th><th>Rate</th><th>Tenure</th><th>Rate Impact</th><th>Placeholder Refs</th>
                </tr>
              </thead>
              <tbody>
                {limits.impactedSchemes.map((s) => (
                  <tr key={s.versionId}>
                    <td>{s.productCode}:{s.versionCode}</td>
                    <td>{s.kind}</td>
                    <td>{s.highestRatePct}%</td>
                    <td>{s.tenureRange}</td>
                    <td><StatusBadge status={s.exceedsRate ? 'BREACH' : 'WITHIN_LIMIT'} /></td>
                    <td><StatusBadge status={s.usesPlaceholderRefs ? 'MIGRATION_NEEDED' : 'MAPPED'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* P3-S06 Independent Limits Review */}
      <section className="card workspace-panel" data-testid="screen-p3-s06">
        <h3><span className="sr-only">P3-S06 </span>{copy.ph3LimitsReviewTitle}</h3>
        <div className="workspace-field">
          <span>{copy.ph3ReviewNotesLabel}</span>
          <input
            className="form-control"
            value={reviewReason}
            onChange={(e) => setReviewReason(e.target.value)}
            placeholder="Mandatory Checker attestation / return rationale"
          />
        </div>
      </section>

      {/* Single-screen Deposit Policy Limits Create/Edit Dialog (replaces nested 4-step wizard) */}
      <ModalDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        variant="standard"
        size="lg"
        icon="tune"
        title={dialogTitle}
        subtitle={`Max Rate ${upstream.externalRateCapPct ?? 'Missing'}% · 20x NOF INR ${upstream.statutoryMaxDepositCap ?? 'Missing'}`}
        closeLabel={copy.uiCancelBtn}
        footer={(
          <div className="nidhi-setup-wizard-nav">
            <ActionButton type="button" variant="ghost" size="sm" onClick={() => setDialogOpen(false)}>
              {copy.uiCancelBtn}
            </ActionButton>
            <ActionButton
              type="submit"
              form="p3-limits-form"
              variant="primary-pill"
              size="sm"
              icon="save"
              disabled={busy || !activePolicyVersionId}
              testId="save-limits-draft-btn"
            >
              {copy.ph3SaveLimitsDraftBtn}
            </ActionButton>
          </div>
        )}
      >
        <form id="p3-limits-form" className="nidhi-page-stack" data-testid="screen-p3-s04" onSubmit={handleSaveDraft}>
          <div className="nidhi-form-section-group">
            <h4 className="nidhi-form-section-title">{copy.ph3LimitsSecWindow}</h4>
            <div className="nidhi-compact-form-grid nidhi-compact-form-grid--3">
              <label className="workspace-field">
                <span>{copy.customerPeriodFromLabel}</span>
                <input type="date" className="form-control" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} required />
              </label>
              <label className="workspace-field">
                <span>{copy.customerPeriodToLabel}</span>
                <input type="date" className="form-control" value={effectiveTo} onChange={(e) => setEffectiveTo(e.target.value)} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3ExternalRateRefLabel}</span>
                <input className="form-control" value={externalRateRef} onChange={(e) => setExternalRateRef(e.target.value)} placeholder="SRC-RBI-NBFC" />
              </label>
            </div>
          </div>

          <div className="nidhi-form-section-group">
            <h4 className="nidhi-form-section-title">{copy.ph3LimitsSecBounds}</h4>
            <div className="nidhi-compact-form-grid nidhi-compact-form-grid--3">
              <label className="workspace-field">
                <span>{copy.ph3MinFdMonthsLabel}</span>
                <input type="number" className="form-control" value={minFdMonths} min={6} max={120} onChange={(e) => setMinFdMonths(Number(e.target.value))} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3MinRdMonthsLabel}</span>
                <input type="number" className="form-control" value={minRdMonths} min={1} max={120} onChange={(e) => setMinRdMonths(Number(e.target.value))} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3MaxMonthsLabel}</span>
                <input type="number" className="form-control" value={maxMonths} min={6} max={120} onChange={(e) => setMaxMonths(Number(e.target.value))} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3MaxRatePctLabel}</span>
                <input className="form-control" value={maxRate} onChange={(e) => setMaxRate(e.target.value)} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3MaxCompanyLiabilityLabel}</span>
                <input className="form-control" value={maxLiability} onChange={(e) => setMaxLiability(e.target.value)} required />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3SavingsPolicyOptionalLabel}</span>
                <input className="form-control" value={minSavingsMonths} placeholder="Optional savings months" onChange={(e) => setMinSavingsMonths(e.target.value)} />
              </label>
              <label className="workspace-field">
                <span>{copy.ph3SavingsMaxRateLabel}</span>
                <input className="form-control" value={savingsMaxRate} onChange={(e) => setSavingsMaxRate(e.target.value)} />
              </label>
              <label className="workspace-field nidhi-field-span-2">
                <span>{copy.ph3MortgageRdRefLabel}</span>
                <input className="form-control" value={mortgageRdRef} placeholder="Optional mortgage-linked exception ref" onChange={(e) => setMortgageRdRef(e.target.value)} />
              </label>
            </div>
          </div>

          <div className="nidhi-form-section-group">
            <h4 className="nidhi-form-section-title">{copy.ph3LimitsSecExposure}</h4>
            <div className="nidhi-compact-form-grid nidhi-compact-form-grid--3">
              <label className="workspace-field nidhi-field-span-all">
                <span>{copy.ph3IncludePendingExposureLabel}</span>
                <select className="form-control" value={includePending ? 'YES' : 'NO'} onChange={(e) => setIncludePending(e.target.value === 'YES')}>
                  <option value="YES">Include pending reservations in company exposure</option>
                  <option value="NO">Exclude pending reservations (posted liability only)</option>
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.branch}</span>
                <select className="form-control" value={allocBranchId} onChange={(e) => setAllocBranchId(e.target.value)}>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name} ({b.code ?? b.id})</option>
                  ))}
                </select>
              </label>
              <label className="workspace-field">
                <span>{copy.ph3BranchSublimitCapLabel}</span>
                <input className="form-control" value={allocCap} onChange={(e) => setAllocCap(e.target.value)} placeholder="5000000.00" />
              </label>
              <div className="workspace-form-actions">
                <button type="button" className="btn btn-secondary btn-sm" onClick={addBranchAllocation}>
                  {copy.ph3AddBranchSublimitBtn}
                </button>
              </div>
            </div>
            {branchAllocs.length > 0 && (
              <ul className="nidhi-chip-list">
                {branchAllocs.map((a) => (
                  <li key={a.branchId} className="nidhi-chip">
                    <span>{a.branchName}: INR {a.allocatedCap}</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      aria-label={`${copy.uiCancelBtn} ${a.branchName}`}
                      onClick={() => removeBranchAllocation(a.branchId)}
                    >
                      <span className="material-icons-outlined" aria-hidden="true">close</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="nidhi-form-section-group">
            <h4 className="nidhi-form-section-title">{copy.ph3LimitsSecNotes}</h4>
            <label className="workspace-field">
              <span>{copy.remarksLabel}</span>
              <input className="form-control" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Internal limits rationale and CA/Board reference" />
            </label>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
