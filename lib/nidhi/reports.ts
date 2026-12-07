import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { classifyNidhiLoanNpa } from '@/lib/nidhi/lending';
import { assertSandboxPolicyAuthority, sandboxPolicyReviewerRole, type NidhiPolicyActor } from '@/lib/nidhi/policyStore';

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

export async function proposeNidhiStatutoryInput(
  actor: NidhiPolicyActor,
  input: {
    asOfDate: string;
    effectiveFrom: string;
    effectiveTo: string;
    paidUpEquityShareCapital: string;
    netOwnedFunds: string;
    eligibleUnencumberedReserve: string;
    approvedReserveReferenceDate: string;
    npaGrossAmount: string;
    npaProvisionHeld: string;
    evidenceHash: string;
    sourceDocumentRef: string;
    caReviewerId: string;
    csReviewerId?: string;
  },
) {
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'make');
    if (sandboxPolicyReviewerRole(actor.userId) !== 'maker') {
      throw new Error('NIDHI_POLICY_MAKER_REQUIRED');
    }
    if (!/^[a-f0-9]{64}$/i.test(input.evidenceHash)) {
      throw new Error('NIDHI_STATUTORY_EVIDENCE_HASH_REQUIRED');
    }
    return tx.nidhiStatutoryInput.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        asOfDate: new Date(`${input.asOfDate}T00:00:00.000Z`),
        effectiveFrom: new Date(`${input.effectiveFrom}T00:00:00.000Z`),
        effectiveTo: new Date(`${input.effectiveTo}T00:00:00.000Z`),
        paidUpEquityShareCapital: input.paidUpEquityShareCapital,
        netOwnedFunds: input.netOwnedFunds,
        eligibleUnencumberedReserve: input.eligibleUnencumberedReserve,
        approvedReserveReferenceDate: new Date(`${input.approvedReserveReferenceDate}T00:00:00.000Z`),
        npaGrossAmount: input.npaGrossAmount,
        npaProvisionHeld: input.npaProvisionHeld,
        evidenceHash: input.evidenceHash.toLowerCase(),
        sourceDocumentRef: input.sourceDocumentRef.trim(),
        caReviewerId: input.caReviewerId.trim(),
        csReviewerId: input.csReviewerId?.trim() || null,
        makerId: actor.userId,
      },
    });
  });
}

export async function approveNidhiStatutoryInput(
  actor: NidhiPolicyActor,
  statutoryInputId: string,
  evidenceHash: string,
) {
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'check');
    if (sandboxPolicyReviewerRole(actor.userId) !== 'checker') {
      throw new Error('NIDHI_POLICY_CHECKER_REQUIRED');
    }
    const existing = await tx.nidhiStatutoryInput.findFirst({
      where: { id: statutoryInputId, tenantId: actor.tenantId, appType: actor.appType },
    });
    if (!existing) throw new Error('NIDHI_STATUTORY_INPUT_NOT_FOUND');
    if (existing.approvedAt) throw new Error('NIDHI_STATUTORY_INPUT_ALREADY_APPROVED');
    if (existing.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    if (existing.evidenceHash !== evidenceHash.toLowerCase()) {
      throw new Error('NIDHI_STATUTORY_EVIDENCE_MISMATCH');
    }
    return tx.nidhiStatutoryInput.update({
      where: { id: existing.id },
      data: { checkerId: actor.userId, approvedAt: new Date() },
    });
  });
}

async function computeEffectiveDepositLiabilityInTx(
  tx: Prisma.TransactionClient,
  tenantId: string,
  appType: string,
  asOfDt: Date,
): Promise<string> {
  const [contribs, accruals, revisions, settlements] = await Promise.all([
    tx.nidhiDepositContribution.aggregate({
      where: {
        tenantId,
        appType,
        valueDate: { lte: asOfDt },
        event: { businessDate: { lte: asOfDt }, reversal: { is: null } },
      },
      _sum: { amount: true },
    }),
    tx.nidhiDepositAccrual.aggregate({
      where: {
        tenantId,
        appType,
        through: { lte: asOfDt },
        event: { businessDate: { lte: asOfDt }, reversal: { is: null } },
      },
      _sum: { amount: true },
    }),
    tx.nidhiDepositAccrualRevision.aggregate({
      where: {
        tenantId,
        appType,
        through: { lte: asOfDt },
        event: { businessDate: { lte: asOfDt }, reversal: { is: null } },
      },
      _sum: { deltaAmount: true },
    }),
    tx.nidhiDepositSettlement.aggregate({
      where: {
        tenantId,
        appType,
        status: 'SETTLED',
        businessDate: { lte: asOfDt },
      },
      _sum: { fundedPrincipal: true, grossEarnedInterest: true },
    }),
  ]);

  const gross = new Prisma.Decimal(contribs._sum.amount ?? 0)
    .plus(accruals._sum.amount ?? 0)
    .plus(revisions._sum.deltaAmount ?? 0);
  const settled = new Prisma.Decimal(settlements._sum.fundedPrincipal ?? 0)
    .plus(settlements._sum.grossEarnedInterest ?? 0);
  const net = gross.minus(settled);
  return (net.isNegative() ? new Prisma.Decimal(0) : net).toFixed(2);
}

export async function buildAuthoritativeEntityComplianceSnapshot(
  actor: NidhiPolicyActor,
  asOfDate: string,
) {
  if (actor.appType !== NIDHI_APP_TYPE || actor.role !== 'superadmin' || sandboxPolicyReviewerRole(actor.userId) !== 'checker') {
    throw new Error('NIDHI_ENTITY_COMPLIANCE_FORBIDDEN');
  }
  const now = new Date();
  const asOfDt = new Date(`${asOfDate}T00:00:00.000Z`);

  return prisma.$transaction(async (tx) => {
    const [memberCount, policyVersion, approvedInput, activeLoans] = await Promise.all([
      tx.nidhiMemberProfile.count({
        where: { tenantId: actor.tenantId, appType: actor.appType, membershipStatus: 'approved' },
      }),
      tx.nidhiPolicyVersion.findFirst({
        where: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          appliesFrom: { lte: now },
          appliesUntil: { gt: now },
          approval: { isNot: null },
        },
        orderBy: { appliesFrom: 'desc' },
        select: { versionCode: true },
      }),
      tx.nidhiStatutoryInput.findFirst({
        where: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          approvedAt: { not: null },
          effectiveFrom: { lte: asOfDt },
          effectiveTo: { gt: asOfDt },
        },
        orderBy: { approvedAt: 'desc' },
      }),
      tx.loan.findMany({
        where: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          status: { in: ['active', 'overdue', 'npa'] },
          deletedAt: null,
        },
        select: { principal: true, outstandingPrincipal: true, npaDaysOverdue: true, isSecured: true },
      }),
    ]);

    let derivedNpaGrossPaise = BigInt(0);
    let derivedNpaProvPaise = BigInt(0);
    for (const l of activeLoans) {
      const outStr = (l.outstandingPrincipal ?? l.principal).toFixed(2);
      const cls = classifyNidhiLoanNpa({
        daysOverdue: l.npaDaysOverdue,
        outstandingPrincipal: outStr,
        isSecured: l.isSecured,
      });
      if (l.npaDaysOverdue > 90) {
        derivedNpaGrossPaise += parsePaise(outStr, 'outstandingPrincipal');
      }
      derivedNpaProvPaise += parsePaise(cls.provisionAmount, 'provisionAmount');
    }

    const refDateStr = approvedInput
      ? approvedInput.approvedReserveReferenceDate.toISOString().slice(0, 10)
      : computeRule14ReferenceDate(asOfDate);
    const refDt = new Date(`${refDateStr}T00:00:00.000Z`);

    const [currentEffectiveDeposits, historicalEffectiveDeposits] = await Promise.all([
      computeEffectiveDepositLiabilityInTx(tx, actor.tenantId, actor.appType, asOfDt),
      computeEffectiveDepositLiabilityInTx(tx, actor.tenantId, actor.appType, refDt),
    ]);

    const snapshot = buildNidhiComplianceSnapshot({
      asOfDate,
      memberCount,
      paidUpEquityShareCapital: approvedInput?.paidUpEquityShareCapital.toFixed(2) ?? '0.00',
      netOwnedFunds: approvedInput?.netOwnedFunds.toFixed(2) ?? '0.00',
      currentDepositsOutstanding: currentEffectiveDeposits,
      referenceDepositsOutstanding: historicalEffectiveDeposits,
      eligibleUnencumberedReserve: approvedInput?.eligibleUnencumberedReserve.toFixed(2) ?? '0.00',
      reserveReferenceDate: approvedInput ? refDateStr : null,
      approvedReserveReferenceDate: approvedInput ? refDateStr : undefined,
      npaGrossAmount: approvedInput ? approvedInput.npaGrossAmount.toFixed(2) : formatPaise(derivedNpaGrossPaise),
      npaProvisionHeld: approvedInput ? approvedInput.npaProvisionHeld.toFixed(2) : formatPaise(derivedNpaProvPaise),
      signedCaInputsPresent: Boolean(approvedInput),
      policyVersionStatus: policyVersion ? 'approved' : 'draft',
      policyVersionCode: policyVersion?.versionCode ?? 'UNAPPROVED',
    });

    return {
      ...snapshot,
      statutoryInputId: approvedInput?.id ?? null,
      derivedLoanNpaGross: formatPaise(derivedNpaGrossPaise),
      derivedLoanProvision: formatPaise(derivedNpaProvPaise),
      dataAvailable: Boolean(approvedInput),
      executionAllowed: false as const,
    };
  });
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
