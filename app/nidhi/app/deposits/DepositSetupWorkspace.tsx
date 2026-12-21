'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  ActionButton,
  InlineNotice,
  PanelCard,
  ProgressCircle,
  StatusBadge,
  StepTimeline,
  type StepTimelineItem,
} from '@/components/nidhi/ui';
import { NIDHI_CUSTOMER_LENDING_PATH } from '@/lib/nidhi/edition';
import {
  formatDepositInr,
  type DepositCommandRunner,
  type DepositCopy,
  type DepositsWorkspaceData,
  type SetupSubTabId,
} from './depositTypes';

type RateBandDraft = {
  minMonths: number;
  maxMonths: number;
  minAmount: string;
  maxAmount: string;
  annualRate: string;
};

type ClosureTierDraft = {
  minMonths: number;
  maxMonths: number;
  annualRate: string;
};

export default function DepositSetupWorkspace({
  copy,
  language,
  activeBranchId,
  businessDate,
  reviewerRole,
  data,
  subTab,
  initialKind,
  initialVersionId,
  initialRevisionId,
  busy,
  runCommand,
  onChangeSubTab,
}: {
  copy: DepositCopy;
  language: string;
  activeBranchId: string;
  businessDate: string;
  reviewerRole: 'maker' | 'checker' | null;
  data: DepositsWorkspaceData;
  subTab: SetupSubTabId;
  initialKind?: 'FD' | 'RD' | 'SAVINGS';
  initialVersionId?: string;
  initialRevisionId?: string;
  busy: boolean;
  runCommand: DepositCommandRunner;
  onChangeSubTab: (next: SetupSubTabId) => void;
}) {
  const d = copy.dep;
  const activeRevision = useMemo(
    () =>
      data.policyRevisions.find((r) => r.id === initialRevisionId) ??
      data.policyRevisions.find((r) => r.status === 'ACTIVE') ??
      data.policyRevisions[0] ??
      null,
    [data.policyRevisions, initialRevisionId],
  );

  const [policyRevId, setPolicyRevId] = useState<string>(activeRevision?.id ?? '');
  const [polFrom, setPolFrom] = useState<string>(activeRevision?.effectiveFrom ?? businessDate);
  const [polTo, setPolTo] = useState<string>(activeRevision?.effectiveTo ?? '2099-12-31');
  const [polMinFd, setPolMinFd] = useState<number>(activeRevision?.minimumFdMonths ?? 6);
  const [polMinRd, setPolMinRd] = useState<number>(activeRevision?.minimumRdMonths ?? 12);
  const [polMaxMonths, setPolMaxMonths] = useState<number>(activeRevision?.maximumMonths ?? 60);
  const [polMaxRate, setPolMaxRate] = useState<string>(
    activeRevision ? Number(activeRevision.maximumRate).toFixed(2) : '11.50',
  );
  const [polMaxLiab, setPolMaxLiab] = useState<string>(
    activeRevision?.maximumDepositLiability ?? '2500000.00',
  );
  const [polNotes, setPolNotes] = useState<string>(activeRevision?.notes ?? '');
  const [reviewReason, setReviewReason] = useState('');

  // Scheme Builder (D-S05)
  const initialVersion = useMemo(
    () => (initialVersionId ? data.productVersions.find((v) => v.id === initialVersionId) : undefined),
    [data.productVersions, initialVersionId],
  );
  const [builderStep, setBuilderStep] = useState(0);
  const [editVersionId, setEditVersionId] = useState<string>(initialVersion?.id ?? '');
  const [schKind, setSchKind] = useState<'FD' | 'RD'>(
    initialVersion?.kind === 'RD' || initialKind === 'RD' ? 'RD' : 'FD',
  );
  const [schCode, setSchCode] = useState<string>(initialVersion?.code ?? (initialKind === 'RD' ? 'rd-std-01' : 'fd-mth-01'));
  const [schName, setSchName] = useState<string>(initialVersion?.name ?? (initialKind === 'RD' ? 'Standard Recurring Deposit' : 'Monthly Income Fixed Deposit'));
  const [schVersionCode, setSchVersionCode] = useState<string>(initialVersion?.versionCode ?? 'v1');
  const [schFrom, setSchFrom] = useState<string>(initialVersion?.effectiveFrom ?? businessDate);
  const [schThrough, setSchThrough] = useState<string>('2028-12-31');
  const [schMinMonths, setSchMinMonths] = useState<number>(initialVersion?.terms.minimumMonths ?? 12);
  const [schMaxMonths, setSchMaxMonths] = useState<number>(initialVersion?.terms.maximumMonths ?? 36);
  const [schAllowedTenures, setSchAllowedTenures] = useState<string>(
    initialVersion?.terms.allowedTenures?.join(', ') ?? '12, 24, 36',
  );
  const [schMinAmt, setSchMinAmt] = useState<string>(initialVersion?.terms.minimumAmount ?? '1000.00');
  const [schMaxAmt, setSchMaxAmt] = useState<string>(initialVersion?.terms.maximumAmount ?? '500000.00');
  const [schIncrement, setSchIncrement] = useState<string>(initialVersion?.terms.amountIncrement ?? '100.00');
  const [schCalc, setSchCalc] = useState<'SIMPLE_ACTUAL_365' | 'COMPOUND_QUARTERLY_ACTUAL_365' | 'SIMPLE_EQUAL_MONTHS'>(
    initialVersion?.terms.calculation ?? 'SIMPLE_ACTUAL_365',
  );
  const [schPayoutFreq, setSchPayoutFreq] = useState<'MATURITY' | 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'>(
    initialVersion?.terms.payoutFrequency ?? 'MATURITY',
  );
  const [schFirstContrib, setSchFirstContrib] = useState<'OPENING' | 'NEXT_DUE'>(
    initialVersion?.terms.firstContribution ?? 'OPENING',
  );
  const [schMonthEnd, setSchMonthEnd] = useState<'CLAMP' | 'PRESERVE_END'>(
    initialVersion?.terms.monthEnd ?? 'CLAMP',
  );
  const [schMaturityShift, setSchMaturityShift] = useState<'NONE' | 'NEXT_WORKING_DAY'>(
    initialVersion?.terms.calendar.maturityShift ?? 'NEXT_WORKING_DAY',
  );
  const [schGraceDays, setSchGraceDays] = useState<number>(initialVersion?.terms.graceDays ?? 5);
  const [schLateFeeRate, setSchLateFeeRate] = useState<string>(initialVersion?.terms.lateFeeRatePct ?? '0.00');
  const [schMatInstruction, setSchMatInstruction] = useState<'PAYOUT_TO_BANK' | 'RENEW_PRINCIPAL' | 'RENEW_PRINCIPAL_AND_INTEREST'>(
    initialVersion?.terms.maturityInstructionDefault ?? 'PAYOUT_TO_BANK',
  );
  const [schAutoRenew, setSchAutoRenew] = useState<boolean>(initialVersion?.terms.autoRenewOptIn ?? false);
  const [schPartial, setSchPartial] = useState<boolean>(initialVersion?.terms.partialContributions ?? false);
  const [schEarly, setSchEarly] = useState<boolean>(initialVersion?.terms.earlyContributions ?? false);
  const [schLate, setSchLate] = useState<boolean>(initialVersion?.terms.lateContributions ?? true);
  const [schLockIn, setSchLockIn] = useState<number>(3);
  const [schNoIntBefore, setSchNoIntBefore] = useState<number>(6);
  const [schPenaltyPct, setSchPenaltyPct] = useState<string>('2.00');
  const [schClosurePolicyRef, setSchClosurePolicyRef] = useState<string>(
    initialVersion?.terms.closurePolicyRef ?? '',
  );
  const [schTaxPolicyRef, setSchTaxPolicyRef] = useState<string>(
    initialVersion?.terms.taxPolicyRef ?? '',
  );
  const [schDisclosureVersionRef, setSchDisclosureVersionRef] = useState<string>(
    initialVersion?.terms.disclosureVersionRef ?? '',
  );
  const [schTaxTreatment, setSchTaxTreatment] = useState<'SYNTHETIC_NO_WITHHOLDING' | 'APPROVED_WITHHOLDING_POLICY'>(
    initialVersion?.terms.settlementPolicy?.taxTreatment ?? 'APPROVED_WITHHOLDING_POLICY',
  );
  const [schBands, setSchBands] = useState<RateBandDraft[]>(
    initialVersion?.rateBands.length
      ? initialVersion.rateBands
      : [{ minMonths: 12, maxMonths: 36, minAmount: '1000.00', maxAmount: '500000.00', annualRate: '9.000000' }],
  );
  const [schClosureTiers, setSchClosureTiers] = useState<ClosureTierDraft[]>([
    { minMonths: 6, maxMonths: 12, annualRate: '7.00' },
    { minMonths: 13, maxMonths: 36, annualRate: '8.00' },
  ]);

  // Chart Reconciliation (D-S06)
  const [chartOpenedOn, setChartOpenedOn] = useState<string>(businessDate);
  const [chartCsvText, setChartCsvText] = useState<string>('');
  const [chartReviewNotes, setChartReviewNotes] = useState<string>('');
  const [selectedImportId, setSelectedImportId] = useState<string>(data.chartImports[0]?.id ?? '');

  const parsedAllowedTenures = useMemo(
    () =>
      schAllowedTenures
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
    [schAllowedTenures],
  );

  const policyCeilingPct = Number(
    data.policyRevisions.find((r) => r.status === 'ACTIVE')?.maximumRate ??
    data.limits.find((l) => l.approved)?.maximumRate ??
    '100',
  );

  const bandDiagnostics = useMemo(() => {
    const issues: string[] = [];
    if (schBands.length === 0) issues.push('At least 1 rate band is required.');
    for (let i = 0; i < schBands.length; i += 1) {
      const b = schBands[i];
      if (b.minMonths > b.maxMonths) issues.push(`Band #${i + 1}: minMonths > maxMonths`);
      if (Number(b.minAmount) > Number(b.maxAmount)) issues.push(`Band #${i + 1}: minAmount > maxAmount`);
      if (Number(b.annualRate) > policyCeilingPct) {
        issues.push(`Band #${i + 1}: ${b.annualRate}% exceeds cap ${policyCeilingPct}%`);
      }
      for (let j = i + 1; j < schBands.length; j += 1) {
        const o = schBands[j];
        const mOverlap = b.minMonths <= o.maxMonths && o.minMonths <= b.maxMonths;
        const aOverlap = Number(b.minAmount) <= Number(o.maxAmount) && Number(o.minAmount) <= Number(b.maxAmount);
        if (mOverlap && aOverlap) issues.push(`Overlap between Band #${i + 1} and #${j + 1}`);
      }
    }
    if (schLockIn < 3) issues.push('Rule 13(6): minLockInMonths < 3');
    if (schNoIntBefore < 6) issues.push('Rule 13(6): noInterestBeforeMonths < 6');
    if (Number(schPenaltyPct) < 2) issues.push('Rule 13(6): penaltyRateReductionPct < 2.00%');
    for (const tier of schClosureTiers) {
      if (tier.minMonths < schNoIntBefore && Number(tier.annualRate) > 0) {
        issues.push(`Closure tier ${tier.minMonths}–${tier.maxMonths}M has positive rate inside no-interest window`);
      }
    }
    return issues;
  }, [schBands, schLockIn, schNoIntBefore, schPenaltyPct, schClosureTiers, policyCeilingPct]);

  function loadSchemeForEdit(v: DepositsWorkspaceData['productVersions'][number]) {
    setEditVersionId(v.approved ? '' : v.id);
    setSchKind(v.kind === 'RD' ? 'RD' : 'FD');
    setSchCode(v.code);
    setSchName(v.name);
    setSchVersionCode(v.approved ? `${v.versionCode}-next` : v.versionCode);
    setSchFrom(v.effectiveFrom);
    setSchThrough(v.effectiveTo);
    setSchMinMonths(v.terms.minimumMonths);
    setSchMaxMonths(v.terms.maximumMonths);
    setSchAllowedTenures(v.terms.allowedTenures?.join(', ') ?? '');
    setSchMinAmt(v.terms.minimumAmount);
    setSchMaxAmt(v.terms.maximumAmount);
    setSchIncrement(v.terms.amountIncrement ?? '100.00');
    setSchCalc(v.terms.calculation);
    setSchPayoutFreq(v.terms.payoutFrequency);
    setSchFirstContrib(v.terms.firstContribution);
    setSchMonthEnd(v.terms.monthEnd);
    setSchMaturityShift(v.terms.calendar.maturityShift);
    setSchGraceDays(v.terms.graceDays ?? 5);
    setSchLateFeeRate(v.terms.lateFeeRatePct ?? '0.00');
    setSchMatInstruction(v.terms.maturityInstructionDefault ?? 'PAYOUT_TO_BANK');
    setSchAutoRenew(Boolean(v.terms.autoRenewOptIn));
    setSchPartial(Boolean(v.terms.partialContributions));
    setSchEarly(Boolean(v.terms.earlyContributions));
    setSchLate(Boolean(v.terms.lateContributions));
    setSchBands(v.rateBands.map((b) => ({ ...b })));
    onChangeSubTab('builder');
    setBuilderStep(0);
  }

  function buildSchemeDraftPayload() {
    return {
      ...(editVersionId ? { versionId: editVersionId } : {}),
      code: schCode.trim().toLowerCase(),
      name: schName.trim(),
      kind: schKind,
      versionCode: schVersionCode.trim(),
      effectiveFrom: schFrom,
      effectiveThrough: schThrough,
      terms: {
        currency: 'INR' as const,
        minimumMonths: schMinMonths,
        maximumMonths: schMaxMonths,
        ...(parsedAllowedTenures.length > 0 ? { allowedTenures: parsedAllowedTenures } : {}),
        minimumAmount: schMinAmt.trim(),
        maximumAmount: schMaxAmt.trim(),
        ...(schIncrement.trim() ? { amountIncrement: schIncrement.trim() } : {}),
        rateBands: schBands,
        calculation: schCalc,
        rounding: 'HALF_UP' as const,
        contributionFrequency: schKind === 'FD' ? ('LUMP_SUM' as const) : ('MONTHLY' as const),
        firstContribution: schKind === 'FD' ? ('OPENING' as const) : schFirstContrib,
        payoutFrequency: schKind === 'RD' ? ('MATURITY' as const) : schPayoutFreq,
        monthEnd: schMonthEnd,
        calendar: {
          version: 'cal-1',
          holidays: [],
          nonWorkingWeekdays: [],
          maturityShift: schMaturityShift,
          contributionHolidays: 'INCLUDE' as const,
        },
        partialContributions: schKind === 'RD' ? schPartial : false,
        earlyContributions: schKind === 'RD' ? schEarly : false,
        lateContributions: schKind === 'RD' ? schLate : false,
        graceDays: schGraceDays,
        lateFeeRatePct: schLateFeeRate.trim(),
        maturityInstructionDefault: schMatInstruction,
        autoRenewOptIn: schAutoRenew,
        closurePolicyRef: schClosurePolicyRef.trim() || 'cls-rule-13-6',
        taxPolicyRef: schTaxPolicyRef.trim() || 'tax-policy-v1',
        disclosureVersionRef: schDisclosureVersionRef.trim() || 'disc-v1',
        settlementPolicy: {
          taxTreatment: schTaxTreatment,
          evidenceHash: '0'.repeat(64),
          prematureClosure: {
            minLockInMonths: schLockIn,
            noInterestBeforeMonths: schNoIntBefore,
            penaltyRateReductionPct: schPenaltyPct.trim(),
            elapsedRates: schClosureTiers.map((t) => ({
              fromMonths: t.minMonths,
              toMonths: t.maxMonths,
              annualRate: t.annualRate,
            })),
          },
        },
      },
    };
  }

  async function saveOrSubmitScheme(submitAfterSave: boolean) {
    const draft = buildSchemeDraftPayload();
    const saved = await runCommand(
      { command: 'saveSchemeDraft', draft },
      submitAfterSave ? { silent: true } : { successMessage: copy.dividendSaved },
    );
    if (!saved) return;
    const savedId = typeof saved.id === 'string' ? saved.id : editVersionId;
    if (savedId) setEditVersionId(savedId);
    if (submitAfterSave && savedId) {
      await runCommand(
        { command: 'submitSchemeVersion', versionId: savedId },
        { successMessage: d.approvalRecordedBadge },
      );
    }
  }

  const builderSteps = [
    d.stepBasics,
    d.stepAmountsTenure,
    d.stepRatesCalc,
    d.stepPaymentsCalendar,
    d.stepClosureMaturity,
    d.stepEligibilityDocs,
    d.stepPreviewSubmit,
  ];

  const pendingRevisions = data.policyRevisions.filter((r) => ['SUBMITTED', 'PENDING_REVIEW'].includes(r.status));
  const pendingSchemes = data.productVersions.filter((v) => ['SUBMITTED', 'PENDING_REVIEW'].includes(v.status));
  const selectedImport = data.chartImports.find((c) => c.id === selectedImportId) ?? data.chartImports[0] ?? null;

  const contextualHref = (route: string) => {
    const [base, existingQuery] = route.split('?');
    const params = new URLSearchParams(existingQuery ?? '');
    if (!params.has('branch')) params.set('branch', activeBranchId);
    if (!params.has('lang')) params.set('lang', language);
    if (!params.has('returnTo')) {
      params.set('returnTo', `/nidhi/app/deposits?tab=schemes&sub=readiness&branch=${encodeURIComponent(activeBranchId)}&lang=${encodeURIComponent(language)}`);
    }
    return `${base}?${params.toString()}`;
  };

  const renderReadinessAction = (chk: DepositsWorkspaceData['readiness']['rows'][number]) => {
    const label = d[chk.actionLabelKey as keyof typeof d] ?? d.openActionLabel;
    if (chk.actionRoute.startsWith('/nidhi/app/deposits?tab=schemes&sub=')) {
      const qs = new URLSearchParams(chk.actionRoute.split('?')[1] ?? '');
      const targetSub = (qs.get('sub') ?? 'readiness') as SetupSubTabId;
      const targetKind = qs.get('kind');
      return (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            if (targetKind === 'FD' || targetKind === 'RD') switchBuilderKind(targetKind);
            onChangeSubTab(targetSub);
          }}
        >
          {label}
        </button>
      );
    }
    return (
      <Link className="btn btn-secondary btn-sm" href={contextualHref(chk.actionRoute)}>
        {label}
      </Link>
    );
  };

  const rule14Row = data.readiness.rows.find((r) => r.code === 'RULE_14_RESERVE');

  const switchBuilderKind = (nextKind: 'FD' | 'RD') => {
    setSchKind(nextKind);
    setEditVersionId('');
    if (nextKind === 'RD') {
      if (!schCode || schCode.startsWith('fd-')) setSchCode('rd-std-01');
      if (!schName || schName === 'Monthly Income Fixed Deposit') setSchName('Standard Recurring Deposit');
    } else {
      if (!schCode || schCode.startsWith('rd-')) setSchCode('fd-mth-01');
      if (!schName || schName === 'Standard Recurring Deposit') setSchName('Monthly Income Fixed Deposit');
    }
  };

  return (
    <div className="workspace-stack">
      <div className="dep-subnav" role="tablist" aria-label={d.tabSchemesSettings}>
        {([
          ['readiness', d.subReadiness],
          ['policy', d.subPolicy],
          ['catalogue', d.subCatalogue],
          ['builder', d.subBuilder],
          ['charts', d.subCharts],
          ['review', `${d.subReview} (${pendingRevisions.length + pendingSchemes.length})`],
        ] as [SetupSubTabId, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            className={`btn btn-sm ${subTab === id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => onChangeSubTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* D-S02: Operational Readiness */}
      {subTab === 'readiness' && (
        <div className="workspace-stack">
          <div className="dep-grid-3">
            <div className="dep-card">
              <span className="dep-eyebrow">{d.assessSandboxLabel}</span>
              <strong>{d.assessSandboxTitle}</strong>
              <div className="dep-cardhead">
                <StatusBadge status={data.readiness.assessments.sandboxConfiguration.ready ? 'APPROVED' : 'PENDING'} label={data.readiness.assessments.sandboxConfiguration.ready ? d.readyBadge : d.actionNeededBadge} />
                <small className="workspace-cell-secondary">
                  {data.readiness.assessments.sandboxConfiguration.isSyntheticData ? d.syntheticFixtureActiveNote : d.productionCandidateNote}
                </small>
              </div>
            </div>
            <div className="dep-card">
              <span className="dep-eyebrow">{d.assessStatutoryLabel}</span>
              <strong>{d.assessStatutoryTitle}</strong>
              <div className="dep-cardhead">
                <StatusBadge status={data.readiness.assessments.statutoryCompliance.ready ? 'APPROVED' : 'BLOCKED'} label={data.readiness.assessments.statutoryCompliance.ready ? d.readyBadge : d.actionNeededBadge} />
                <small className="workspace-cell-secondary">
                  {data.readiness.assessments.statutoryCompliance.blockingReasons.join(', ') || d.allChecksPassedNote}
                </small>
              </div>
            </div>
            <div className="dep-card">
              <span className="dep-eyebrow">{d.assessProductLabel}</span>
              <strong>FD / RD</strong>
              <div className="dep-cardhead">
                <StatusBadge status={data.readiness.fdReady && data.readiness.rdReady ? 'APPROVED' : 'PENDING'} label={`FD ${data.readiness.fdReady ? 'OK' : 'NO'} · RD ${data.readiness.rdReady ? 'OK' : 'NO'}`} />
                <small className="workspace-cell-secondary">
                  Config: FD {data.readiness.fdConfigReady ? 'OK' : 'NO'} · RD {data.readiness.rdConfigReady ? 'OK' : 'NO'}
                </small>
              </div>
            </div>
            <div className="dep-card">
              <span className="dep-eyebrow">{d.assessExecutionLabel}</span>
              <strong>{d.assessExecutionTitle}</strong>
              <div className="dep-cardhead">
                <StatusBadge status={data.readiness.assessments.financialExecutionAuthorization.sandboxAuthorized ? 'APPROVED' : 'PENDING'} label={d.sandboxOnlyLabel} />
                <small className="workspace-cell-secondary">{data.readiness.assessments.financialExecutionAuthorization.reason}</small>
              </div>
            </div>
            <div className="dep-card">
              <span className="dep-eyebrow">{d.assessProductionLabel}</span>
              <strong>{d.assessProductionTitle}</strong>
              <div className="dep-cardhead">
                <StatusBadge status="BLOCKED" label="NO-GO" />
                <small className="workspace-cell-secondary">
                  {data.readiness.assessments.productionRelease.blockingReasons.slice(0, 3).join(', ')}
                </small>
              </div>
            </div>
          </div>

          {rule14Row?.rule14Details && (
            <div className="dep-card">
              <div className="dep-cardhead">
                <h3>{d.depReadyRule14Reserve}</h3>
                <StatusBadge
                  status={rule14Row.rule14Details.complianceResult === 'COMPLIANT' ? 'APPROVED' : 'BLOCKED'}
                  label={rule14Row.rule14Details.complianceResult}
                />
              </div>
              <dl className="nidhi-kv-grid">
                <div className="nidhi-kv-item"><dt>{d.rule14RefDateLabel}</dt><dd>{rule14Row.rule14Details.expectedRule14RefDate} ({d.actualLabel}: {rule14Row.rule14Details.actualRule14RefDate ?? '—'})</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14CalendarLabel}</dt><dd>{rule14Row.rule14Details.approvedWorkingDaysCalendar ? `${d.verifiedLabel} (${rule14Row.rule14Details.workingDaysCountInMonth})` : d.missingLabel}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14RefDepositsLabel}</dt><dd>{formatDepositInr(language, rule14Row.rule14Details.referenceDepositsOutstanding)}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14RequiredReserveLabel}</dt><dd>{formatDepositInr(language, rule14Row.rule14Details.requiredReserve)}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14ActualReserveLabel}</dt><dd>{formatDepositInr(language, rule14Row.rule14Details.actualEligibleReserve)}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14ShortfallExcessLabel}</dt><dd>{Number(rule14Row.rule14Details.reserveShortfall) > 0 ? `-${formatDepositInr(language, rule14Row.rule14Details.reserveShortfall)}` : `+${formatDepositInr(language, rule14Row.rule14Details.reserveExcess)}`}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14EvidenceLabel}</dt><dd>{rule14Row.rule14Details.evidenceValid ? d.verifiedLabel : d.missingOrExpiredLabel} {rule14Row.rule14Details.isSyntheticTraining ? `(${d.sandboxOnlyLabel})` : ''}</dd></div>
                <div className="nidhi-kv-item"><dt>{d.rule14LedgerReconciledLabel}</dt><dd>{rule14Row.rule14Details.ledgerReconciled ? d.reconciledLabel : d.mismatchLabel}</dd></div>
              </dl>
            </div>
          )}

          <div className="dep-card">
            <div className="dep-cardhead">
              <h2>{d.setupChecklistTitle}</h2>
              <StatusBadge status={data.readiness.fdReady && data.readiness.rdReady ? 'APPROVED' : 'PENDING'} label={data.readiness.fdReady && data.readiness.rdReady ? d.readyBadge : d.actionNeededBadge} />
            </div>
            <div className="nidhi-table-scroll">
              <table className="nidhi-table">
                <thead>
                  <tr>
                    <th>{d.requirementCol}</th>
                    <th>{copy.statusLabel}</th>
                    <th>{d.responsibleCol}</th>
                    <th>{d.nextActionCol}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.readiness.rows.map((chk) => {
                    const titleText = (d as Record<string, string>)[chk.titleKey] ?? chk.code;
                    return (
                      <tr key={chk.code}>
                        <td>
                          <div className="workspace-cell-primary">{titleText}</div>
                          {chk.explanation && <div className="workspace-cell-secondary">{chk.explanation}</div>}
                          <div className="workspace-cell-secondary"><strong>{d.observedLabel}:</strong> {chk.observedValue} · <strong>{d.requiredLabel}:</strong> {chk.requiredValue}</div>
                          {chk.missingInfo && chk.missingInfo.length > 0 && (
                            <div className="workspace-cell-secondary" style={{ color: 'var(--danger)' }}>
                              <strong>{d.missingInfoLabel}:</strong> {chk.missingInfo.join(' · ')}
                            </div>
                          )}
                          {chk.pendingTaskId && (
                            <div className="workspace-cell-secondary">
                              <strong>{d.pendingRefLabel}:</strong> <code>{chk.pendingTaskId}</code>
                            </div>
                          )}
                        </td>
                        <td>
                          <StatusBadge
                            status={chk.status === 'ACTIVE' ? 'APPROVED' : chk.status === 'PENDING_REVIEW' ? 'PENDING' : 'BLOCKED'}
                            label={chk.status}
                          />
                        </td>
                        <td>{chk.responsibleRole}</td>
                        <td>{renderReadinessAction(chk)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* D-S03: Company Deposit Policy & Limits */}
      {subTab === 'policy' && (
        <div className="dep-grid-2">
          <div className="dep-card">
            <div className="dep-cardhead">
              <h2>{d.policyEditorTitle}</h2>
              <StatusBadge
                status={activeRevision?.status === 'ACTIVE' ? 'APPROVED' : 'PENDING'}
                label={activeRevision?.status ?? copy.policyPending}
              />
            </div>
            <p className="workspace-cell-secondary">{d.policyCapCeilingInfo}</p>
            <div className="workspace-form-grid">
              <label className="workspace-field">
                <span>{d.effectiveFromLabel}</span>
                <input type="date" className="form-control" value={polFrom} onChange={(e) => setPolFrom(e.target.value)} />
              </label>
              <label className="workspace-field">
                <span>{d.effectiveToLabel}</span>
                <input type="date" className="form-control" value={polTo} onChange={(e) => setPolTo(e.target.value)} />
              </label>
              <label className="workspace-field">
                <span>{d.minFdMonthsLabel}</span>
                <input type="number" min={1} max={120} className="form-control" value={polMinFd} onChange={(e) => setPolMinFd(Number(e.target.value))} />
              </label>
              <label className="workspace-field">
                <span>{d.minRdMonthsLabel}</span>
                <input type="number" min={1} max={120} className="form-control" value={polMinRd} onChange={(e) => setPolMinRd(Number(e.target.value))} />
              </label>
              <label className="workspace-field">
                <span>{d.maxMonthsLabel}</span>
                <input type="number" min={1} max={120} className="form-control" value={polMaxMonths} onChange={(e) => setPolMaxMonths(Number(e.target.value))} />
              </label>
              <label className="workspace-field">
                <span>{d.maxRatePctLabel}</span>
                <input className="form-control" inputMode="decimal" value={polMaxRate} onChange={(e) => setPolMaxRate(e.target.value)} />
              </label>
              <label className="workspace-field">
                <span>{d.maxLiabilityCapLabel}</span>
                <input className="form-control" inputMode="decimal" value={polMaxLiab} onChange={(e) => setPolMaxLiab(e.target.value)} />
              </label>
              <label className="workspace-field">
                <span>{copy.notesLabel}</span>
                <input className="form-control" value={polNotes} onChange={(e) => setPolNotes(e.target.value)} />
              </label>
            </div>
            {reviewerRole === 'maker' && (
              <div className="workspace-row-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={async () => {
                    const res = await runCommand(
                      {
                        command: 'savePolicyRevisionDraft',
                        draft: {
                          ...(policyRevId && activeRevision?.status === 'DRAFT' ? { revisionId: policyRevId } : {}),
                          policyVersionId: activeRevision?.policyVersionId ?? data.activePolicyVersionId ?? '',
                          effectiveFrom: polFrom,
                          effectiveTo: polTo,
                          minimumFdMonths: polMinFd,
                          minimumRdMonths: polMinRd,
                          maximumMonths: polMaxMonths,
                          maximumRate: polMaxRate,
                          maximumDepositLiability: polMaxLiab,
                          notes: polNotes,
                        },
                      },
                      { successMessage: copy.dividendSaved },
                    );
                    if (res && typeof res.id === 'string') setPolicyRevId(res.id);
                  }}
                >
                  {d.saveDraftBtn}
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    const saved = await runCommand(
                      {
                        command: 'savePolicyRevisionDraft',
                        draft: {
                          ...(policyRevId && activeRevision?.status === 'DRAFT' ? { revisionId: policyRevId } : {}),
                          policyVersionId: activeRevision?.policyVersionId ?? data.activePolicyVersionId ?? '',
                          effectiveFrom: polFrom,
                          effectiveTo: polTo,
                          minimumFdMonths: polMinFd,
                          minimumRdMonths: polMinRd,
                          maximumMonths: polMaxMonths,
                          maximumRate: polMaxRate,
                          maximumDepositLiability: polMaxLiab,
                          notes: polNotes,
                        },
                      },
                      { silent: true },
                    );
                    const id = typeof saved?.id === 'string' ? saved.id : policyRevId;
                    if (id) {
                      setPolicyRevId(id);
                      await runCommand({ command: 'submitPolicyRevision', revisionId: id }, { successMessage: d.approvalRecordedBadge });
                    }
                  }}
                >
                  {d.submitForReviewBtn}
                </button>
              </div>
            )}
          </div>

          <div className="dep-card">
            <h3>{d.subPolicy} History ({data.policyRevisions.length})</h3>
            <div className="nidhi-table-scroll">
              <table className="nidhi-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>{d.maxMonthsLabel}</th>
                    <th>{d.maxRatePctLabel}</th>
                    <th>{d.maxLiabilityCapLabel}</th>
                    <th>{copy.statusLabel}</th>
                    <th>{copy.customerActionsLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.policyRevisions.map((r) => (
                    <tr key={r.id}>
                      <td>v{r.revisionNumber}</td>
                      <td>{r.minimumFdMonths}/{r.minimumRdMonths}–{r.maximumMonths}M</td>
                      <td>{Number(r.maximumRate).toFixed(2)}%</td>
                      <td>{formatDepositInr(language, r.maximumDepositLiability)}</td>
                      <td><StatusBadge status={r.status === 'ACTIVE' ? 'APPROVED' : r.status} label={r.status} /></td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setPolicyRevId(r.id);
                            setPolFrom(r.effectiveFrom);
                            setPolTo(r.effectiveTo);
                            setPolMinFd(r.minimumFdMonths);
                            setPolMinRd(r.minimumRdMonths);
                            setPolMaxMonths(r.maximumMonths);
                            setPolMaxRate(Number(r.maximumRate).toFixed(2));
                            setPolMaxLiab(r.maximumDepositLiability);
                            setPolNotes(r.notes ?? '');
                          }}
                        >
                          {copy.policyInspectBtn}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* D-S04: Scheme Catalogue */}
      {subTab === 'catalogue' && (
        <div className="dep-card">
          <div className="dep-cardhead">
            <h2>{d.subCatalogue} ({data.productVersions.length})</h2>
            <div className="workspace-row-actions">
              {reviewerRole === 'maker' && (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => { setEditVersionId(''); setSchKind('RD'); setSchCode('rd-std-01'); onChangeSubTab('builder'); }}
                  >
                    + RD {d.subBuilder}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => { setEditVersionId(''); setSchKind('FD'); setSchCode('fd-mth-01'); onChangeSubTab('builder'); }}
                  >
                    + FD {d.subBuilder}
                  </button>
                </>
              )}
              <Link className="btn btn-secondary btn-sm" href={`${NIDHI_CUSTOMER_LENDING_PATH}?branch=${encodeURIComponent(activeBranchId)}`}>
                {d.goToLendingBtn}
              </Link>
            </div>
          </div>

          <div className="nidhi-table-scroll">
            <table className="nidhi-table">
              <thead>
                <tr>
                  <th>{d.schemeNameLabel}</th>
                  <th>{copy.customerTraceKindLabel}</th>
                  <th>{d.tenureLabel}</th>
                  <th>{d.rateBandsHeading}</th>
                  <th>{d.payoutFrequencyLabel}</th>
                  <th>{copy.statusLabel}</th>
                  <th>{copy.customerActionsLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.productVersions.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="workspace-cell-primary">{v.name}</div>
                      <div className="workspace-cell-secondary">{v.code} · {v.versionCode}</div>
                    </td>
                    <td>{v.kind}</td>
                    <td>{v.terms.allowedTenures?.join(', ') || `${v.terms.minimumMonths}–${v.terms.maximumMonths}M`}</td>
                    <td>{v.rateBands.map((b) => `${Number(b.annualRate).toFixed(2)}%`).join(' / ')}</td>
                    <td>{v.terms.payoutFrequency}</td>
                    <td><StatusBadge status={v.approved ? 'APPROVED' : v.status} label={v.status} /></td>
                    <td>
                      <div className="workspace-row-actions">
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => loadSchemeForEdit(v)}>
                          {v.approved ? d.cloneAsNewVersionBtn : d.subBuilder}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* D-S05: 7-Step Scheme Builder */}
      {subTab === 'builder' && (
        <div className="workspace-stack">
          <div className="dep-cardhead">
            <div>
              <h2>{d.schemeBuilderTitle}</h2>
              <p className="workspace-cell-secondary">{d.schemeBuilderSub}</p>
            </div>
            <div className="workspace-row-actions">
              <button type="button" className={`btn btn-sm ${schKind === 'FD' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => switchBuilderKind('FD')}>FD</button>
              <button type="button" className={`btn btn-sm ${schKind === 'RD' ? 'btn-primary' : 'btn-secondary'}`} onClick={() => switchBuilderKind('RD')}>RD</button>
            </div>
          </div>

          <StepTimeline
            variant="horizontal-stepper"
            size="md"
            tone="primary"
            ariaLabel={d.schemeBuilderTitle}
            steps={builderSteps.map((label, idx): StepTimelineItem => ({
              id: `scheme-step-${idx}`,
              label,
              icon: ['badge', 'tune', 'percent', 'calendar_month', 'rule', 'policy', 'fact_check'][idx],
              status: builderStep === idx
                ? 'active'
                : idx === 6 && bandDiagnostics.length > 0
                  ? 'attention'
                  : idx < builderStep
                    ? 'done'
                    : 'pending',
              onSelect: () => setBuilderStep(idx),
            }))}
          />

          <div className="nidhi-onboarding-layout">
            <PanelCard
              variant="elevated"
              size="lg"
              icon={['badge', 'tune', 'percent', 'calendar_month', 'rule', 'policy', 'fact_check'][builderStep]}
              iconTone="primary"
              title={`${builderStep + 1}. ${builderSteps[builderStep]}`}
              subtitle={`${builderStep + 1} / ${builderSteps.length}`}
            >
              <div className="workspace-stack">

              {builderStep === 0 && (
                <div className="workspace-form-grid">
                  <label className="workspace-field"><span>{d.schemeNameLabel}</span>
                    <input className="form-control" value={schName} onChange={(e) => setSchName(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.schemeCodeLabel}</span>
                    <input className="form-control" value={schCode} onChange={(e) => setSchCode(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.versionCodeLabel}</span>
                    <input className="form-control" value={schVersionCode} onChange={(e) => setSchVersionCode(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.effectiveFromLabel}</span>
                    <input type="date" className="form-control" value={schFrom} onChange={(e) => setSchFrom(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.effectiveToLabel}</span>
                    <input type="date" className="form-control" value={schThrough} onChange={(e) => setSchThrough(e.target.value)} /></label>
                </div>
              )}

              {builderStep === 1 && (
                <div className="workspace-form-grid">
                  <label className="workspace-field"><span>{d.minMonthsShort}</span>
                    <input type="number" min={1} className="form-control" value={schMinMonths} onChange={(e) => setSchMinMonths(Number(e.target.value))} /></label>
                  <label className="workspace-field"><span>{d.maxMonthsShort}</span>
                    <input type="number" min={1} className="form-control" value={schMaxMonths} onChange={(e) => setSchMaxMonths(Number(e.target.value))} /></label>
                  <label className="workspace-field"><span>{d.allowedTenuresLabel}</span>
                    <input className="form-control" value={schAllowedTenures} onChange={(e) => setSchAllowedTenures(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.minAmountShort}</span>
                    <input className="form-control" value={schMinAmt} onChange={(e) => setSchMinAmt(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.maxAmountShort}</span>
                    <input className="form-control" value={schMaxAmt} onChange={(e) => setSchMaxAmt(e.target.value)} /></label>
                  <label className="workspace-field"><span>{d.amountIncrementLabel}</span>
                    <input className="form-control" value={schIncrement} onChange={(e) => setSchIncrement(e.target.value)} /></label>
                </div>
              )}

              {builderStep === 2 && (
                <div className="workspace-stack">
                  <label className="workspace-field"><span>{copy.customerCalcTraceTab}</span>
                    <select className="form-control" value={schCalc} onChange={(e) => setSchCalc(e.target.value as typeof schCalc)}>
                      <option value="SIMPLE_ACTUAL_365">SIMPLE_ACTUAL_365</option>
                      <option value="COMPOUND_QUARTERLY_ACTUAL_365">COMPOUND_QUARTERLY_ACTUAL_365</option>
                      <option value="SIMPLE_EQUAL_MONTHS">SIMPLE_EQUAL_MONTHS</option>
                    </select>
                  </label>
                  <div className="dep-cardhead">
                    <strong>{d.rateBandsHeading}</strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setSchBands((prev) => [
                          ...prev,
                          { minMonths: schMinMonths, maxMonths: schMaxMonths, minAmount: schMinAmt, maxAmount: schMaxAmt, annualRate: '9.000000' },
                        ])
                      }
                    >
                      + {d.addBandBtn}
                    </button>
                  </div>
                  <div className="nidhi-table-scroll">
                    <table className="nidhi-table">
                      <thead>
                        <tr>
                          <th>{d.minMonthsShort}</th>
                          <th>{d.maxMonthsShort}</th>
                          <th>{d.minAmountShort}</th>
                          <th>{d.maxAmountShort}</th>
                          <th>{d.annualRateShort}</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {schBands.map((band, idx) => (
                          <tr key={idx}>
                            <td><input type="number" className="form-control" value={band.minMonths} onChange={(e) => setSchBands((p) => p.map((x, i) => i === idx ? { ...x, minMonths: Number(e.target.value) } : x))} /></td>
                            <td><input type="number" className="form-control" value={band.maxMonths} onChange={(e) => setSchBands((p) => p.map((x, i) => i === idx ? { ...x, maxMonths: Number(e.target.value) } : x))} /></td>
                            <td><input className="form-control" value={band.minAmount} onChange={(e) => setSchBands((p) => p.map((x, i) => i === idx ? { ...x, minAmount: e.target.value } : x))} /></td>
                            <td><input className="form-control" value={band.maxAmount} onChange={(e) => setSchBands((p) => p.map((x, i) => i === idx ? { ...x, maxAmount: e.target.value } : x))} /></td>
                            <td><input className="form-control" value={band.annualRate} onChange={(e) => setSchBands((p) => p.map((x, i) => i === idx ? { ...x, annualRate: e.target.value } : x))} /></td>
                            <td>
                              {schBands.length > 1 && (
                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSchBands((p) => p.filter((_, i) => i !== idx))}>
                                  {d.removeBandBtn}
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {builderStep === 3 && (
                <div className="workspace-form-grid">
                  <label className="workspace-field"><span>{d.payoutFrequencyLabel}</span>
                    <select className="form-control" value={schKind === 'RD' ? 'MATURITY' : schPayoutFreq} disabled={schKind === 'RD'} onChange={(e) => setSchPayoutFreq(e.target.value as typeof schPayoutFreq)}>
                      <option value="MATURITY">MATURITY</option>
                      <option value="MONTHLY">MONTHLY</option>
                      <option value="QUARTERLY">QUARTERLY</option>
                      <option value="ANNUALLY">ANNUALLY</option>
                    </select></label>
                  <label className="workspace-field"><span>{d.firstContributionLabel}</span>
                    <select className="form-control" value={schKind === 'FD' ? 'OPENING' : schFirstContrib} disabled={schKind === 'FD'} onChange={(e) => setSchFirstContrib(e.target.value as typeof schFirstContrib)}>
                      <option value="OPENING">OPENING</option>
                      <option value="NEXT_DUE">NEXT_DUE</option>
                    </select></label>
                  <label className="workspace-field"><span>{d.monthEndRuleLabel}</span>
                    <select className="form-control" value={schMonthEnd} onChange={(e) => setSchMonthEnd(e.target.value as typeof schMonthEnd)}>
                      <option value="CLAMP">CLAMP</option>
                      <option value="PRESERVE_END">PRESERVE_END</option>
                    </select></label>
                  <label className="workspace-field"><span>{d.maturityShiftLabel}</span>
                    <select className="form-control" value={schMaturityShift} onChange={(e) => setSchMaturityShift(e.target.value as typeof schMaturityShift)}>
                      <option value="NEXT_WORKING_DAY">NEXT_WORKING_DAY</option>
                      <option value="NONE">NONE</option>
                    </select></label>
                  {schKind === 'RD' && (
                    <>
                      <label className="workspace-field"><span>{d.graceDaysLabel}</span>
                        <input type="number" min={0} max={30} className="form-control" value={schGraceDays} onChange={(e) => setSchGraceDays(Number(e.target.value))} /></label>
                      <label className="workspace-field"><span>{d.lateFeeRateLabel}</span>
                        <input className="form-control" value={schLateFeeRate} onChange={(e) => setSchLateFeeRate(e.target.value)} /></label>
                      <label><input type="checkbox" checked={schPartial} onChange={(e) => setSchPartial(e.target.checked)} /> {d.partialContribLabel}</label>
                      <label><input type="checkbox" checked={schEarly} onChange={(e) => setSchEarly(e.target.checked)} /> {d.earlyContribLabel}</label>
                      <label><input type="checkbox" checked={schLate} onChange={(e) => setSchLate(e.target.checked)} /> {d.lateContribLabel}</label>
                    </>
                  )}
                </div>
              )}

              {builderStep === 4 && (
                <div className="workspace-stack">
                  <div className="workspace-form-grid">
                    <label className="workspace-field"><span>{d.minLockInMonthsLabel}</span>
                      <input type="number" min={3} className="form-control" value={schLockIn} onChange={(e) => setSchLockIn(Number(e.target.value))} /></label>
                    <label className="workspace-field"><span>{d.noInterestBeforeMonthsLabel}</span>
                      <input type="number" min={6} className="form-control" value={schNoIntBefore} onChange={(e) => setSchNoIntBefore(Number(e.target.value))} /></label>
                    <label className="workspace-field"><span>{d.penaltyReductionPctLabel}</span>
                      <input className="form-control" value={schPenaltyPct} onChange={(e) => setSchPenaltyPct(e.target.value)} /></label>
                    <label className="workspace-field"><span>{d.maturityInstructionLabel}</span>
                      <select className="form-control" value={schMatInstruction} onChange={(e) => setSchMatInstruction(e.target.value as typeof schMatInstruction)}>
                        <option value="PAYOUT_TO_BANK">PAYOUT_TO_BANK</option>
                        <option value="RENEW_PRINCIPAL">RENEW_PRINCIPAL</option>
                        <option value="RENEW_PRINCIPAL_AND_INTEREST">RENEW_PRINCIPAL_AND_INTEREST</option>
                      </select></label>
                    <label><input type="checkbox" checked={schAutoRenew} onChange={(e) => setSchAutoRenew(e.target.checked)} /> {d.autoRenewOptInLabel}</label>
                  </div>
                  <div className="dep-cardhead">
                    <strong>{d.closureScheduleHeading}</strong>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSchClosureTiers((p) => [...p, { minMonths: 6, maxMonths: 12, annualRate: '6.00' }])}>
                      + {d.addTierBtn}
                    </button>
                  </div>
                  <div className="nidhi-table-scroll">
                    <table className="nidhi-table">
                      <thead><tr><th>{d.minMonthsShort}</th><th>{d.maxMonthsShort}</th><th>{d.annualRateShort}</th><th></th></tr></thead>
                      <tbody>
                        {schClosureTiers.map((tier, idx) => (
                          <tr key={idx}>
                            <td><input type="number" className="form-control" value={tier.minMonths} onChange={(e) => setSchClosureTiers((p) => p.map((x, i) => i === idx ? { ...x, minMonths: Number(e.target.value) } : x))} /></td>
                            <td><input type="number" className="form-control" value={tier.maxMonths} onChange={(e) => setSchClosureTiers((p) => p.map((x, i) => i === idx ? { ...x, maxMonths: Number(e.target.value) } : x))} /></td>
                            <td><input className="form-control" value={tier.annualRate} onChange={(e) => setSchClosureTiers((p) => p.map((x, i) => i === idx ? { ...x, annualRate: e.target.value } : x))} /></td>
                            <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setSchClosureTiers((p) => p.filter((_, i) => i !== idx))}>{d.removeBandBtn}</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {builderStep === 5 && (
                <div className="workspace-stack">
                  <div className="workspace-form-grid">
                    <label className="workspace-field">
                      <span>{d.closurePolicyRefLabel}</span>
                      <input className="form-control" value={schClosurePolicyRef} placeholder="e.g. cls-fd-rule13-6" onChange={(e) => setSchClosurePolicyRef(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{d.taxPolicyRefLabel}</span>
                      <input className="form-control" value={schTaxPolicyRef} placeholder="e.g. tax-2026-res" onChange={(e) => setSchTaxPolicyRef(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{d.disclosureRefLabel}</span>
                      <input className="form-control" value={schDisclosureVersionRef} placeholder="e.g. disc-fd-std" onChange={(e) => setSchDisclosureVersionRef(e.target.value)} />
                    </label>
                    <label className="workspace-field">
                      <span>{d.certTemplateLabel}</span>
                      <select className="form-control" value={schTaxTreatment} onChange={(e) => setSchTaxTreatment(e.target.value as 'SYNTHETIC_NO_WITHHOLDING' | 'APPROVED_WITHHOLDING_POLICY')}>
                        <option value="APPROVED_WITHHOLDING_POLICY">APPROVED_WITHHOLDING_POLICY</option>
                        <option value="SYNTHETIC_NO_WITHHOLDING">SYNTHETIC_NO_WITHHOLDING</option>
                      </select>
                    </label>
                  </div>
                  <div className="dep-callout">
                    <span>{copy.ph3WorkspaceSubtitle} <Link href={`/nidhi/app/company/setup?phase=3&branch=${encodeURIComponent(activeBranchId)}`}>{copy.ph3PhaseSwitch3}</Link></span>
                  </div>
                </div>
              )}

              {builderStep === 6 && (
                <div className="workspace-stack">
                  <h4>{d.bandDiagnosticsTitle}</h4>
                  {bandDiagnostics.length === 0 ? (
                    <div className="dep-callout"><span>{d.bandDiagnosticsOk}</span></div>
                  ) : (
                    <div className="dep-callout dep-callout--danger">
                      <ul>{bandDiagnostics.map((msg) => <li key={msg}>{msg}</li>)}</ul>
                    </div>
                  )}
                  {reviewerRole === 'maker' && (
                    <div className="workspace-row-actions">
                      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void saveOrSubmitScheme(false)}>
                        {d.saveDraftBtn}
                      </button>
                      <button type="button" className="btn btn-primary" disabled={busy || bandDiagnostics.length > 0} onClick={() => void saveOrSubmitScheme(true)}>
                        {d.submitForReviewBtn}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="nidhi-wizard-footer">
                <ActionButton
                  type="button"
                  variant="outline-pill"
                  size="md"
                  icon="arrow_back"
                  disabled={builderStep === 0}
                  onClick={() => setBuilderStep((s) => Math.max(0, s - 1))}
                >
                  {d.backBtn}
                </ActionButton>
                <div className="workspace-row-actions">
                  {reviewerRole === 'maker' && builderStep < 6 && (
                    <ActionButton
                      type="button"
                      variant="outline-pill"
                      size="md"
                      icon="save"
                      disabled={busy}
                      onClick={() => void saveOrSubmitScheme(false)}
                    >
                      {d.saveDraftBtn}
                    </ActionButton>
                  )}
                  {builderStep < 6 && (
                    <ActionButton
                      type="button"
                      variant="primary-pill"
                      size="md"
                      trailingIcon="arrow_forward"
                      onClick={() => setBuilderStep((s) => Math.min(6, s + 1))}
                    >
                      {d.nextBtn}
                    </ActionButton>
                  )}
                </div>
              </div>
              </div>
            </PanelCard>

            <PanelCard
              variant="tinted"
              size="md"
              icon="savings"
              iconTone="primary"
              title={schName}
              subtitle={d.schemeNameLabel}
            >
              <div className="nidhi-onboarding-sidebar-card">
                <div className="nidhi-onboarding-sidebar-card__hero">
                  <ProgressCircle
                    value={Math.round(((builderStep + 1) / builderSteps.length) * 100)}
                    label={`${builderStep + 1} / ${builderSteps.length}`}
                    sublabel={builderSteps[builderStep]}
                    size="md"
                    tone="primary"
                  />
                </div>
                <div className="dep-kv-rows">
                  <div className="dep-kv-row"><span>{copy.customerTraceKindLabel}</span><strong>{schKind}</strong></div>
                  <div className="dep-kv-row"><span>{d.schemeCodeLabel}</span><strong>{schCode}:{schVersionCode}</strong></div>
                  <div className="dep-kv-row"><span>{d.rateBandsHeading}</span><strong>{schBands.length}</strong></div>
                  <div className="dep-kv-row"><span>{d.payoutFrequencyLabel}</span><strong>{schKind === 'RD' ? 'MATURITY' : schPayoutFreq}</strong></div>
                  <div className="dep-kv-row"><span>{d.bandDiagnosticsTitle}</span><StatusBadge status={bandDiagnostics.length === 0 ? 'APPROVED' : 'BLOCKED'} label={bandDiagnostics.length === 0 ? d.readyBadge : String(bandDiagnostics.length)} /></div>
                </div>
                {bandDiagnostics.length > 0 && (
                  <InlineNotice tone="danger" message={bandDiagnostics[0]} />
                )}
              </div>
            </PanelCard>
          </div>
        </div>
      )}

      {/* D-S06: Maturity Chart Import & Reconciliation */}
      {subTab === 'charts' && (
        <div className="workspace-stack">
          <div className="dep-card">
            <h2>{d.chartImportTitle}</h2>
            <p className="workspace-cell-secondary">{d.chartImportSub}</p>
            <div className="workspace-form-grid">
              <label className="workspace-field"><span>{d.openingDateLabel}</span>
                <input type="date" className="form-control" value={chartOpenedOn} onChange={(e) => setChartOpenedOn(e.target.value)} /></label>
              <label className="workspace-field workspace-field--full"><span>CSV</span>
                <textarea className="form-control" rows={3} value={chartCsvText} onChange={(e) => setChartCsvText(e.target.value)} placeholder="amount,tenure,rate,maturity" /></label>
            </div>
            {reviewerRole === 'maker' && (
              <div className="workspace-row-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    const res = await runCommand({
                      command: 'stageChartImport',
                      input: {
                        kind: 'RD',
                        fileName: chartCsvText.trim() ? 'custom-chart.csv' : 'TRIAL_SHEET_RECURRING.xlsx',
                        sheetName: chartCsvText.trim() ? 'CSV' : 'RECURRING',
                        openedOn: chartOpenedOn,
                        sourceMode: chartCsvText.trim() ? 'CSV' : 'WORKBOOK_CANDIDATE',
                        ...(chartCsvText.trim() ? { csvText: chartCsvText.trim() } : {}),
                      },
                    }, { successMessage: copy.dividendSaved });
                    if (res && typeof res.id === 'string') setSelectedImportId(res.id);
                  }}
                >
                  {chartCsvText.trim() ? d.stageChartBtn : d.loadWorkbookChartBtn}
                </button>
              </div>
            )}
          </div>

          {selectedImport && (
            <div className="dep-card">
              <div className="dep-cardhead">
                <h3>{selectedImport.fileName} ({selectedImport.totalRows})</h3>
                <StatusBadge status={selectedImport.status === 'RECONCILED' || selectedImport.status === 'VERIFIED' ? 'APPROVED' : selectedImport.status} label={selectedImport.status} />
              </div>
              <div className="dep-kv-rows">
                <div className="dep-kv-row"><span>Matched</span><strong>{selectedImport.matchedRows}</strong></div>
                <div className="dep-kv-row"><span>{d.varianceRowsLabel}</span><strong>{selectedImport.varianceRows}</strong></div>
              </div>
              {reviewerRole === 'checker' && (
                <div className="workspace-form-grid">
                  <label className="workspace-field workspace-field--full"><span>{d.reviewNotesLabel}</span>
                    <input className="form-control" value={chartReviewNotes} onChange={(e) => setChartReviewNotes(e.target.value)} /></label>
                  <div className="workspace-row-actions">
                    <button type="button" className="btn btn-primary" disabled={busy || chartReviewNotes.trim().length < 3} onClick={() => void runCommand({ command: 'reviewChartImport', importId: selectedImport.id, decision: 'ACKNOWLEDGE_VARIANCES', notes: chartReviewNotes.trim() }, { successMessage: d.approvalRecordedBadge })}>
                      {d.verifyChartBtn}
                    </button>
                    <button type="button" className="btn btn-secondary" disabled={busy || chartReviewNotes.trim().length < 3} onClick={() => void runCommand({ command: 'reviewChartImport', importId: selectedImport.id, decision: 'DISCARD', notes: chartReviewNotes.trim() }, { successMessage: d.approvalRecordedBadge })}>
                      {d.rejectChartBtn}
                    </button>
                  </div>
                </div>
              )}
              <div className="nidhi-table-scroll">
                <table className="nidhi-table">
                  <thead>
                    <tr>
                      <th>Cell</th>
                      <th className="nidhi-num">{d.amountLabel}</th>
                      <th>{d.tenureLabel}</th>
                      <th className="nidhi-num">{d.annualRateShort}</th>
                      <th className="nidhi-num">Chart</th>
                      <th className="nidhi-num">Engine</th>
                      <th className="nidhi-num">Variance</th>
                      <th>{copy.statusLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedImport.rows.slice(0, 40).map((r) => (
                      <tr key={r.id}>
                        <td><code>{r.sourceCell}</code></td>
                        <td className="nidhi-num">{formatDepositInr(language, r.monthlyAmount)}</td>
                        <td>{r.tenureMonths}M</td>
                        <td className="nidhi-num">{r.annualRate}%</td>
                        <td className="nidhi-num">{formatDepositInr(language, r.chartMaturityAmount)}</td>
                        <td className="nidhi-num">{formatDepositInr(language, r.engineMaturityAmount)}</td>
                        <td className="nidhi-num">{r.varianceAmount}</td>
                        <td><StatusBadge status={r.status === 'MATCHED' ? 'APPROVED' : 'PENDING'} label={r.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* D-S07: Independent Checker Review */}
      {subTab === 'review' && (
        <div className="workspace-stack">
          <div className="dep-card">
            <div className="dep-cardhead">
              <h2>{d.subReview}</h2>
              <StatusBadge status={pendingRevisions.length + pendingSchemes.length === 0 ? 'APPROVED' : 'PENDING'} label={`${pendingRevisions.length + pendingSchemes.length}`} />
            </div>
            <label className="workspace-field">
              <span>{d.reviewNotesLabel}</span>
              <input className="form-control" value={reviewReason} onChange={(e) => setReviewReason(e.target.value)} />
            </label>
          </div>

          {pendingRevisions.map((rev) => (
            <div key={rev.id} className="dep-card">
              <div className="dep-cardhead">
                <h3>{d.subPolicy} v{rev.revisionNumber}</h3>
                <StatusBadge status="PENDING" label={rev.status} />
              </div>
              <div className="dep-kv-rows">
                <div className="dep-kv-row"><span>{d.effectiveFromLabel}</span><strong>{rev.effectiveFrom} – {rev.effectiveTo}</strong></div>
                <div className="dep-kv-row"><span>{d.maxRatePctLabel}</span><strong>{Number(rev.maximumRate).toFixed(2)}%</strong></div>
                <div className="dep-kv-row"><span>{d.maxLiabilityCapLabel}</span><strong>{formatDepositInr(language, rev.maximumDepositLiability)}</strong></div>
              </div>
              {reviewerRole === 'checker' ? (
                <div className="workspace-row-actions">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runCommand({ command: 'reviewPolicyRevision', revisionId: rev.id, action: 'APPROVE', businessDate, reason: reviewReason.trim() || undefined }, { successMessage: d.approvalRecordedBadge })}>
                    {d.approvePublishBtn}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy || reviewReason.trim().length < 2} onClick={() => void runCommand({ command: 'reviewPolicyRevision', revisionId: rev.id, action: 'RETURN', businessDate, reason: reviewReason.trim() }, { successMessage: d.approvalRecordedBadge })}>
                    {d.returnForCorrectionBtn}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy || reviewReason.trim().length < 2} onClick={() => void runCommand({ command: 'reviewPolicyRevision', revisionId: rev.id, action: 'REJECT', businessDate, reason: reviewReason.trim() }, { successMessage: d.approvalRecordedBadge })}>
                    {d.rejectRevisionBtn}
                  </button>
                </div>
              ) : (
                <p className="workspace-muted">{d.approvalRequiredNote}</p>
              )}
            </div>
          ))}

          {pendingSchemes.map((sch) => (
            <div key={sch.id} className="dep-card">
              <div className="dep-cardhead">
                <h3>{sch.name} ({sch.code}:{sch.versionCode})</h3>
                <StatusBadge status="PENDING" label={sch.status} />
              </div>
              <div className="dep-kv-rows">
                <div className="dep-kv-row"><span>{copy.customerTraceKindLabel}</span><strong>{sch.kind}</strong></div>
                <div className="dep-kv-row"><span>{d.effectiveFromLabel}</span><strong>{sch.effectiveFrom} – {sch.effectiveTo}</strong></div>
                <div className="dep-kv-row"><span>{d.rateBandsHeading}</span><strong>{sch.rateBands.map((b) => `${Number(b.annualRate).toFixed(2)}%`).join(' / ')}</strong></div>
                <div className="dep-kv-row"><span>{copy.customerCalcTraceTab}</span><strong>{sch.terms.calculation} · {sch.terms.payoutFrequency}</strong></div>
              </div>
              {reviewerRole === 'checker' ? (
                <div className="workspace-row-actions">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void runCommand({ command: 'reviewSchemeVersion', versionId: sch.id, action: 'APPROVE_AND_PUBLISH', businessDate, reason: reviewReason.trim() || undefined }, { successMessage: d.approvalRecordedBadge })}>
                    {d.approvePublishBtn}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy || reviewReason.trim().length < 2} onClick={() => void runCommand({ command: 'reviewSchemeVersion', versionId: sch.id, action: 'RETURN', businessDate, reason: reviewReason.trim() }, { successMessage: d.approvalRecordedBadge })}>
                    {d.returnForCorrectionBtn}
                  </button>
                  <button type="button" className="btn btn-secondary" disabled={busy || reviewReason.trim().length < 2} onClick={() => void runCommand({ command: 'reviewSchemeVersion', versionId: sch.id, action: 'REJECT', businessDate, reason: reviewReason.trim() }, { successMessage: d.approvalRecordedBadge })}>
                    {d.rejectRevisionBtn}
                  </button>
                </div>
              ) : (
                <p className="workspace-muted">{d.approvalRequiredNote}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
