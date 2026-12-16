import { Prisma } from '@prisma/client';

const Dec = Prisma.Decimal.clone({ precision: 34 });

function parseMoneyToPaise(raw: string | number | Prisma.Decimal | null | undefined, allowZero = true): bigint {
  const s = String(raw ?? '0.00').trim();
  if (!/^-?(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(s)) {
    throw new Error('NIDHI_MONEY_FORMAT_INVALID');
  }
  const d = new Dec(s);
  if (d.isNegative() || (!allowZero && d.isZero())) {
    throw new Error('NIDHI_MONEY_NON_POSITIVE');
  }
  return BigInt(d.times(100).toFixed(0));
}

export function formatPaise(paise: bigint): string {
  const sign = paise < BigInt(0) ? '-' : '';
  const abs = paise < BigInt(0) ? -paise : paise;
  const whole = abs / BigInt(100);
  const frac = (abs % BigInt(100)).toString().padStart(2, '0');
  return `${sign}${whole.toString()}.${frac}`;
}

export type BranchRule10Input = {
  isRegisteredOffice: boolean;
  registeredOfficeState: string;
  registeredOfficeDistrict: string;
  branchState: string;
  branchDistrict: string;
  address: string;
  existingActiveSameDistrictCount: number;
  profitableThreeYears: boolean;
  filingsCurrent: boolean;
  filingRef?: string | null;
  rdPermissionRef?: string | null;
  rdPermissionEvidenceId?: string | null;
  companyOperatingStatus: string;
  effectiveFromIso: string;
  businessDateIso: string;
  intimationDueAtIso?: string | null;
  intimationFiledAtIso?: string | null;
};

export type BranchRule10Result = {
  eligible: boolean;
  rdPermissionRequired: boolean;
  effectiveState: 'ACTIVE' | 'APPROVED_FUTURE' | 'PLANNED_HELD';
  intimationOverdue: boolean;
  reasons: string[];
};

/** Evaluates Rule 10 Nidhi branch expansion eligibility and future effective-date status. */
export function evaluateBranchRule10Eligibility(input: BranchRule10Input): BranchRule10Result {
  const reasons: string[] = [];
  const regState = input.registeredOfficeState.trim().toLowerCase();
  const regDist = input.registeredOfficeDistrict.trim().toLowerCase();
  const brState = input.branchState.trim().toLowerCase();
  const brDist = input.branchDistrict.trim().toLowerCase();

  if (!input.address.trim() || !brState || !brDist) {
    reasons.push('BRANCH_LOCATION_INCOMPLETE');
  }

  let rdPermissionRequired = false;
  if (!input.isRegisteredOffice) {
    if (['DRAFT', 'SUSPENDED'].includes(input.companyOperatingStatus)) {
      reasons.push('COMPANY_OPERATING_STATUS_NOT_ELIGIBLE');
    }
    if (!regState || !regDist) {
      reasons.push('REGISTERED_OFFICE_LOCATION_UNRESOLVED');
    } else if (brState && brState !== regState) {
      reasons.push('OUT_OF_STATE_BRANCH_PROHIBITED');
    } else if (brDist && (brDist !== regDist || input.existingActiveSameDistrictCount >= 3)) {
      rdPermissionRequired = true;
      if (!input.rdPermissionRef?.trim() || !input.rdPermissionEvidenceId?.trim()) {
        reasons.push('REGIONAL_DIRECTOR_PERMISSION_REQUIRED');
      }
    }
    if (!input.profitableThreeYears) {
      reasons.push('THREE_YEAR_NET_PROFIT_REQUIRED');
    }
    if (!input.filingsCurrent || !input.filingRef?.trim()) {
      reasons.push('CURRENT_STATUTORY_FILINGS_REQUIRED');
    }
  }

  const intimationOverdue = Boolean(
    input.intimationDueAtIso &&
      !input.intimationFiledAtIso &&
      input.businessDateIso > input.intimationDueAtIso,
  );

  const eligible = reasons.length === 0;
  let effectiveState: BranchRule10Result['effectiveState'] = 'PLANNED_HELD';
  if (eligible) {
    effectiveState = input.effectiveFromIso > input.businessDateIso ? 'APPROVED_FUTURE' : 'ACTIVE';
  }

  return { eligible, rdPermissionRequired, effectiveState, intimationOverdue, reasons };
}

/** Validates per-transaction and daily cumulative branch limits using exact paise arithmetic. */
export function evaluateBranchLimitHeadroom(input: {
  perTxnCap: string;
  dailyCumulativeCap: string;
  alreadyCommittedPaise: bigint;
  requestedAmount: string;
  effectiveFromIso: string;
  effectiveToIso?: string | null;
  businessDateIso: string;
}): {
  allowed: boolean;
  reason: string | null;
  requestedPaise: bigint;
  remainingDailyPaise: bigint;
} {
  const perTxnPaise = parseMoneyToPaise(input.perTxnCap, true);
  const dailyPaise = parseMoneyToPaise(input.dailyCumulativeCap, true);
  const reqPaise = parseMoneyToPaise(input.requestedAmount, false);

  if (input.businessDateIso < input.effectiveFromIso || (input.effectiveToIso && input.businessDateIso > input.effectiveToIso)) {
    return { allowed: false, reason: 'BRANCH_LIMIT_NOT_EFFECTIVE', requestedPaise: reqPaise, remainingDailyPaise: BigInt(0) };
  }
  if (reqPaise > perTxnPaise) {
    return {
      allowed: false,
      reason: 'EXCEEDS_PER_TRANSACTION_LIMIT',
      requestedPaise: reqPaise,
      remainingDailyPaise: dailyPaise > input.alreadyCommittedPaise ? dailyPaise - input.alreadyCommittedPaise : BigInt(0),
    };
  }
  if (input.alreadyCommittedPaise + reqPaise > dailyPaise) {
    return {
      allowed: false,
      reason: 'EXCEEDS_DAILY_CUMULATIVE_LIMIT',
      requestedPaise: reqPaise,
      remainingDailyPaise: dailyPaise > input.alreadyCommittedPaise ? dailyPaise - input.alreadyCommittedPaise : BigInt(0),
    };
  }
  return {
    allowed: true,
    reason: null,
    requestedPaise: reqPaise,
    remainingDailyPaise: dailyPaise - (input.alreadyCommittedPaise + reqPaise),
  };
}

export const REQUIRED_COA_ROLE_CATALOGUE = [
  { roleKey: 'bank_account', label: 'Operating House Bank Account', expectedClassType: 'asset' },
  { roleKey: 'branch_cash', label: 'Branch Teller Cash Control', expectedClassType: 'asset' },
  { roleKey: 'agent_cash', label: 'Field Agent Cash in Transit', expectedClassType: 'asset' },
  { roleKey: 'loan_receivable', label: 'Secured Loan Principal Receivable', expectedClassType: 'asset' },
  { roleKey: 'loan_interest_receivable', label: 'Loan Interest Receivable', expectedClassType: 'asset' },
  { roleKey: 'share_subscription_pending', label: 'Share Application Money Pending Allotment', expectedClassType: 'liability' },
  { roleKey: 'share_capital', label: 'Paid-Up Equity Share Capital', expectedClassType: 'equity' },
  { roleKey: 'fd_liability', label: 'Fixed Deposit Principal Liability', expectedClassType: 'liability' },
  { roleKey: 'rd_liability', label: 'Recurring Deposit Liability', expectedClassType: 'liability' },
  { roleKey: 'savings_liability', label: 'Savings Deposit Liability', expectedClassType: 'liability' },
  { roleKey: 'interest_payable', label: 'Accrued Deposit Interest Payable', expectedClassType: 'liability' },
  { roleKey: 'matured_payable', label: 'Matured Deposits Payable', expectedClassType: 'liability' },
  { roleKey: 'unclaimed_payable', label: 'Unclaimed Matured Deposits Payable', expectedClassType: 'liability' },
  { roleKey: 'tds_payable', label: 'TDS Payable on Deposit Interest', expectedClassType: 'liability' },
  { roleKey: 'interbranch_clearing', label: 'Inter-Branch Fund Clearing', expectedClassType: 'asset' },
  { roleKey: 'interest_expense', label: 'Deposit Interest Expense', expectedClassType: 'expense' },
  { roleKey: 'penalty_income', label: 'Loan Penalty & Premature Charge Income', expectedClassType: 'income' },
] as const;

export type CoaCatalogueCheckResult = {
  totalRequired: number;
  validMappedCount: number;
  complete: boolean;
  missingRoles: string[];
  mismatchedRoles: Array<{ roleKey: string; expectedClassType: string; actualClassType: string }>;
};

/** Evaluates approved COA role mappings against canonical accounting classifications without hardcoding counts. */
export function evaluateCoaRoleCatalogue(
  mappings: ReadonlyArray<{
    roleKey: string;
    expectedClassType: string;
    accountClassType: string;
    accountActive: boolean;
    approved: boolean;
    effectiveFromIso: string;
  }>,
  businessDateIso: string,
): CoaCatalogueCheckResult {
  const byRole = new Map<string, (typeof mappings)[number]>();
  for (const m of mappings) {
    if (m.approved && m.effectiveFromIso <= businessDateIso) {
      byRole.set(m.roleKey, m);
    }
  }
  const missingRoles: string[] = [];
  const mismatchedRoles: CoaCatalogueCheckResult['mismatchedRoles'] = [];
  let validMappedCount = 0;

  for (const spec of REQUIRED_COA_ROLE_CATALOGUE) {
    const mapped = byRole.get(spec.roleKey);
    if (!mapped || !mapped.accountActive) {
      missingRoles.push(spec.roleKey);
      continue;
    }
    if (mapped.accountClassType.toLowerCase() !== spec.expectedClassType.toLowerCase()) {
      mismatchedRoles.push({
        roleKey: spec.roleKey,
        expectedClassType: spec.expectedClassType,
        actualClassType: mapped.accountClassType,
      });
      continue;
    }
    validMappedCount++;
  }

  return {
    totalRequired: REQUIRED_COA_ROLE_CATALOGUE.length,
    validMappedCount,
    complete: missingRoles.length === 0 && mismatchedRoles.length === 0,
    missingRoles,
    mismatchedRoles,
  };
}

export type OpeningBalanceLineInput = {
  accountId: string;
  roleKey?: string | null;
  debit: string;
  credit: string;
};

export type OpeningSubledgerControlInput = {
  memberShareCapital: string;
  fdLiability: string;
  rdLiability: string;
  loanReceivable: string;
  cashAndBank: string;
};

/** Validates double-entry balance and subledger equality on a cutover opening balance snapshot. */
export function validateOpeningBalanceSnapshot(input: {
  mode: 'ZERO_BALANCE' | 'OPENING_BALANCES';
  lines: readonly OpeningBalanceLineInput[];
  accountRolesById: ReadonlyMap<string, { roleKeys: string[]; classType: string }>;
  subledger: OpeningSubledgerControlInput;
}): {
  balanced: boolean;
  subledgerMatched: boolean;
  totalDebitFormatted: string;
  totalCreditFormatted: string;
  varianceFormatted: string;
  reasons: string[];
} {
  const reasons: string[] = [];
  let totalDebit = BigInt(0);
  let totalCredit = BigInt(0);

  let tbShareEquity = BigInt(0);
  let tbFdLiab = BigInt(0);
  let tbRdLiab = BigInt(0);
  let tbLoans = BigInt(0);
  let tbCashBank = BigInt(0);

  for (const line of input.lines) {
    const dr = parseMoneyToPaise(line.debit, true);
    const cr = parseMoneyToPaise(line.credit, true);
    if (dr > BigInt(0) && cr > BigInt(0)) {
      reasons.push('OPENING_LINE_BOTH_DEBIT_AND_CREDIT');
    }
    totalDebit += dr;
    totalCredit += cr;

    const info = input.accountRolesById.get(line.accountId);
    const roles = new Set([
      ...(info?.roleKeys ?? []),
      ...(line.roleKey ? [line.roleKey] : []),
    ]);
    if (roles.has('share_capital')) tbShareEquity += cr - dr;
    if (roles.has('fd_liability')) tbFdLiab += cr - dr;
    if (roles.has('rd_liability')) tbRdLiab += cr - dr;
    if (roles.has('loan_receivable')) tbLoans += dr - cr;
    if (roles.has('bank_account') || roles.has('branch_cash')) tbCashBank += dr - cr;
  }

  const subShare = parseMoneyToPaise(input.subledger.memberShareCapital, true);
  const subFd = parseMoneyToPaise(input.subledger.fdLiability, true);
  const subRd = parseMoneyToPaise(input.subledger.rdLiability, true);
  const subLoans = parseMoneyToPaise(input.subledger.loanReceivable, true);
  const subCash = parseMoneyToPaise(input.subledger.cashAndBank, true);

  if (input.mode === 'ZERO_BALANCE') {
    const anyNonZero =
      totalDebit !== BigInt(0) ||
      totalCredit !== BigInt(0) ||
      subShare !== BigInt(0) ||
      subFd !== BigInt(0) ||
      subRd !== BigInt(0) ||
      subLoans !== BigInt(0) ||
      subCash !== BigInt(0);
    if (anyNonZero) reasons.push('ZERO_BALANCE_MODE_REQUIRES_ALL_ZEROS');
    return {
      balanced: !anyNonZero,
      subledgerMatched: !anyNonZero,
      totalDebitFormatted: formatPaise(totalDebit),
      totalCreditFormatted: formatPaise(totalCredit),
      varianceFormatted: formatPaise(totalDebit - totalCredit),
      reasons,
    };
  }

  if (input.lines.length < 2 || totalDebit === BigInt(0)) {
    reasons.push('OPENING_LINES_REQUIRED');
  }
  const balanced = totalDebit === totalCredit && totalDebit > BigInt(0);
  if (!balanced) reasons.push('TRIAL_BALANCE_OUT_OF_BALANCE');

  let subledgerMatched = true;
  if (tbShareEquity !== subShare) { subledgerMatched = false; reasons.push('SUBLEDGER_SHARE_CAPITAL_MISMATCH'); }
  if (tbFdLiab !== subFd) { subledgerMatched = false; reasons.push('SUBLEDGER_FD_LIABILITY_MISMATCH'); }
  if (tbRdLiab !== subRd) { subledgerMatched = false; reasons.push('SUBLEDGER_RD_LIABILITY_MISMATCH'); }
  if (tbLoans !== subLoans) { subledgerMatched = false; reasons.push('SUBLEDGER_LOAN_RECEIVABLE_MISMATCH'); }
  if (tbCashBank !== subCash) { subledgerMatched = false; reasons.push('SUBLEDGER_CASH_BANK_MISMATCH'); }

  return {
    balanced,
    subledgerMatched,
    totalDebitFormatted: formatPaise(totalDebit),
    totalCreditFormatted: formatPaise(totalCredit),
    varianceFormatted: formatPaise(totalDebit - totalCredit),
    reasons,
  };
}

/** Validates Share Terms against Rule 7 / Rule 8 statutory floors and checks non-overlapping effective intervals. */
export function evaluateShareTermsStatutoryAndOverlap(input: {
  nominalValue: string;
  issueFeePerShare: string;
  minimumAge: number;
  minimumAdmissionShares: number;
  minimumFdShares: number;
  minimumRdShares: number;
  minimumSavingsShares: number;
  effectiveFromIso: string;
  effectiveToIso?: string | null;
  existingApprovedIntervals: ReadonlyArray<{ id: string; revisionNumber: number; effectiveFromIso: string; effectiveToIso: string | null }>;
  supersedesId?: string | null;
}): { valid: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const nominalPaise = parseMoneyToPaise(input.nominalValue, false);
  const feePaise = parseMoneyToPaise(input.issueFeePerShare, true);

  if (nominalPaise < BigInt(1000)) reasons.push('SHARE_NOMINAL_BELOW_RULE7_TEN_RUPEES');
  if (feePaise !== BigInt(0)) reasons.push('SHARE_ISSUE_FEE_PROHIBITED_RULE7_2');
  if (input.minimumAge < 18) reasons.push('MINIMUM_AGE_BELOW_RULE8_18');
  if (input.minimumAdmissionShares < 0) reasons.push('NEGATIVE_ADMISSION_SHARES');

  // Rule 7(3): FD >= 10 equity shares or INR 100 equivalent; RD / Savings >= 1 equity share
  const minFdFor100 = Number((BigInt(10_000) + nominalPaise - BigInt(1)) / nominalPaise);
  const fdStatutoryFloor = Math.min(10, minFdFor100);
  if (input.minimumFdShares < fdStatutoryFloor) reasons.push('FD_SHARES_BELOW_STATUTORY_FLOOR');
  if (input.minimumRdShares < 1) reasons.push('RD_SHARES_BELOW_STATUTORY_FLOOR');
  if (input.minimumSavingsShares < 1) reasons.push('SAVINGS_SHARES_BELOW_STATUTORY_FLOOR');

  if (input.effectiveToIso && input.effectiveToIso < input.effectiveFromIso) {
    reasons.push('INVALID_EFFECTIVE_DATE_WINDOW');
  }

  for (const prev of input.existingApprovedIntervals) {
    if (input.supersedesId && prev.id === input.supersedesId) continue;
    const prevEnd = prev.effectiveToIso ?? '9999-12-31';
    const curEnd = input.effectiveToIso ?? '9999-12-31';
    // Overlap if intervals intersect and neither starts strictly after an open-ended superseded predecessor
    if (prev.effectiveToIso && !(curEnd < prev.effectiveFromIso || input.effectiveFromIso > prevEnd)) {
      reasons.push('OVERLAPPING_EFFECTIVE_SHARE_POLICY_WINDOW');
      break;
    }
    if (!prev.effectiveToIso && input.effectiveFromIso <= prev.effectiveFromIso && !input.supersedesId) {
      reasons.push('OVERLAPPING_EFFECTIVE_SHARE_POLICY_WINDOW');
      break;
    }
  }

  return { valid: reasons.length === 0, reasons };
}

export type Phase2ReadinessSummary = {
  businessDateIso: string;
  phase1DependencyStatus: string;
  registeredOfficeReady: boolean;
  optionalBranchesSummary: { planned: number; active: number; held: number; servicingOnly: number; closed: number };
  section05Status: 'NOT_STARTED' | 'ACTION_REQUIRED' | 'WAITING_REVIEW' | 'HELD' | 'PASS';
  section06BankChannelReady: boolean;
  section06CashChannelReady: boolean;
  section06Status: 'NOT_STARTED' | 'ACTION_REQUIRED' | 'WAITING_REVIEW' | 'HELD' | 'PASS';
  section07PolicyReady: boolean;
  section07CapitalReady: boolean;
  section07Status: 'NOT_STARTED' | 'ACTION_REQUIRED' | 'WAITING_REVIEW' | 'HELD' | 'PASS';
  overallReadiness: 'NOT_STARTED' | 'ACTION_REQUIRED' | 'WAITING_REVIEW' | 'HELD' | 'READY_FOR_NEXT_PHASE';
  blockers: string[];
  productionFinancialExecution: false;
  productionAuthorizationStatus: 'NOT_AUTHORIZED';
};

/** Derives Phase 2 operational readiness separating registered office, optional branches, bank vs cash channels, and production lock. */
export function computePhase2ReadinessProjection(input: {
  businessDateIso: string;
  phase1OverallReadiness: string;
  registeredOfficeApproved: boolean;
  branchCounts: Phase2ReadinessSummary['optionalBranchesSummary'];
  hasApprovedBranchLimits: boolean;
  activeStaffCount: number;
  hasMakerAndChecker: boolean;
  pendingSection05Tasks: number;
  hasApprovedHouseBank: boolean;
  coaComplete: boolean;
  openingSnapshotApproved: boolean;
  openPeriodMatchesBusinessDate: boolean;
  hasOpenTellerSession: boolean;
  pendingSection06Tasks: number;
  hasApprovedShareTerms: boolean;
  hasApprovedCapitalCeiling: boolean;
  capitalExceeded: boolean;
  pendingSection07Tasks: number;
}): Phase2ReadinessSummary {
  const blockers: string[] = [];
  if (input.phase1OverallReadiness !== 'READY_FOR_NEXT_PHASE') {
    blockers.push('PHASE1_PREREQUISITE_NOT_READY');
  }

  const s05Ok = input.registeredOfficeApproved && input.hasApprovedBranchLimits && input.hasMakerAndChecker && input.activeStaffCount >= 2;
  if (!input.registeredOfficeApproved) blockers.push('REGISTERED_OFFICE_GOVERNANCE_REQUIRED');
  if (!input.hasApprovedBranchLimits) blockers.push('BRANCH_AUTHORITY_LIMITS_REQUIRED');
  if (!input.hasMakerAndChecker) blockers.push('INDEPENDENT_MAKER_AND_CHECKER_REQUIRED');

  const section05Status: Phase2ReadinessSummary['section05Status'] = s05Ok
    ? 'PASS'
    : input.pendingSection05Tasks > 0
      ? 'WAITING_REVIEW'
      : input.activeStaffCount > 0
        ? 'ACTION_REQUIRED'
        : 'NOT_STARTED';

  const bankReady = input.hasApprovedHouseBank && input.coaComplete && input.openingSnapshotApproved && input.openPeriodMatchesBusinessDate;
  const cashReady = bankReady && input.hasOpenTellerSession;
  if (!input.hasApprovedHouseBank) blockers.push('HOUSE_BANK_ACCOUNT_REQUIRED');
  if (!input.coaComplete) blockers.push('COA_ROLE_MAPPINGS_INCOMPLETE');
  if (!input.openingSnapshotApproved) blockers.push('OPENING_BALANCE_SNAPSHOT_REQUIRED');
  if (!input.openPeriodMatchesBusinessDate) blockers.push('OPEN_ACCOUNTING_PERIOD_REQUIRED');
  if (!cashReady) blockers.push('OPTIONAL_CASH_TELLER_SESSION_CLOSED');

  const section06Status: Phase2ReadinessSummary['section06Status'] = bankReady
    ? 'PASS'
    : input.pendingSection06Tasks > 0
      ? 'WAITING_REVIEW'
      : input.hasApprovedHouseBank || input.coaComplete
        ? 'ACTION_REQUIRED'
        : 'NOT_STARTED';

  const s07Ok = input.hasApprovedShareTerms && input.hasApprovedCapitalCeiling && !input.capitalExceeded;
  if (!input.hasApprovedShareTerms) blockers.push('MEMBERSHIP_SHARE_POLICY_REQUIRED');
  if (!input.hasApprovedCapitalCeiling) blockers.push('AUTHORIZED_CAPITAL_CEILING_REQUIRED');
  if (input.capitalExceeded) blockers.push('AUTHORIZED_CAPITAL_EXCEEDED');

  const section07Status: Phase2ReadinessSummary['section07Status'] = s07Ok
    ? 'PASS'
    : input.capitalExceeded
      ? 'HELD'
      : input.pendingSection07Tasks > 0
        ? 'WAITING_REVIEW'
        : input.hasApprovedShareTerms || input.hasApprovedCapitalCeiling
          ? 'ACTION_REQUIRED'
          : 'NOT_STARTED';

  const allReady = input.phase1OverallReadiness === 'READY_FOR_NEXT_PHASE' && s05Ok && bankReady && s07Ok;
  const overallReadiness: Phase2ReadinessSummary['overallReadiness'] = allReady
    ? 'READY_FOR_NEXT_PHASE'
    : input.capitalExceeded || input.phase1OverallReadiness === 'HELD'
      ? 'HELD'
      : input.pendingSection05Tasks + input.pendingSection06Tasks + input.pendingSection07Tasks > 0
        ? 'WAITING_REVIEW'
        : 'ACTION_REQUIRED';

  return {
    businessDateIso: input.businessDateIso,
    phase1DependencyStatus: input.phase1OverallReadiness,
    registeredOfficeReady: input.registeredOfficeApproved,
    optionalBranchesSummary: input.branchCounts,
    section05Status,
    section06BankChannelReady: bankReady,
    section06CashChannelReady: cashReady,
    section06Status,
    section07PolicyReady: input.hasApprovedShareTerms,
    section07CapitalReady: input.hasApprovedCapitalCeiling && !input.capitalExceeded,
    section07Status,
    overallReadiness,
    blockers,
    productionFinancialExecution: false,
    productionAuthorizationStatus: 'NOT_AUTHORIZED',
  };
}
