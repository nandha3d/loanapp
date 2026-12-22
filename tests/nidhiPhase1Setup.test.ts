import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeDepositCapacityPaise,
  computeNofBreakdownPaise,
  computePhase1ReadinessProjection,
  deriveDefaultFiscalPeriodEnd,
  deriveLastWeekdayOfMonth,
  deriveRule14ReferenceFromCalendars,
  deriveSecondPrecedingYearMonth,
  evaluateReserveInvestmentSchedule,
  evaluateRule14ReserveOutcome,
  normalizeRegistrationIdentifier,
  validateIanaTimezone,
  validateIndianPin,
  validateLegalIdentityDraftFields,
} from '../lib/nidhi/phase1Calculators';

test('Phase 1 legal field normalization and validation', () => {
  const synth = normalizeRegistrationIdentifier('  synth nidhi 001 ', 'CIN');
  assert.equal(synth.valid, true);
  assert.equal(synth.normalized, 'SYNTHNIDHI001');

  const mca = normalizeRegistrationIdentifier('U65990TN2017PLC116234', 'CIN');
  assert.equal(mca.valid, true);
  assert.equal(mca.normalized, 'U65990TN2017PLC116234');

  const badCin = normalizeRegistrationIdentifier('INVALID123', 'CIN');
  assert.equal(badCin.valid, false);
  assert.equal(badCin.reason, 'CIN_FORMAT_INVALID');

  assert.equal(validateIanaTimezone('Asia/Kolkata'), true);
  assert.equal(validateIanaTimezone('Mars/OlympusMons'), false);
  assert.equal(validateIndianPin('600001'), true);
  assert.equal(validateIndianPin('000123'), false);
  assert.equal(validateIndianPin('60001'), false);

  const futureCheck = validateLegalIdentityDraftFields({
    legalName: 'Navodaya Nidhi Limited',
    registrationType: 'CIN',
    registrationNumber: 'U65990TN2017PLC116234',
    incorporationDate: '2027-01-01',
    registeredAddress: '12 Anna Salai, Guindy',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    registeredPin: '600032',
    fiscalYearStartMonth: 4,
    timezone: 'Asia/Kolkata',
    businessDateIso: '2026-12-15',
  });
  assert.equal(futureCheck.valid, false);
  assert.ok(futureCheck.errors.includes('INCORPORATION_DATE_FUTURE'));
});

test('Phase 1 server NOF breakdown & 20x capacity calculation', () => {
  const positive = computeNofBreakdownPaise({
    paidUpEquityShareCapital: '2000000.00',
    auditedFreeReserves: '1000000.00',
    accumulatedLosses: '300000.00',
    intangibleAssets: '200000.00',
    excludedCapital: '100000.00',
  });
  assert.equal(positive.netOwnedFundsFormatted, '2400000.00');
  assert.equal(positive.formulaVersion, 'NOF-R11-V1');

  const capWithin = computeDepositCapacityPaise({
    netOwnedFundsPaise: positive.netOwnedFundsPaise,
    companyInternalCapPaise: BigInt(40_000_000) * BigInt(100),
    currentDepositsOutstandingPaise: BigInt(5_000_000) * BigInt(100),
  });
  assert.equal(capWithin.statutoryCeilingFormatted, '48000000.00');
  assert.equal(capWithin.effectiveCeilingFormatted, '40000000.00');
  assert.equal(capWithin.remainingCapacityFormatted, '35000000.00');
  assert.equal(capWithin.exceeded, false);

  const negative = computeNofBreakdownPaise({
    paidUpEquityShareCapital: '500000.00',
    auditedFreeReserves: '100000.00',
    accumulatedLosses: '900000.00',
    intangibleAssets: '0.00',
    excludedCapital: '0.00',
  });
  assert.equal(negative.netOwnedFundsFormatted, '-300000.00');

  const negativeCap = computeDepositCapacityPaise({
    netOwnedFundsPaise: negative.netOwnedFundsPaise,
    currentDepositsOutstandingPaise: BigInt(0),
  });
  assert.equal(negativeCap.statutoryCeilingFormatted, '0.00');
  assert.equal(negativeCap.exceeded, true);

  assert.throws(
    () =>
      computeNofBreakdownPaise({
        paidUpEquityShareCapital: '-100.00',
        auditedFreeReserves: '0.00',
        accumulatedLosses: '0.00',
        intangibleAssets: '0.00',
      }),
    /NIDHI_NEGATIVE_FINANCIAL_COMPONENT/,
  );
});

test('Phase 1 Rule 14 working-day calendar derivation and reserve exclusions', () => {
  assert.equal(deriveSecondPrecedingYearMonth('2026-12-15'), '2026-10');
  assert.equal(deriveSecondPrecedingYearMonth('2026-01-10'), '2025-11');

  const missingCal = deriveRule14ReferenceFromCalendars('2026-12-15', []);
  assert.equal(missingCal.status, 'UNRESOLVED');
  assert.equal(missingCal.reasonCode, 'MISSING_APPROVED_CALENDAR');

  const unapprovedCal = deriveRule14ReferenceFromCalendars('2026-12-15', [
    {
      id: 'cal-draft',
      yearMonth: '2026-10',
      calendarVersion: 1,
      lastWorkingDay: '2026-10-31',
      workingDays: ['2026-10-30', '2026-10-31'],
      rationale: 'Draft',
      effectiveFrom: '2026-10-01',
      effectiveTo: null,
      approvedAt: null,
    },
  ]);
  assert.equal(unapprovedCal.status, 'UNRESOLVED');

  const validCal = deriveRule14ReferenceFromCalendars('2026-12-15', [
    {
      id: 'cal-1',
      yearMonth: '2026-10',
      calendarVersion: 1,
      lastWorkingDay: '2026-10-31',
      workingDays: ['2026-10-30', '2026-10-31'],
      rationale: 'Approved Tamil Nadu & RBI clearing calendar',
      effectiveFrom: '2026-10-01',
      effectiveTo: null,
      approvedAt: '2026-10-02T00:00:00.000Z',
    },
  ]);
  assert.equal(validCal.status, 'RESOLVED');
  assert.equal(validCal.referenceDateIso, '2026-10-31');

  const invEval = evaluateReserveInvestmentSchedule({
    companyLegalName: 'Navodaya Nidhi Ltd',
    referenceDateIso: '2026-10-31',
    evaluationDateIso: '2026-12-15',
    items: [
      {
        institutionName: 'SBI',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'FDR-001',
        ownerEntityName: 'Navodaya Nidhi Ltd',
        principalAmount: '600000.00',
        valuationDate: '2026-10-31',
        maturityDate: '2027-10-31',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: 'ev-1',
      },
      {
        institutionName: 'SBI',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'fdr-001',
        ownerEntityName: 'Navodaya Nidhi Ltd',
        principalAmount: '200000.00',
        valuationDate: '2026-10-31',
        maturityDate: '2027-10-31',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: 'ev-2',
      },
      {
        institutionName: 'Indian Bank',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'FDR-PLEDGED',
        ownerEntityName: 'Navodaya Nidhi Ltd',
        principalAmount: '500000.00',
        valuationDate: '2026-10-31',
        maturityDate: '2027-10-31',
        encumbranceStatus: 'PLEDGED',
        evidenceArtifactId: 'ev-3',
      },
      {
        institutionName: 'India Post',
        instrumentType: 'POST_OFFICE_DEPOSIT',
        instrumentRef: 'PO-OTHER',
        ownerEntityName: 'Director Personal HUF',
        principalAmount: '300000.00',
        valuationDate: '2026-10-31',
        maturityDate: '2027-10-31',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: 'ev-4',
      },
      {
        institutionName: 'HDFC',
        instrumentType: 'FD_SCHEDULED_BANK',
        instrumentRef: 'FDR-EXPIRED',
        ownerEntityName: 'Navodaya Nidhi Ltd',
        principalAmount: '400000.00',
        valuationDate: '2025-10-31',
        maturityDate: '2026-09-30',
        encumbranceStatus: 'UNENCUMBERED',
        evidenceArtifactId: 'ev-5',
      },
    ],
  });
  assert.equal(invEval.includedTotalFormatted, '600000.00');
  assert.equal(invEval.evaluatedItems[1]?.eligibilityStatus, 'EXCLUDED_DUPLICATE');
  assert.equal(invEval.evaluatedItems[2]?.eligibilityStatus, 'EXCLUDED_ENCUMBERED');
  assert.equal(invEval.evaluatedItems[3]?.eligibilityStatus, 'EXCLUDED_OWNERSHIP');
  assert.equal(invEval.evaluatedItems[4]?.eligibilityStatus, 'EXCLUDED_EXPIRED');

  const compliant = evaluateRule14ReserveOutcome({
    referenceDateIso: '2026-10-31',
    depositsOnReferenceDatePaise: BigInt(5_000_000) * BigInt(100),
    depositsEvidenceComplete: true,
    eligibleReserveTotalPaise: invEval.includedTotalPaise,
    evaluationDateIso: '2026-12-15',
  });
  assert.equal(compliant.outcome, 'COMPLIANT');
  assert.equal(compliant.requiredReserveFormatted, '500000.00');
  assert.equal(compliant.surplusFormatted, '100000.00');

  const shortfall = evaluateRule14ReserveOutcome({
    referenceDateIso: '2026-10-31',
    depositsOnReferenceDatePaise: BigInt(5_000_000) * BigInt(100),
    depositsEvidenceComplete: true,
    eligibleReserveTotalPaise: BigInt(300_000) * BigInt(100),
    evaluationDateIso: '2026-12-15',
  });
  assert.equal(shortfall.outcome, 'SHORTFALL');
  assert.equal(shortfall.shortfallFormatted, '200000.00');
  assert.ok(shortfall.reasons.includes('RULE_14_RESERVE_SHORTFALL'));
});

test('Phase 1 readiness projection never derives PASS from missing facts or non-zero failure', () => {
  const emptyReadiness = computePhase1ReadinessProjection({
    businessDateIso: '2026-12-15',
    evaluatedAtIso: '2026-12-15T10:00:00.000Z',
    actorCanMake: true,
    actorCanCheck: false,
    actorIsAdmin: true,
    legal: {
      approvalStatus: 'NOT_STARTED',
      revisionNumber: null,
      effectiveAt: null,
      legalName: null,
      registrationNumber: null,
      missingEvidenceCount: 2,
      hasDirectors: false,
    },
    applicability: {
      approvalStatus: 'NOT_STARTED',
      revisionNumber: null,
      effectiveAt: null,
      cohort: null,
      declarationStatus: null,
      operatingStatus: 'ACTIVE_SANDBOX_SIM',
      commencementStatus: 'UNKNOWN',
      fitAndProperStatus: 'UNKNOWN',
      threeProfitYearsStatus: 'UNKNOWN',
      hasReviewedSourceBundle: false,
      hasValidRateSource: false,
      externalRateSourceRef: null,
      externalDepositRateCapPct: null,
      externalRateExpired: false,
      profileNofPaise: null,
    },
    financials: {
      approvalStatus: 'NOT_STARTED',
      revisionNumber: null,
      effectiveAt: null,
      auditedHistoryStatus: null,
      nofPaise: null,
      statutoryCeilingFormatted: null,
      remainingCapacityFormatted: null,
      capacityExceeded: false,
      hasSignedEvidence: false,
      npaKnown: false,
      ambiguousOrExpired: false,
      nofMismatchWithProfile: false,
    },
    reserve: {
      approvalStatus: 'NOT_STARTED',
      referenceDateIso: null,
      referenceDateResolved: false,
      calendarVersion: null,
      depositsEvidenceComplete: false,
      outcome: 'UNRESOLVED',
      requiredFormatted: '0.00',
      eligibleFormatted: '0.00',
      shortfallFormatted: '0.00',
      surplusFormatted: '0.00',
      reasons: ['MISSING_APPROVED_CALENDAR'],
    },
  });

  assert.equal(emptyReadiness.overallReadiness, 'NOT_STARTED');
  assert.equal(emptyReadiness.passedSections, 0);
  assert.equal(emptyReadiness.productionFinancialExecution, false);
  assert.equal(emptyReadiness.productionAuthorizationStatus, 'NOT_AUTHORIZED');
});

test('Phase 1 date helpers derive exact last weekday and fiscal period end without hardcoded dates', () => {
  assert.equal(deriveLastWeekdayOfMonth('2026-10'), '2026-10-30');
  assert.equal(deriveLastWeekdayOfMonth('2026-05'), '2026-05-29');
  assert.equal(deriveLastWeekdayOfMonth('2026-02'), '2026-02-27');
  assert.equal(deriveLastWeekdayOfMonth('2024-02'), '2024-02-29');
  assert.throws(() => deriveLastWeekdayOfMonth('2026-13'), /NIDHI_INVALID_YEAR_MONTH/);

  assert.equal(deriveDefaultFiscalPeriodEnd('2026-12-21', 4), '2027-03-31');
  assert.equal(deriveDefaultFiscalPeriodEnd('2026-02-15', 4), '2026-03-31');
  assert.equal(deriveDefaultFiscalPeriodEnd('2026-06-15', 1), '2026-12-31');
  assert.equal(deriveDefaultFiscalPeriodEnd('2026-04-01', 4), '2027-03-31');
  assert.throws(() => deriveDefaultFiscalPeriodEnd('2026-12-21', 0), /NIDHI_INVALID_FISCAL_YEAR_MONTH/);
});
