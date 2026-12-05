import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';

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

export const DEFAULT_MIN_PAID_UP_EQUITY = '1000000.00'; // ₹10,00,000
export const DEFAULT_MIN_NOF = '2000000.00'; // ₹20,00,000
export const DEFAULT_MIN_MEMBERS = 200;

/**
 * Per Nidhi Rules, 2014 Rule 14: 10% unencumbered term deposit reserve is computed
 * on the last working day of the second preceding month relative to `asOfDate`.
 */
export function computeRule14ReferenceDate(asOfDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOfDate) || Number.isNaN(Date.parse(asOfDate)) ||
      new Date(asOfDate).toISOString().slice(0, 10) !== asOfDate) {
    throw new Error('NIDHI_INVALID_AS_OF_DATE');
  }
  const [yStr, mStr] = asOfDate.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1; // 0-based
  // Last calendar day of (monthIdx - 2): day 0 of (monthIdx - 1)
  const d = new Date(Date.UTC(year, monthIdx - 1, 0));
  // If Sunday (0), step back to Saturday (last working day)
  if (d.getUTCDay() === 0) {
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return d.toISOString().slice(0, 10);
}

export interface NidhiComplianceSnapshotInput {
  asOfDate: string; // YYYY-MM-DD
  memberCount: number;
  paidUpEquityShareCapital: string;
  netOwnedFunds: string;
  currentDepositsOutstanding: string;
  eligibleUnencumberedReserve: string;
  reserveReferenceDate: string | null;
  referenceDepositsOutstanding?: string;
  approvedReserveReferenceDate?: string;
  npaGrossAmount: string;
  npaProvisionHeld: string;
  nofDepositMultiplier?: number; // default 20 per Rule 11 (server-authorized only)
  minReservePct?: number; // default 10 per Rule 14 (server-authorized only)
  minPaidUpEquity?: string;
  minNof?: string;
  signedCaInputsPresent: boolean;
  policyVersionStatus: 'draft' | 'approved' | 'expired';
  policyVersionCode: string;
}

export function buildNidhiComplianceSnapshot(input: NidhiComplianceSnapshotInput) {
  const zero = BigInt(0);
  const equityPaise = parsePaise(input.paidUpEquityShareCapital, 'paidUpEquityShareCapital');
  const nofPaise = parsePaise(input.netOwnedFunds, 'netOwnedFunds');
  const depositsPaise = parsePaise(input.currentDepositsOutstanding, 'currentDepositsOutstanding');
  const reservePaise = parsePaise(input.eligibleUnencumberedReserve, 'eligibleUnencumberedReserve');
  const npaGrossPaise = parsePaise(input.npaGrossAmount, 'npaGrossAmount');
  const npaProvPaise = parsePaise(input.npaProvisionHeld, 'npaProvisionHeld');

  const minEquityPaise = parsePaise(input.minPaidUpEquity ?? DEFAULT_MIN_PAID_UP_EQUITY, 'minPaidUpEquity');
  const minNofPaise = parsePaise(input.minNof ?? DEFAULT_MIN_NOF, 'minNof');

  const multiplier = BigInt(input.nofDepositMultiplier ?? 20);
  const depositCapPaise = nofPaise > zero ? nofPaise * multiplier : zero;
  const remainingDepositCapacityPaise = depositCapPaise - depositsPaise;

  const minReservePct = BigInt(input.minReservePct ?? 10);
  const historicalPaise = input.referenceDepositsOutstanding === undefined ? null :
    parsePaise(input.referenceDepositsOutstanding, 'referenceDepositsOutstanding');
  if (historicalPaise !== null && historicalPaise < zero) throw new Error('NIDHI_INVALID_RESERVE_REFERENCE_BALANCE');
  const requiredReservePaise = historicalPaise === null ? zero :
    (historicalPaise * minReservePct + BigInt(99)) / BigInt(100);
  const reserveShortfallPaise = requiredReservePaise - reservePaise;

  const calendarCandidate = computeRule14ReferenceDate(input.asOfDate);
  const expectedRule14ReferenceDate = input.approvedReserveReferenceDate ?? calendarCandidate;

  const reviewReasons: string[] = [];
  if (!input.signedCaInputsPresent) reviewReasons.push('MISSING_SIGNED_CA_INPUTS');
  if (historicalPaise === null) reviewReasons.push('MISSING_RESERVE_REFERENCE_BALANCE');
  if (!input.approvedReserveReferenceDate) reviewReasons.push('MISSING_APPROVED_WORKING_DAY');
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(input.approvedReserveReferenceDate) ||
      Number.isNaN(Date.parse(input.approvedReserveReferenceDate)) ||
      new Date(input.approvedReserveReferenceDate).toISOString().slice(0, 10) !== input.approvedReserveReferenceDate ||
      input.approvedReserveReferenceDate.slice(0, 7) !== calendarCandidate.slice(0, 7)) reviewReasons.push('INVALID_APPROVED_WORKING_DAY');
  if (input.policyVersionStatus !== 'approved') reviewReasons.push('POLICY_VERSION_NOT_APPROVED');
  if (!input.reserveReferenceDate) {
    reviewReasons.push('MISSING_RESERVE_REFERENCE_DATE');
  } else if (input.reserveReferenceDate < expectedRule14ReferenceDate) {
    reviewReasons.push('STALE_RESERVE_REFERENCE_SNAPSHOT');
  } else if (input.reserveReferenceDate !== expectedRule14ReferenceDate) {
    reviewReasons.push('RULE_14_REFERENCE_DATE_MISMATCH');
  }
  if (equityPaise < minEquityPaise) reviewReasons.push('BELOW_MINIMUM_PAID_UP_EQUITY');
  if (nofPaise < minNofPaise) reviewReasons.push('BELOW_MINIMUM_NOF');
  if (remainingDepositCapacityPaise < zero) reviewReasons.push('DEPOSIT_CAP_EXCEEDED');
  if (historicalPaise !== null && reserveShortfallPaise > zero) reviewReasons.push('RULE_14_RESERVE_SHORTFALL');
  if (input.memberCount < DEFAULT_MIN_MEMBERS) reviewReasons.push('BELOW_200_MEMBER_THRESHOLD');

  return {
    asOfDate: input.asOfDate,
    policyVersionCode: input.policyVersionCode,
    expectedRule14ReferenceDate,
    reserveEvidenceAvailable: historicalPaise !== null && Boolean(input.approvedReserveReferenceDate) && input.signedCaInputsPresent,
    overallStatus: reviewReasons.length > 0 ? ('REVIEW_REQUIRED' as const) : ('COMPLIANT' as const),
    reviewReasons,
    metrics: {
      memberCount: input.memberCount,
      paidUpEquityShareCapital: formatPaise(equityPaise),
      netOwnedFunds: formatPaise(nofPaise),
      depositCap: formatPaise(depositCapPaise),
      currentDepositsOutstanding: formatPaise(depositsPaise),
      remainingDepositCapacity: formatPaise(remainingDepositCapacityPaise),
      requiredRule14Reserve: formatPaise(requiredReservePaise),
      referenceDepositsOutstanding: historicalPaise === null ? null : formatPaise(historicalPaise),
      eligibleUnencumberedReserve: formatPaise(reservePaise),
      reserveShortfall: formatPaise(reserveShortfallPaise > zero ? reserveShortfallPaise : zero),
      reserveReferenceDate: input.reserveReferenceDate,
      npaGrossAmount: formatPaise(npaGrossPaise),
      npaProvisionHeld: formatPaise(npaProvPaise),
    },
  };
}

/**
 * Authoritative server-side compliance snapshot:
 * Pulls member count, loan/NPA figures, and approved NidhiPolicyVersion parameters from DB.
 * Regulatory parameters cannot be overridden by the API caller.
 */
export async function buildNidhiComplianceSnapshotFromServer(
  scope: { tenantId: string; appType: string; branchId: string },
  asOfDate: string,
) {
  if (scope.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_INVALID_APP_SCOPE');
  }
  const now = new Date();
  const policyVersion = await prisma.nidhiPolicyVersion.findFirst({
    where: { tenantId: scope.tenantId, appType: scope.appType,
      appliesFrom: { lte: now }, appliesUntil: { gt: now }, approval: { isNot: null } },
    orderBy: { appliesFrom: 'desc' }, select: { versionCode: true },
  });
  // KYC customers are not the member register and overdue principal is not NPA.
  // Citation arrays cannot establish signed financial figures. Until Gate C/D
  // provides authoritative records, the numeric fixture is explicitly unavailable.
  const preview = buildNidhiComplianceSnapshot({
    asOfDate, memberCount: 0, paidUpEquityShareCapital: '0.00', netOwnedFunds: '0.00',
    currentDepositsOutstanding: '0.00', eligibleUnencumberedReserve: '0.00',
    reserveReferenceDate: null, npaGrossAmount: '0.00', npaProvisionHeld: '0.00',
    signedCaInputsPresent: false, policyVersionStatus: policyVersion ? 'approved' : 'draft',
    policyVersionCode: policyVersion?.versionCode ?? 'UNAPPROVED',
  });
  return { ...preview, dataAvailable: false as const, executionAllowed: false as const,
    overallStatus: 'REVIEW_REQUIRED' as const,
    reviewReasons: ['AUTHORITATIVE_FINANCIAL_FACTS_REQUIRED', ...preview.reviewReasons] };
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
