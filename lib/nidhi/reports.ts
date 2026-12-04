export type NidhiReportCategory =
  | 'MEMBERS_AND_SHARES'
  | 'DEPOSITS'
  | 'SECURED_LOANS'
  | 'OPERATIONS_AND_TELLER'
  | 'STATUTORY_AND_GL';

export interface NidhiReportDefinition {
  code: string;
  category: NidhiReportCategory;
  basis: 'accrual' | 'cash';
  scope: 'branch' | 'company_authorized';
  maskedFields: string[];
  requiresCaCsSignoff: boolean;
}

export const NIDHI_REPORT_CATALOGUE: NidhiReportDefinition[] = [
  { code: 'MEMBER_REGISTER', category: 'MEMBERS_AND_SHARES', basis: 'accrual', scope: 'branch', maskedFields: ['pan', 'aadhaar', 'phone'], requiresCaCsSignoff: false },
  { code: 'SHARE_ALLOTMENT_AND_TRANSFER', category: 'MEMBERS_AND_SHARES', basis: 'accrual', scope: 'branch', maskedFields: ['pan'], requiresCaCsSignoff: true },
  { code: 'DIVIDEND_REGISTER', category: 'MEMBERS_AND_SHARES', basis: 'accrual', scope: 'company_authorized', maskedFields: ['bankAccount'], requiresCaCsSignoff: true },
  { code: 'FD_RD_DEPOSIT_LEDGER', category: 'DEPOSITS', basis: 'accrual', scope: 'branch', maskedFields: ['nomineeId'], requiresCaCsSignoff: false },
  { code: 'LOAN_OUTSTANDING_AND_OVERDUE', category: 'SECURED_LOANS', basis: 'accrual', scope: 'branch', maskedFields: ['phone'], requiresCaCsSignoff: false },
  { code: 'GOLD_CUSTODY_AND_VALUATION', category: 'SECURED_LOANS', basis: 'accrual', scope: 'branch', maskedFields: [], requiresCaCsSignoff: true },
  { code: 'NPA_AND_PROVISIONING', category: 'SECURED_LOANS', basis: 'accrual', scope: 'company_authorized', maskedFields: [], requiresCaCsSignoff: true },
  { code: 'TELLER_DAYBOOK_AND_HANDOVER', category: 'OPERATIONS_AND_TELLER', basis: 'cash', scope: 'branch', maskedFields: [], requiresCaCsSignoff: false },
  { code: 'GL_TRIAL_BALANCE_AND_REC', category: 'STATUTORY_AND_GL', basis: 'accrual', scope: 'branch', maskedFields: [], requiresCaCsSignoff: true },
  { code: 'NDH_3_HALF_YEARLY_WORKPAPER', category: 'STATUTORY_AND_GL', basis: 'accrual', scope: 'company_authorized', maskedFields: ['pan', 'aadhaar'], requiresCaCsSignoff: true },
  { code: 'RULE_14_RESERVE_SNAPSHOT', category: 'STATUTORY_AND_GL', basis: 'accrual', scope: 'company_authorized', maskedFields: [], requiresCaCsSignoff: true },
];

function parsePaise(value: string, field: string): bigint {
  const trimmed = value.trim();
  if (!/^-?(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/.test(trimmed)) {
    throw new Error(`NIDHI_INVALID_AMOUNT:${field}`);
  }
  const negative = trimmed.startsWith('-');
  const unsigned = negative ? trimmed.slice(1) : trimmed;
  const [whole, frac = ''] = unsigned.split('.');
  const paise = BigInt(whole) * BigInt(100) + BigInt(frac.padEnd(2, '0'));
  return negative ? -paise : paise;
}

function formatPaise(paise: bigint): string {
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const sign = paise < zero ? '-' : '';
  const abs = paise < zero ? -paise : paise;
  const whole = abs / hundred;
  const frac = (abs % hundred).toString().padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export interface NidhiComplianceSnapshotInput {
  asOfDate: string; // YYYY-MM-DD
  memberCount: number;
  paidUpEquityShareCapital: string;
  netOwnedFunds: string;
  currentDepositsOutstanding: string;
  eligibleUnencumberedReserve: string;
  reserveReferenceDate: string | null; // last working day of 2nd preceding month
  reserveReferenceAgeDays: number | null;
  npaGrossAmount: string;
  npaProvisionHeld: string;
  nofDepositMultiplier?: number; // default 20 per Rule 11
  minReservePct?: number; // default 10 per Rule 14
  signedCaInputsPresent: boolean;
  policyVersionStatus: 'draft' | 'approved' | 'expired';
  policyVersionCode: string;
}

export function buildNidhiComplianceSnapshot(input: NidhiComplianceSnapshotInput) {
  const zero = BigInt(0);
  const nofPaise = parsePaise(input.netOwnedFunds, 'netOwnedFunds');
  const depositsPaise = parsePaise(input.currentDepositsOutstanding, 'currentDepositsOutstanding');
  const reservePaise = parsePaise(input.eligibleUnencumberedReserve, 'eligibleUnencumberedReserve');
  const npaGrossPaise = parsePaise(input.npaGrossAmount, 'npaGrossAmount');
  const npaProvPaise = parsePaise(input.npaProvisionHeld, 'npaProvisionHeld');

  const multiplier = BigInt(input.nofDepositMultiplier ?? 20);
  const depositCapPaise = nofPaise > zero ? nofPaise * multiplier : zero;
  const remainingDepositCapacityPaise = depositCapPaise - depositsPaise;

  const minReservePct = BigInt(input.minReservePct ?? 10);
  const requiredReservePaise = (depositsPaise * minReservePct) / BigInt(100);
  const reserveShortfallPaise = requiredReservePaise - reservePaise;

  const reviewReasons: string[] = [];
  if (!input.signedCaInputsPresent) reviewReasons.push('MISSING_SIGNED_CA_INPUTS');
  if (input.policyVersionStatus !== 'approved') reviewReasons.push('POLICY_VERSION_NOT_APPROVED');
  if (!input.reserveReferenceDate) reviewReasons.push('MISSING_RESERVE_REFERENCE_DATE');
  if (input.reserveReferenceAgeDays !== null && input.reserveReferenceAgeDays > 45) {
    reviewReasons.push('STALE_RESERVE_REFERENCE_SNAPSHOT');
  }
  if (remainingDepositCapacityPaise < zero) reviewReasons.push('DEPOSIT_CAP_EXCEEDED');
  if (reserveShortfallPaise > zero) reviewReasons.push('RULE_14_RESERVE_SHORTFALL');
  if (input.memberCount < 200) reviewReasons.push('BELOW_200_MEMBER_THRESHOLD');

  return {
    asOfDate: input.asOfDate,
    policyVersionCode: input.policyVersionCode,
    overallStatus: reviewReasons.length > 0 ? ('REVIEW_REQUIRED' as const) : ('COMPLIANT' as const),
    reviewReasons,
    metrics: {
      memberCount: input.memberCount,
      paidUpEquityShareCapital: formatPaise(parsePaise(input.paidUpEquityShareCapital, 'paidUpEquityShareCapital')),
      netOwnedFunds: formatPaise(nofPaise),
      depositCap: formatPaise(depositCapPaise),
      currentDepositsOutstanding: formatPaise(depositsPaise),
      remainingDepositCapacity: formatPaise(remainingDepositCapacityPaise),
      requiredRule14Reserve: formatPaise(requiredReservePaise),
      eligibleUnencumberedReserve: formatPaise(reservePaise),
      reserveShortfall: formatPaise(reserveShortfallPaise > zero ? reserveShortfallPaise : zero),
      reserveReferenceDate: input.reserveReferenceDate,
      npaGrossAmount: formatPaise(npaGrossPaise),
      npaProvisionHeld: formatPaise(npaProvPaise),
    },
  };
}

export interface NidhiBranchOperationalSummary {
  branchId: string;
  asOfTimestamp: string;
  activeMembers: number;
  fdPrincipalOutstanding: string;
  rdPrincipalOutstanding: string;
  accruedInterestPayable: string;
  loanPrincipalOutstanding: string;
  loanOverdueAmount: string;
  rdPlannedContributionsDue: string;
  cashHandoverPending: string;
  reconciliationExceptions: number;
}

export function buildNidhiManagementSummary(input: {
  requestedScope: 'branch' | 'company';
  isCompanyAuthorized: boolean;
  requestedBranchId?: string;
  branches: NidhiBranchOperationalSummary[];
}) {
  if (input.requestedScope === 'company' && !input.isCompanyAuthorized) {
    throw new Error('NIDHI_COMPANY_SCOPE_FORBIDDEN');
  }
  const scopedBranches =
    input.requestedScope === 'branch' && input.requestedBranchId
      ? input.branches.filter((b) => b.branchId === input.requestedBranchId)
      : input.branches;

  let activeMembers = 0;
  let fdPaise = BigInt(0);
  let rdPaise = BigInt(0);
  let interestPaise = BigInt(0);
  let loanPaise = BigInt(0);
  let loanOverduePaise = BigInt(0);
  let rdPlannedPaise = BigInt(0);
  let handoverPaise = BigInt(0);
  let reconciliationExceptions = 0;

  for (const b of scopedBranches) {
    activeMembers += b.activeMembers;
    fdPaise += parsePaise(b.fdPrincipalOutstanding, 'fdPrincipalOutstanding');
    rdPaise += parsePaise(b.rdPrincipalOutstanding, 'rdPrincipalOutstanding');
    interestPaise += parsePaise(b.accruedInterestPayable, 'accruedInterestPayable');
    loanPaise += parsePaise(b.loanPrincipalOutstanding, 'loanPrincipalOutstanding');
    loanOverduePaise += parsePaise(b.loanOverdueAmount, 'loanOverdueAmount');
    rdPlannedPaise += parsePaise(b.rdPlannedContributionsDue, 'rdPlannedContributionsDue');
    handoverPaise += parsePaise(b.cashHandoverPending, 'cashHandoverPending');
    reconciliationExceptions += b.reconciliationExceptions;
  }

  return {
    scope: input.requestedScope,
    branchCount: scopedBranches.length,
    activeMembers,
    fdPrincipalOutstanding: formatPaise(fdPaise),
    rdPrincipalOutstanding: formatPaise(rdPaise),
    accruedInterestPayable: formatPaise(interestPaise),
    loanPrincipalOutstanding: formatPaise(loanPaise),
    // Strictly separated from RD planned contributions per spec 11 §2
    receivables: {
      loanOverdueAmount: formatPaise(loanOverduePaise),
      rdPlannedContributionsDue: formatPaise(rdPlannedPaise),
    },
    cashHandoverPending: formatPaise(handoverPaise),
    reconciliationExceptions,
  };
}

export function buildNdh3Workpaper(input: {
  halfYearEndDate: string;
  dueDate: string;
  companyName: string;
  cin: string;
  snapshot: ReturnType<typeof buildNidhiComplianceSnapshot>;
  csReviewerId?: string | null;
}) {
  return {
    form: 'NDH-3' as const,
    halfYearEndDate: input.halfYearEndDate,
    statutoryDueDate: input.dueDate,
    companyName: input.companyName,
    cin: input.cin,
    filingClaim: 'WORKPAPER_ONLY_REQUIRES_CS_FILING' as const,
    verifiedByCs: Boolean(input.csReviewerId?.trim()),
    csReviewerId: input.csReviewerId?.trim() || null,
    complianceStatus: input.snapshot.overallStatus,
    reviewReasons: input.snapshot.reviewReasons,
    formFields: {
      partI_membersCount: input.snapshot.metrics.memberCount,
      partII_paidUpEquity: input.snapshot.metrics.paidUpEquityShareCapital,
      partIII_netOwnedFunds: input.snapshot.metrics.netOwnedFunds,
      partIV_totalDeposits: input.snapshot.metrics.currentDepositsOutstanding,
      partV_unencumberedDeposits: input.snapshot.metrics.eligibleUnencumberedReserve,
      partVI_npaGross: input.snapshot.metrics.npaGrossAmount,
      partVI_npaProvision: input.snapshot.metrics.npaProvisionHeld,
    },
  };
}
