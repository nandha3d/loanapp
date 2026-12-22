import { divRoundHalfUp, formatPaise, parsePaise } from './regulatory/clauseEvaluators';

export type Phase1TriState = 'YES' | 'NO' | 'UNKNOWN' | 'NOT_APPLICABLE';
export type Phase1ApprovalStatus =
  | 'NOT_STARTED'
  | 'DRAFT'
  | 'SUBMITTED'
  | 'RETURNED'
  | 'REJECTED'
  | 'APPROVED'
  | 'LEGACY_UNVERIFIED';
export type Phase1EvaluationStatus = 'PASS' | 'FAIL' | 'UNRESOLVED' | 'NOT_APPLICABLE';
export type Phase1OverallReadiness =
  | 'NOT_STARTED'
  | 'ACTION_REQUIRED'
  | 'WAITING_ON_REVIEW'
  | 'HELD'
  | 'READY_FOR_NEXT_PHASE';

export type Phase1SectionKey =
  | '01_LEGAL_IDENTITY'
  | '02_STATUTORY_APPLICABILITY'
  | '03_FINANCIAL_NOF'
  | '04_RULE14_RESERVE';

export const NOF_FORMULA_VERSION = 'NOF-R11-V1' as const;

export function normalizeRegistrationIdentifier(
  raw: string,
  registrationType: 'CIN' | 'REG_NO' = 'CIN',
): { normalized: string; valid: boolean; reason: string | null } {
  const normalized = raw.trim().replace(/[\s]+/g, '').toUpperCase();
  if (normalized.length < 4 || normalized.length > 80) {
    return { normalized, valid: false, reason: 'REG_NUMBER_LENGTH_INVALID' };
  }
  if (!/^[A-Z0-9-]+$/.test(normalized)) {
    return { normalized, valid: false, reason: 'REG_NUMBER_FORMAT_INVALID' };
  }
  if (registrationType === 'CIN') {
    const compact = normalized.replace(/-/g, '');
    const mcaCin = /^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/.test(compact);
    const synthCin = /^SYNTH[A-Z0-9-]{4,40}$/.test(normalized);
    if (!mcaCin && !synthCin) {
      return { normalized, valid: false, reason: 'CIN_FORMAT_INVALID' };
    }
  }
  return { normalized, valid: true, reason: null };
}

export function validateIanaTimezone(tz: string): boolean {
  const candidate = tz.trim();
  if (!candidate || candidate.length > 60) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return true;
  } catch {
    return false;
  }
}

export function validateIndianPin(pin: string): boolean {
  return /^[1-9]\d{5}$/.test(pin.trim());
}

export function validateLegalIdentityDraftFields(input: {
  legalName: string;
  registrationType: 'CIN' | 'REG_NO';
  registrationNumber: string;
  incorporationDate: string;
  registeredAddress: string;
  registeredState: string;
  registeredDistrict: string;
  registeredPin: string;
  fiscalYearStartMonth: number;
  timezone: string;
  supportEmail?: string | null;
  supportPhone?: string | null;
  businessDateIso: string;
}): { valid: boolean; errors: string[]; normalizedRegistrationNumber: string } {
  const errors: string[] = [];
  if (input.legalName.trim().length < 3 || input.legalName.trim().length > 255) {
    errors.push('LEGAL_NAME_INVALID');
  }
  const regCheck = normalizeRegistrationIdentifier(input.registrationNumber, input.registrationType);
  if (!regCheck.valid && regCheck.reason) {
    errors.push(regCheck.reason);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.incorporationDate)) {
    errors.push('INCORPORATION_DATE_INVALID');
  } else if (input.incorporationDate > input.businessDateIso) {
    errors.push('INCORPORATION_DATE_FUTURE');
  }
  if (input.registeredAddress.trim().length < 5) errors.push('REGISTERED_ADDRESS_INCOMPLETE');
  if (input.registeredState.trim().length < 2) errors.push('REGISTERED_STATE_REQUIRED');
  if (input.registeredDistrict.trim().length < 2) errors.push('REGISTERED_DISTRICT_REQUIRED');
  if (!validateIndianPin(input.registeredPin)) errors.push('REGISTERED_PIN_INVALID');
  if (!Number.isInteger(input.fiscalYearStartMonth) || input.fiscalYearStartMonth < 1 || input.fiscalYearStartMonth > 12) {
    errors.push('FISCAL_YEAR_MONTH_INVALID');
  }
  if (!validateIanaTimezone(input.timezone)) {
    errors.push('TIMEZONE_INVALID');
  }
  if (input.supportEmail && input.supportEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.supportEmail.trim())) {
    errors.push('SUPPORT_EMAIL_INVALID');
  }
  if (input.supportPhone && input.supportPhone.trim() && !/^[0-9+\-\s]{7,20}$/.test(input.supportPhone.trim())) {
    errors.push('SUPPORT_PHONE_INVALID');
  }
  return { valid: errors.length === 0, errors, normalizedRegistrationNumber: regCheck.normalized };
}

export type NofBreakdownInput = {
  paidUpEquityShareCapital: string;
  auditedFreeReserves: string;
  accumulatedLosses: string;
  intangibleAssets: string;
  excludedCapital?: string | null;
};

export type NofBreakdownResult = {
  formulaVersion: typeof NOF_FORMULA_VERSION;
  paidUpPaise: bigint;
  reservesPaise: bigint;
  lossesPaise: bigint;
  intangiblesPaise: bigint;
  excludedPaise: bigint;
  netOwnedFundsPaise: bigint;
  paidUpFormatted: string;
  reservesFormatted: string;
  lossesFormatted: string;
  intangiblesFormatted: string;
  excludedFormatted: string;
  netOwnedFundsFormatted: string;
};

export function computeNofBreakdownPaise(input: NofBreakdownInput): NofBreakdownResult {
  const paidUpPaise = parsePaise(input.paidUpEquityShareCapital);
  const reservesPaise = parsePaise(input.auditedFreeReserves);
  const lossesPaise = parsePaise(input.accumulatedLosses);
  const intangiblesPaise = parsePaise(input.intangibleAssets);
  const excludedPaise = parsePaise(input.excludedCapital ?? '0.00');

  if (
    paidUpPaise < BigInt(0) ||
    reservesPaise < BigInt(0) ||
    lossesPaise < BigInt(0) ||
    intangiblesPaise < BigInt(0) ||
    excludedPaise < BigInt(0)
  ) {
    throw new Error('NIDHI_NEGATIVE_FINANCIAL_COMPONENT');
  }

  const netOwnedFundsPaise = paidUpPaise + reservesPaise - lossesPaise - intangiblesPaise - excludedPaise;

  return {
    formulaVersion: NOF_FORMULA_VERSION,
    paidUpPaise,
    reservesPaise,
    lossesPaise,
    intangiblesPaise,
    excludedPaise,
    netOwnedFundsPaise,
    paidUpFormatted: formatPaise(paidUpPaise),
    reservesFormatted: formatPaise(reservesPaise),
    lossesFormatted: formatPaise(lossesPaise),
    intangiblesFormatted: formatPaise(intangiblesPaise),
    excludedFormatted: formatPaise(excludedPaise),
    netOwnedFundsFormatted: formatPaise(netOwnedFundsPaise),
  };
}

export function computeDepositCapacityPaise(input: {
  netOwnedFundsPaise: bigint;
  statutoryMultiplier?: number;
  companyInternalCapPaise?: bigint | null;
  currentDepositsOutstandingPaise: bigint;
}) {
  const multiplier = BigInt(input.statutoryMultiplier ?? 20);
  const statutoryCeilingPaise =
    input.netOwnedFundsPaise > BigInt(0) ? input.netOwnedFundsPaise * multiplier : BigInt(0);
  const internalCap = input.companyInternalCapPaise ?? null;
  const effectiveCeilingPaise =
    internalCap !== null && internalCap >= BigInt(0) && internalCap < statutoryCeilingPaise
      ? internalCap
      : statutoryCeilingPaise;
  const remainingCapacityPaise = effectiveCeilingPaise - input.currentDepositsOutstandingPaise;
  const exceeded = input.netOwnedFundsPaise <= BigInt(0) || remainingCapacityPaise < BigInt(0);

  return {
    statutoryCeilingPaise,
    effectiveCeilingPaise,
    remainingCapacityPaise,
    exceeded,
    statutoryCeilingFormatted: formatPaise(statutoryCeilingPaise),
    effectiveCeilingFormatted: formatPaise(effectiveCeilingPaise),
    remainingCapacityFormatted: formatPaise(remainingCapacityPaise),
  };
}

export function deriveSecondPrecedingYearMonth(businessDateIso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(businessDateIso)) {
    throw new Error('NIDHI_INVALID_BUSINESS_DATE');
  }
  const [y, m] = businessDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 3, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function deriveLastWeekdayOfMonth(yearMonth: string): string {
  if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
    throw new Error('NIDHI_INVALID_YEAR_MONTH');
  }
  const [y, m] = yearMonth.split('-').map(Number);
  if (m < 1 || m > 12) {
    throw new Error('NIDHI_INVALID_YEAR_MONTH');
  }
  const dt = new Date(Date.UTC(y, m, 0));
  while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) {
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return dt.toISOString().slice(0, 10);
}

export function deriveDefaultFiscalPeriodEnd(
  referenceDateIso: string,
  fiscalYearStartMonth: number,
): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(referenceDateIso)) {
    throw new Error('NIDHI_INVALID_BUSINESS_DATE');
  }
  if (!Number.isInteger(fiscalYearStartMonth) || fiscalYearStartMonth < 1 || fiscalYearStartMonth > 12) {
    throw new Error('NIDHI_INVALID_FISCAL_YEAR_MONTH');
  }
  const [y, m] = referenceDateIso.split('-').map(Number);
  const startYear = m >= fiscalYearStartMonth ? y : y - 1;
  const endDt = new Date(Date.UTC(startYear + 1, fiscalYearStartMonth - 1, 0));
  return endDt.toISOString().slice(0, 10);
}

export type ApprovedCalendarCandidate = {
  id: string;
  yearMonth: string;
  calendarVersion: number;
  lastWorkingDay: string;
  workingDays: string[];
  rationale: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  approvedAt: string | null;
};

export function deriveRule14ReferenceFromCalendars(
  businessDateIso: string,
  calendars: readonly ApprovedCalendarCandidate[],
): {
  status: 'RESOLVED' | 'UNRESOLVED';
  targetYearMonth: string;
  referenceDateIso: string | null;
  calendarId: string | null;
  calendarVersion: number | null;
  rationale: string;
  reasonCode: string | null;
} {
  const targetYearMonth = deriveSecondPrecedingYearMonth(businessDateIso);
  const matching = calendars.filter(
    (c) =>
      c.yearMonth === targetYearMonth &&
      Boolean(c.approvedAt) &&
      c.effectiveFrom <= businessDateIso &&
      (!c.effectiveTo || c.effectiveTo > businessDateIso),
  );
  if (matching.length === 0) {
    return {
      status: 'UNRESOLVED',
      targetYearMonth,
      referenceDateIso: null,
      calendarId: null,
      calendarVersion: null,
      rationale: `No approved working-day calendar covers ${targetYearMonth} on ${businessDateIso}.`,
      reasonCode: 'MISSING_APPROVED_CALENDAR',
    };
  }
  const active = [...matching].sort((a, b) => b.calendarVersion - a.calendarVersion)[0];
  if (!active.lastWorkingDay.startsWith(`${targetYearMonth}-`) || !active.workingDays.includes(active.lastWorkingDay)) {
    return {
      status: 'UNRESOLVED',
      targetYearMonth,
      referenceDateIso: null,
      calendarId: active.id,
      calendarVersion: active.calendarVersion,
      rationale: `Approved calendar v${active.calendarVersion} has inconsistent last working day (${active.lastWorkingDay}).`,
      reasonCode: 'INVALID_CALENDAR_LAST_WORKING_DAY',
    };
  }
  return {
    status: 'RESOLVED',
    targetYearMonth,
    referenceDateIso: active.lastWorkingDay,
    calendarId: active.id,
    calendarVersion: active.calendarVersion,
    rationale: active.rationale,
    reasonCode: null,
  };
}

export type RawReserveInvestmentInput = {
  id?: string;
  institutionName: string;
  instrumentType: 'FD_SCHEDULED_BANK' | 'POST_OFFICE_DEPOSIT' | 'GSEC_TREASURY' | 'OTHER';
  instrumentRef: string;
  ownerEntityName: string;
  principalAmount: string;
  valuationDate: string;
  maturityDate?: string | null;
  encumbranceStatus: 'UNENCUMBERED' | 'PLEDGED' | 'ENCUMBERED' | 'UNKNOWN';
  evidenceArtifactId?: string | null;
};

export type EvaluatedReserveInvestmentItem = RawReserveInvestmentInput & {
  instrumentRefNormalized: string;
  principalPaise: bigint;
  eligiblePaise: bigint;
  eligibleAmountFormatted: string;
  eligibilityStatus:
    | 'INCLUDED'
    | 'EXCLUDED_ENCUMBERED'
    | 'EXCLUDED_EXPIRED'
    | 'EXCLUDED_DUPLICATE'
    | 'EXCLUDED_OWNERSHIP'
    | 'EXCLUDED_UNVERIFIED';
  exclusionReason: string | null;
};

export function evaluateReserveInvestmentSchedule(input: {
  items: readonly RawReserveInvestmentInput[];
  companyLegalName: string | null;
  referenceDateIso: string | null;
  evaluationDateIso: string;
}) {
  const normalizedCompany = (input.companyLegalName ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
  const seenRefs = new Set<string>();
  let includedTotalPaise = BigInt(0);
  let excludedTotalPaise = BigInt(0);

  const evaluatedItems: EvaluatedReserveInvestmentItem[] = input.items.map((item) => {
    const refNorm = item.instrumentRef.trim().replace(/[\s-]+/g, '').toUpperCase();
    const principalPaise = parsePaise(item.principalAmount);
    if (principalPaise <= BigInt(0)) {
      throw new Error('NIDHI_RESERVE_INVESTMENT_AMOUNT_INVALID');
    }

    let status: EvaluatedReserveInvestmentItem['eligibilityStatus'] = 'INCLUDED';
    let reason: string | null = null;

    if (seenRefs.has(refNorm)) {
      status = 'EXCLUDED_DUPLICATE';
      reason = `Duplicate instrument reference (${item.instrumentRef})`;
    } else if (item.encumbranceStatus !== 'UNENCUMBERED') {
      status = 'EXCLUDED_ENCUMBERED';
      reason = `Excluded due to ${item.encumbranceStatus.toLowerCase()} status`;
    } else if (item.instrumentType === 'OTHER') {
      status = 'EXCLUDED_UNVERIFIED';
      reason = 'Ineligible instrument type outside scheduled bank, post office, or unencumbered treasury securities';
    } else if (!item.evidenceArtifactId?.trim()) {
      status = 'EXCLUDED_UNVERIFIED';
      reason = 'Missing verified certificate / bank confirmation evidence';
    } else if (
      normalizedCompany &&
      item.ownerEntityName.trim().replace(/\s+/g, ' ').toLowerCase() !== normalizedCompany
    ) {
      status = 'EXCLUDED_OWNERSHIP';
      reason = `Owner "${item.ownerEntityName}" does not match company "${input.companyLegalName}"`;
    } else if (
      item.maturityDate &&
      ((input.referenceDateIso && item.maturityDate < input.referenceDateIso) ||
        item.maturityDate < input.evaluationDateIso)
    ) {
      status = 'EXCLUDED_EXPIRED';
      reason = `Instrument matured on ${item.maturityDate}`;
    } else if (input.referenceDateIso && item.valuationDate > input.referenceDateIso) {
      status = 'EXCLUDED_UNVERIFIED';
      reason = `Valuation date ${item.valuationDate} is after reference date ${input.referenceDateIso}`;
    }

    seenRefs.add(refNorm);
    const eligiblePaise = status === 'INCLUDED' ? principalPaise : BigInt(0);
    if (status === 'INCLUDED') {
      includedTotalPaise += eligiblePaise;
    } else {
      excludedTotalPaise += principalPaise;
    }

    return {
      ...item,
      instrumentRefNormalized: refNorm,
      principalPaise,
      eligiblePaise,
      eligibleAmountFormatted: formatPaise(eligiblePaise),
      eligibilityStatus: status,
      exclusionReason: reason,
    };
  });

  return {
    evaluatedItems,
    includedTotalPaise,
    excludedTotalPaise,
    includedTotalFormatted: formatPaise(includedTotalPaise),
    excludedTotalFormatted: formatPaise(excludedTotalPaise),
  };
}

export function evaluateRule14ReserveOutcome(input: {
  referenceDateIso: string | null;
  depositsOnReferenceDatePaise: bigint | null;
  depositsEvidenceComplete: boolean;
  eligibleReserveTotalPaise: bigint;
  minReservePct?: number;
  temporaryWithdrawalValidUntil?: string | null;
  evaluationDateIso: string;
}) {
  const minReservePct = input.minReservePct ?? 10;
  const reasons: string[] = [];

  if (!input.referenceDateIso) {
    reasons.push('MISSING_APPROVED_WORKING_DAY');
  }
  if (!input.depositsEvidenceComplete || input.depositsOnReferenceDatePaise === null) {
    reasons.push('INCOMPLETE_HISTORICAL_DEPOSIT_LEDGER');
  }

  if (reasons.length > 0 || input.depositsOnReferenceDatePaise === null) {
    return {
      outcome: 'UNRESOLVED' as const,
      minReservePct,
      requiredReservePaise: BigInt(0),
      eligibleReserveTotalPaise: input.eligibleReserveTotalPaise,
      shortfallPaise: BigInt(0),
      surplusPaise: BigInt(0),
      requiredReserveFormatted: '0.00',
      eligibleReserveFormatted: formatPaise(input.eligibleReserveTotalPaise),
      shortfallFormatted: '0.00',
      surplusFormatted: '0.00',
      reasons,
    };
  }

  if (input.depositsOnReferenceDatePaise < BigInt(0)) {
    throw new Error('NIDHI_INVALID_RESERVE_REFERENCE_BALANCE');
  }

  const requiredReservePaise = divRoundHalfUp(
    input.depositsOnReferenceDatePaise * BigInt(minReservePct),
    BigInt(100),
  );
  const deltaPaise = input.eligibleReserveTotalPaise - requiredReservePaise;
  const shortfallPaise = deltaPaise < BigInt(0) ? -deltaPaise : BigInt(0);
  const surplusPaise = deltaPaise > BigInt(0) ? deltaPaise : BigInt(0);

  const withdrawalActive = Boolean(
    input.temporaryWithdrawalValidUntil &&
      input.temporaryWithdrawalValidUntil >= input.evaluationDateIso,
  );
  if (input.temporaryWithdrawalValidUntil && input.temporaryWithdrawalValidUntil < input.evaluationDateIso) {
    reasons.push('TEMP_WITHDRAWAL_EXCEPTION_EXPIRED');
  }
  if (shortfallPaise > BigInt(0) && !withdrawalActive) {
    reasons.push('RULE_14_RESERVE_SHORTFALL');
  }

  const outcome = reasons.length === 0 ? ('COMPLIANT' as const) : ('SHORTFALL' as const);

  return {
    outcome,
    minReservePct,
    requiredReservePaise,
    eligibleReserveTotalPaise: input.eligibleReserveTotalPaise,
    shortfallPaise,
    surplusPaise,
    requiredReserveFormatted: formatPaise(requiredReservePaise),
    eligibleReserveFormatted: formatPaise(input.eligibleReserveTotalPaise),
    shortfallFormatted: formatPaise(shortfallPaise),
    surplusFormatted: formatPaise(surplusPaise),
    reasons,
  };
}

export type Phase1ReadinessCard = {
  section: Phase1SectionKey;
  titleKey: string;
  approvalStatus: Phase1ApprovalStatus;
  evaluationStatus: Phase1EvaluationStatus;
  effectiveAt: string | null;
  sourceRevision: string | null;
  observed: string;
  required: string;
  blockers: string[];
  responsibleRole: 'MAKER' | 'CHECKER' | 'ADMIN' | 'FINANCE' | 'CS_LEGAL' | 'NONE';
  nextAction: {
    screenId: string;
    sectionTab: 'legal' | 'applicability' | 'financials' | 'reserve' | 'readiness';
    labelKey: string;
    canAct: boolean;
  };
  evaluatedAt: string;
  environment: 'SANDBOX';
  dependencyIds: string[];
};

export function computePhase1ReadinessProjection(input: {
  businessDateIso: string;
  evaluatedAtIso: string;
  actorCanMake: boolean;
  actorCanCheck: boolean;
  actorIsAdmin: boolean;
  legal: {
    approvalStatus: Phase1ApprovalStatus;
    revisionNumber: number | null;
    effectiveAt: string | null;
    legalName: string | null;
    registrationNumber: string | null;
    missingEvidenceCount: number;
    hasDirectors: boolean;
  };
  applicability: {
    approvalStatus: Phase1ApprovalStatus;
    revisionNumber: number | null;
    effectiveAt: string | null;
    cohort: string | null;
    declarationStatus: string | null;
    operatingStatus: string | null;
    commencementStatus: Phase1TriState;
    fitAndProperStatus: Phase1TriState;
    threeProfitYearsStatus: Phase1TriState;
    hasReviewedSourceBundle: boolean;
    hasValidRateSource: boolean;
    externalRateSourceRef: string | null;
    externalDepositRateCapPct: string | null;
    externalRateExpired: boolean;
    profileNofPaise: bigint | null;
  };
  financials: {
    approvalStatus: Phase1ApprovalStatus;
    revisionNumber: number | null;
    effectiveAt: string | null;
    auditedHistoryStatus: 'AUDITED_AVAILABLE' | 'UNAVAILABLE_NEW_COMPANY' | null;
    nofPaise: bigint | null;
    statutoryCeilingFormatted: string | null;
    remainingCapacityFormatted: string | null;
    capacityExceeded: boolean;
    hasSignedEvidence: boolean;
    npaKnown: boolean;
    ambiguousOrExpired: boolean;
    nofMismatchWithProfile: boolean;
  };
  reserve: {
    approvalStatus: Phase1ApprovalStatus;
    referenceDateIso: string | null;
    referenceDateResolved: boolean;
    calendarVersion: number | null;
    depositsEvidenceComplete: boolean;
    outcome: 'COMPLIANT' | 'SHORTFALL' | 'UNRESOLVED';
    requiredFormatted: string;
    eligibleFormatted: string;
    shortfallFormatted: string;
    surplusFormatted: string;
    reasons: string[];
  };
}): {
  overallReadiness: Phase1OverallReadiness;
  passedSections: number;
  totalSections: 4;
  cards: Phase1ReadinessCard[];
  phase2Dependencies: string[];
  productionFinancialExecution: false;
  productionAuthorizationStatus: 'NOT_AUTHORIZED';
} {
  // 01 Legal Identity
  const legalBlockers: string[] = [];
  if (input.legal.approvalStatus === 'NOT_STARTED') legalBlockers.push('LEGAL_IDENTITY_NOT_STARTED');
  if (input.legal.approvalStatus === 'LEGACY_UNVERIFIED') legalBlockers.push('LEGACY_IDENTITY_UNVERIFIED');
  if (input.legal.approvalStatus === 'RETURNED') legalBlockers.push('LEGAL_REVISION_RETURNED');
  if (input.legal.approvalStatus === 'SUBMITTED') legalBlockers.push('AWAITING_CHECKER_LEGAL_REVIEW');
  if (input.legal.missingEvidenceCount > 0) legalBlockers.push('MISSING_INCORPORATION_OR_AUTHORITY_EVIDENCE');
  if (!input.legal.hasDirectors) legalBlockers.push('MISSING_DIRECTOR_OR_SIGNATORY');

  const legalEval: Phase1EvaluationStatus =
    input.legal.approvalStatus === 'APPROVED' && legalBlockers.length === 0
      ? 'PASS'
      : input.legal.approvalStatus === 'REJECTED' || input.legal.approvalStatus === 'RETURNED'
        ? 'FAIL'
        : 'UNRESOLVED';

  const card01: Phase1ReadinessCard = {
    section: '01_LEGAL_IDENTITY',
    titleKey: 'ph1Sec01Title',
    approvalStatus: input.legal.approvalStatus,
    evaluationStatus: legalEval,
    effectiveAt: input.legal.effectiveAt,
    sourceRevision: input.legal.revisionNumber ? `Rev ${input.legal.revisionNumber}` : null,
    observed: input.legal.legalName
      ? `${input.legal.legalName} (${input.legal.registrationNumber || 'Unregistered'})`
      : 'No approved legal revision',
    required: 'Independently reviewed CIN, office, directors & supporting documents',
    blockers: legalBlockers,
    responsibleRole:
      input.legal.approvalStatus === 'SUBMITTED' ? 'CHECKER' : legalEval === 'PASS' ? 'NONE' : 'CS_LEGAL',
    nextAction: {
      screenId: input.legal.approvalStatus === 'SUBMITTED' ? 'P1-S03' : 'P1-S02',
      sectionTab: 'legal',
      labelKey:
        input.legal.approvalStatus === 'SUBMITTED'
          ? 'ph1ActReviewIdentity'
          : legalEval === 'PASS'
            ? 'ph1ActViewIdentity'
            : 'ph1ActContinueIdentity',
      canAct:
        input.legal.approvalStatus === 'SUBMITTED'
          ? input.actorCanCheck
          : input.actorCanMake || input.actorIsAdmin,
    },
    evaluatedAt: input.evaluatedAtIso,
    environment: 'SANDBOX',
    dependencyIds: [],
  };

  // 02 Statutory Applicability
  const appBlockers: string[] = [];
  if (legalEval !== 'PASS') appBlockers.push('DEPENDS_ON_APPROVED_LEGAL_IDENTITY');
  if (input.applicability.approvalStatus === 'NOT_STARTED') appBlockers.push('APPLICABILITY_NOT_STARTED');
  if (input.applicability.approvalStatus === 'RETURNED') appBlockers.push('APPLICABILITY_RETURNED');
  if (input.applicability.approvalStatus === 'SUBMITTED') appBlockers.push('AWAITING_CHECKER_APPLICABILITY_REVIEW');
  if (!input.applicability.hasReviewedSourceBundle) appBlockers.push('REGULATORY_SOURCE_ARCHIVE_UNVERIFIED');
  if (input.applicability.declarationStatus !== 'DECLARED') {
    appBlockers.push(`DECLARATION_${input.applicability.declarationStatus ?? 'UNRESOLVED'}`);
  }
  if (input.applicability.commencementStatus !== 'YES' && input.applicability.commencementStatus !== 'NOT_APPLICABLE') {
    appBlockers.push('COMMENCEMENT_UNVERIFIED');
  }
  if (input.applicability.fitAndProperStatus !== 'YES' && input.applicability.fitAndProperStatus !== 'NOT_APPLICABLE') {
    appBlockers.push('FIT_AND_PROPER_UNVERIFIED');
  }
  if (!input.applicability.hasValidRateSource || input.applicability.externalRateExpired) {
    appBlockers.push(input.applicability.externalRateExpired ? 'EXTERNAL_RATE_SOURCE_EXPIRED' : 'EXTERNAL_RATE_SOURCE_MISSING');
  }
  if (input.applicability.operatingStatus === 'SUSPENDED' || input.applicability.operatingStatus === 'RESTRICTED_SERVICING_ONLY') {
    appBlockers.push(`OPERATING_STATUS_${input.applicability.operatingStatus}`);
  }

  const appHardFail =
    input.applicability.declarationStatus === 'REJECTED' ||
    input.applicability.commencementStatus === 'NO' ||
    input.applicability.fitAndProperStatus === 'NO' ||
    input.applicability.operatingStatus === 'SUSPENDED' ||
    input.applicability.externalRateExpired;
  const appEval: Phase1EvaluationStatus =
    input.applicability.approvalStatus === 'APPROVED' && appBlockers.length === 0
      ? 'PASS'
      : appHardFail
        ? 'FAIL'
        : 'UNRESOLVED';

  const card02: Phase1ReadinessCard = {
    section: '02_STATUTORY_APPLICABILITY',
    titleKey: 'ph1Sec02Title',
    approvalStatus: input.applicability.approvalStatus,
    evaluationStatus: appEval,
    effectiveAt: input.applicability.effectiveAt,
    sourceRevision: input.applicability.revisionNumber ? `Rev ${input.applicability.revisionNumber}` : null,
    observed: input.applicability.cohort
      ? `${input.applicability.cohort} · ${input.applicability.declarationStatus ?? 'UNRESOLVED'} · Rate ${input.applicability.externalDepositRateCapPct ?? '—'}%`
      : 'Cohort & statutory applicability not submitted',
    required: 'Reviewed source bundle, cohort declaration, evidence-backed conditions & active external rate cap',
    blockers: appBlockers,
    responsibleRole:
      input.applicability.approvalStatus === 'SUBMITTED' ? 'CHECKER' : appEval === 'PASS' ? 'NONE' : 'CS_LEGAL',
    nextAction: {
      screenId: input.applicability.approvalStatus === 'SUBMITTED' ? 'P1-S07' : 'P1-S05',
      sectionTab: 'applicability',
      labelKey:
        input.applicability.approvalStatus === 'SUBMITTED'
          ? 'ph1ActReviewApplicability'
          : appEval === 'PASS'
            ? 'ph1ActViewApplicability'
            : 'ph1ActContinueApplicability',
      canAct:
        input.applicability.approvalStatus === 'SUBMITTED' ? input.actorCanCheck : input.actorCanMake,
    },
    evaluatedAt: input.evaluatedAtIso,
    environment: 'SANDBOX',
    dependencyIds: ['01_LEGAL_IDENTITY'],
  };

  // 03 Financial Inputs & NOF
  const finBlockers: string[] = [];
  if (input.financials.approvalStatus === 'NOT_STARTED') finBlockers.push('FINANCIAL_INPUTS_NOT_STARTED');
  if (input.financials.approvalStatus === 'RETURNED') finBlockers.push('FINANCIAL_REVISION_RETURNED');
  if (input.financials.approvalStatus === 'SUBMITTED') finBlockers.push('AWAITING_CHECKER_FINANCIAL_REVIEW');
  if (input.financials.auditedHistoryStatus === 'UNAVAILABLE_NEW_COMPANY') {
    finBlockers.push('NEW_COMPANY_AUDITED_HISTORY_UNAVAILABLE');
  }
  if (!input.financials.hasSignedEvidence) finBlockers.push('MISSING_SIGNED_CA_EVIDENCE');
  if (!input.financials.npaKnown) finBlockers.push('NPA_INPUTS_UNRESOLVED');
  if (input.financials.ambiguousOrExpired) finBlockers.push('FINANCIAL_REVISION_EXPIRED_OR_AMBIGUOUS');
  if (input.financials.nofMismatchWithProfile) finBlockers.push('NOF_RECONCILIATION_MISMATCH');
  if (input.financials.nofPaise !== null && input.financials.nofPaise < parsePaise('2000000.00')) {
    finBlockers.push('BELOW_STATUTORY_NOF_FLOOR');
  }
  if (input.financials.capacityExceeded) finBlockers.push('DEPOSIT_CAPACITY_EXCEEDED_OR_ZERO');

  const finHardFail =
    (input.financials.nofPaise !== null && input.financials.nofPaise < parsePaise('2000000.00')) ||
    input.financials.capacityExceeded ||
    input.financials.nofMismatchWithProfile;
  const finEval: Phase1EvaluationStatus =
    input.financials.approvalStatus === 'APPROVED' && finBlockers.length === 0
      ? 'PASS'
      : finHardFail
        ? 'FAIL'
        : 'UNRESOLVED';

  const card03: Phase1ReadinessCard = {
    section: '03_FINANCIAL_NOF',
    titleKey: 'ph1Sec03Title',
    approvalStatus: input.financials.approvalStatus,
    evaluationStatus: finEval,
    effectiveAt: input.financials.effectiveAt,
    sourceRevision: input.financials.revisionNumber ? `Rev ${input.financials.revisionNumber}` : null,
    observed:
      input.financials.nofPaise !== null
        ? `NOF ₹${formatPaise(input.financials.nofPaise)} · Headroom ₹${input.financials.remainingCapacityFormatted ?? '—'}`
        : input.financials.auditedHistoryStatus === 'UNAVAILABLE_NEW_COMPANY'
          ? 'Audited history unavailable (new entity)'
          : 'Financial snapshot missing',
    required: 'Independently reviewed NOF >= ₹20,00,000, signed CA evidence, matching profile & positive deposit headroom',
    blockers: finBlockers,
    responsibleRole:
      input.financials.approvalStatus === 'SUBMITTED' ? 'CHECKER' : finEval === 'PASS' ? 'NONE' : 'FINANCE',
    nextAction: {
      screenId: input.financials.approvalStatus === 'SUBMITTED' ? 'P1-S10' : 'P1-S08',
      sectionTab: 'financials',
      labelKey:
        input.financials.approvalStatus === 'SUBMITTED'
          ? 'ph1ActReviewFinancials'
          : finEval === 'PASS'
            ? 'ph1ActViewFinancials'
            : 'ph1ActResolveFinancials',
      canAct:
        input.financials.approvalStatus === 'SUBMITTED' ? input.actorCanCheck : input.actorCanMake,
    },
    evaluatedAt: input.evaluatedAtIso,
    environment: 'SANDBOX',
    dependencyIds: ['01_LEGAL_IDENTITY', '02_STATUTORY_APPLICABILITY'],
  };

  // 04 Rule 14 Reserve
  const resBlockers = [...input.reserve.reasons];
  if (input.reserve.approvalStatus !== 'APPROVED') {
    resBlockers.push(
      input.reserve.approvalStatus === 'SUBMITTED'
        ? 'AWAITING_CHECKER_RESERVE_REVIEW'
        : 'RESERVE_EVIDENCE_NOT_APPROVED',
    );
  }
  const resEval: Phase1EvaluationStatus =
    input.reserve.approvalStatus === 'APPROVED' &&
    input.reserve.outcome === 'COMPLIANT' &&
    resBlockers.length === 0
      ? 'PASS'
      : input.reserve.outcome === 'SHORTFALL'
        ? 'FAIL'
        : 'UNRESOLVED';

  const card04: Phase1ReadinessCard = {
    section: '04_RULE14_RESERVE',
    titleKey: 'ph1Sec04Title',
    approvalStatus: input.reserve.approvalStatus,
    evaluationStatus: resEval,
    effectiveAt: input.reserve.referenceDateIso,
    sourceRevision: input.reserve.calendarVersion ? `Cal v${input.reserve.calendarVersion}` : null,
    observed: input.reserve.referenceDateIso
      ? `Ref ${input.reserve.referenceDateIso} · Eligible ₹${input.reserve.eligibleFormatted} / Req ₹${input.reserve.requiredFormatted}`
      : 'Reserve reference calendar unresolved',
    required: 'Approved working-day calendar, complete company-wide ledger & >= 10% unencumbered reserve',
    blockers: resBlockers,
    responsibleRole:
      input.reserve.approvalStatus === 'SUBMITTED' ? 'CHECKER' : resEval === 'PASS' ? 'NONE' : 'FINANCE',
    nextAction: {
      screenId: input.reserve.approvalStatus === 'SUBMITTED' ? 'P1-S13' : 'P1-S11',
      sectionTab: 'reserve',
      labelKey:
        input.reserve.approvalStatus === 'SUBMITTED'
          ? 'ph1ActReviewReserve'
          : resEval === 'PASS'
            ? 'ph1ActViewReserve'
            : 'ph1ActResolveReserve',
      canAct:
        input.reserve.approvalStatus === 'SUBMITTED' ? input.actorCanCheck : input.actorCanMake,
    },
    evaluatedAt: input.evaluatedAtIso,
    environment: 'SANDBOX',
    dependencyIds: ['02_STATUTORY_APPLICABILITY', '03_FINANCIAL_NOF'],
  };

  const cards = [card01, card02, card03, card04];
  const passedSections = cards.filter((c) => c.evaluationStatus === 'PASS').length;

  let overallReadiness: Phase1OverallReadiness = 'ACTION_REQUIRED';
  if (cards.every((c) => c.approvalStatus === 'NOT_STARTED')) {
    overallReadiness = 'NOT_STARTED';
  } else if (passedSections === 4) {
    overallReadiness = 'READY_FOR_NEXT_PHASE';
  } else if (cards.some((c) => c.evaluationStatus === 'FAIL')) {
    overallReadiness = 'HELD';
  } else if (cards.some((c) => c.approvalStatus === 'SUBMITTED' && c.blockers.length <= 1)) {
    overallReadiness = 'WAITING_ON_REVIEW';
  }

  return {
    overallReadiness,
    passedSections,
    totalSections: 4,
    cards,
    phase2Dependencies: [
      'CA / CS / Legal statutory professional sign-off remains an external gate',
      'Phase 2 Bank Accounts, Teller Cash & Opening Balances configuration',
      'Live financial execution remains DISABLED (Sandbox only)',
    ],
    productionFinancialExecution: false,
    productionAuthorizationStatus: 'NOT_AUTHORIZED',
  };
}
