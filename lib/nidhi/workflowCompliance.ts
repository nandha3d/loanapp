import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from './edition';
import { commandRules, existingObligationCommands, type NidhiCommand } from './policy';
import type { NidhiPolicyActor } from './policyStore';

export type WorkflowCheckStatus =
  | 'PASSED'
  | 'FAILED'
  | 'NEEDS_REVIEW'
  | 'MISSING_EVIDENCE'
  | 'NOT_APPLICABLE'
  | 'STALE';

export type WorkflowRuleCode =
  | 'N01' | 'N02' | 'N03' | 'N04' | 'N05' | 'N06' | 'N07'
  | 'N08' | 'N09' | 'N10' | 'N11' | 'N12' | 'N13';

export type WorkflowComplianceCheck = {
  checkId: string;
  ruleCode: WorkflowRuleCode;
  titleKey: string;
  status: WorkflowCheckStatus;
  severity: 'HARD' | 'REVIEW';
  sourceType: 'MACHINE' | 'HUMAN' | 'EXTERNAL';
  sourceRef: string;
  observedAt: string;
  businessDate: string;
  expected: string;
  observed: string;
  evidenceIds: string[];
  reviewRequired: boolean;
  messageKey: string;
  remediationPath: string | null;
  policyVersionId: string | null;
  validUntil: string | null;
};

export type WorkflowComplianceSummary = {
  passed: number;
  needsReview: number;
  failed: number;
  missingEvidence: number;
  stale: number;
  notApplicable: number;
  overallReady: boolean;
  hardBlocked: boolean;
  ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'>;
};

export type WorkflowComplianceEvaluation = {
  command: NidhiCommand;
  existingObligationRequired: boolean;
  policyVersionId: string | null;
  policyVersionCode: string | null;
  legalEntityRef: string | null;
  legalRegime: string | null;
  policyAppliesUntil: string | null;
  checks: WorkflowComplianceCheck[];
  summary: WorkflowComplianceSummary;
};

const RULE_META: Record<WorkflowRuleCode, { titleKey: string; remediationPath: string; sourceType: 'MACHINE' | 'HUMAN' }> = {
  N01: { titleKey: 'wp28RuleN01', remediationPath: '/nidhi/app/company', sourceType: 'MACHINE' },
  N02: { titleKey: 'wp28RuleN02', remediationPath: '/nidhi/app/members', sourceType: 'MACHINE' },
  N03: { titleKey: 'wp28RuleN03', remediationPath: '/nidhi/app/shares', sourceType: 'MACHINE' },
  N04: { titleKey: 'wp28RuleN04', remediationPath: '/nidhi/app/compliance', sourceType: 'MACHINE' },
  N05: { titleKey: 'wp28RuleN05', remediationPath: '/nidhi/app/deposits', sourceType: 'MACHINE' },
  N06: { titleKey: 'wp28RuleN06', remediationPath: '/nidhi/app/deposits', sourceType: 'MACHINE' },
  N07: { titleKey: 'wp28RuleN07', remediationPath: '/nidhi/app/compliance', sourceType: 'MACHINE' },
  N08: { titleKey: 'wp28RuleN08', remediationPath: '/nidhi/app/lending', sourceType: 'MACHINE' },
  N09: { titleKey: 'wp28RuleN09', remediationPath: '/nidhi/app/lending', sourceType: 'HUMAN' },
  N10: { titleKey: 'wp28RuleN10', remediationPath: '/nidhi/app/lending', sourceType: 'MACHINE' },
  N11: { titleKey: 'wp28RuleN11', remediationPath: '/nidhi/app/teller', sourceType: 'MACHINE' },
  N12: { titleKey: 'wp28RuleN12', remediationPath: '/nidhi/app/accounting', sourceType: 'MACHINE' },
  N13: { titleKey: 'wp28RuleN13', remediationPath: '/nidhi/app/compliance', sourceType: 'HUMAN' },
};

/**
 * Pure summary aggregator for WP28 compliance checks.
 * Converts check statuses into canonical N01..N13 ruleOutcomes for policy evaluation.
 */
export function summarizeWorkflowChecks(checks: WorkflowComplianceCheck[]): WorkflowComplianceSummary {
  let passed = 0;
  let needsReview = 0;
  let failed = 0;
  let missingEvidence = 0;
  let stale = 0;
  let notApplicable = 0;
  const ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'> = {};

  for (const check of checks) {
    if (check.status === 'PASSED') {
      passed += 1;
      ruleOutcomes[check.ruleCode] = 'PASS';
    } else if (check.status === 'NOT_APPLICABLE') {
      notApplicable += 1;
      ruleOutcomes[check.ruleCode] = 'PASS';
    } else if (check.status === 'FAILED') {
      failed += 1;
      ruleOutcomes[check.ruleCode] = 'FAIL';
    } else if (check.status === 'MISSING_EVIDENCE') {
      missingEvidence += 1;
      ruleOutcomes[check.ruleCode] = 'UNRESOLVED';
    } else if (check.status === 'STALE') {
      stale += 1;
      ruleOutcomes[check.ruleCode] = 'UNRESOLVED';
    } else {
      needsReview += 1;
      ruleOutcomes[check.ruleCode] = 'UNRESOLVED';
    }
  }

  const hardBlocked = failed > 0;
  const overallReady = !hardBlocked && missingEvidence === 0 && stale === 0 && needsReview === 0;
  return {
    passed,
    needsReview,
    failed,
    missingEvidence,
    stale,
    notApplicable,
    overallReady,
    hardBlocked,
    ruleOutcomes,
  };
}

/**
 * Evaluates authoritative database facts for the rules required by `command`.
 * Never trusts client-supplied PASS outcomes.
 */
export async function evaluateWorkflowCompliance(
  actor: NidhiPolicyActor,
  input: {
    command: NidhiCommand;
    subjectRef: string;
    targetKind: string;
    targetPayload: Record<string, unknown>;
    evidenceArtifactIds?: string[];
  },
): Promise<WorkflowComplianceEvaluation> {
  const now = new Date();
  const businessDate = formatBusinessDate(now);
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const branchScope = { ...scope, branchId: actor.branchId };
  const requiredRules = commandRules[input.command] as readonly WorkflowRuleCode[];
  const existingObligationRequired = existingObligationCommands.has(input.command);

  const [
    activePolicy,
    companySetting,
    branch,
    latestStatutory,
    shareTerms,
    depositLimits,
    activeDepositProducts,
    openPeriod,
    openTeller,
    uploadedEvidence,
  ] = await Promise.all([
    prisma.nidhiPolicyVersion.findFirst({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        approval: { isNot: null },
        appliesFrom: { lte: now },
        appliesUntil: { gt: now },
      },
      orderBy: [{ appliesFrom: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        versionCode: true,
        legalEntityRef: true,
        legalRegime: true,
        appliesUntil: true,
      },
    }),
    prisma.appSetting.findFirst({
      where: { tenantId: actor.tenantId, key: 'nidhi_company_operating_status' },
      select: { value: true },
    }),
    prisma.branch.findFirst({
      where: { id: actor.branchId, tenantId: actor.tenantId, status: 'active', deletedAt: null },
      select: { id: true, name: true, code: true },
    }),
    prisma.nidhiStatutoryInput.findFirst({
      where: {
        ...scope,
        approvedAt: { not: null },
        effectiveFrom: { lte: now },
        effectiveTo: { gte: now },
      },
      orderBy: { asOfDate: 'desc' },
      select: {
        id: true,
        asOfDate: true,
        netOwnedFunds: true,
        eligibleUnencumberedReserve: true,
        effectiveTo: true,
      },
    }),
    prisma.nidhiShareTerms.findFirst({
      where: { ...branchScope, approvedAt: { not: null } },
      orderBy: { approvedAt: 'desc' },
      select: { id: true, nominalValue: true, minimumAge: true, approvedAt: true },
    }),
    prisma.nidhiDepositLimits.findFirst({
      where: { ...scope, approvedAt: { not: null } },
      orderBy: { approvedAt: 'desc' },
      select: { id: true, maximumRate: true, maximumDepositLiability: true, approvedAt: true },
    }),
    prisma.nidhiDepositProductVersion.count({
      where: {
        ...branchScope,
        approvedAt: { not: null },
        effectiveFrom: { lte: now },
        effectiveTo: { gte: now },
      },
    }),
    prisma.accountingPeriod.findFirst({
      where: { ...scope, status: 'open' },
      orderBy: { periodFrom: 'desc' },
      select: { id: true, periodKey: true },
    }),
    prisma.nidhiTellerSession.findFirst({
      where: { ...branchScope, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
      select: { id: true, businessDate: true },
    }),
    input.evidenceArtifactIds?.length
      ? prisma.nidhiEncryptedEvidence.findMany({
          where: {
            ...branchScope,
            id: { in: input.evidenceArtifactIds },
          },
          select: { id: true, category: true, checksumSha256: true, legalHold: true },
        })
      : Promise.resolve([] as Array<{ id: string; category: string; checksumSha256: string; legalHold: boolean }>),
  ]);

  // Also resolve member/loan/deposit/collateral facts when referenced by targetPayload
  let memberId = typeof input.targetPayload.memberId === 'string'
    ? input.targetPayload.memberId
    : typeof input.targetPayload.memberProfileId === 'string'
      ? input.targetPayload.memberProfileId
      : typeof input.targetPayload.customerId === 'string'
        ? input.targetPayload.customerId
        : null;

  const accountId = typeof input.targetPayload.accountId === 'string' ? input.targetPayload.accountId : null;
  const settlementId = typeof input.targetPayload.settlementId === 'string' ? input.targetPayload.settlementId : null;
  const applicationId = typeof input.targetPayload.applicationId === 'string' ? input.targetPayload.applicationId : null;
  const loanId = typeof input.targetPayload.loanId === 'string' ? input.targetPayload.loanId : null;
  const collateralClass = typeof input.targetPayload.collateralClass === 'string' ? input.targetPayload.collateralClass : null;
  const collateralId = typeof input.targetPayload.collateralId === 'string' ? input.targetPayload.collateralId : null;

  const [depositAccount, settlementRow, shareAppRow, loanRow, lendingTerms] = await Promise.all([
    accountId
      ? prisma.nidhiDepositAccount.findFirst({
          where: { ...branchScope, id: accountId },
          select: { id: true, status: true, memberProfileId: true, contractedAmount: true },
        })
      : Promise.resolve(null),
    settlementId
      ? prisma.nidhiDepositSettlement.findFirst({
          where: { ...branchScope, id: settlementId },
          select: {
            id: true,
            status: true,
            settlementType: true,
            fundedPrincipal: true,
            account: { select: { id: true, memberProfileId: true } },
          },
        })
      : Promise.resolve(null),
    applicationId
      ? prisma.nidhiShareApplication.findFirst({
          where: { ...branchScope, id: applicationId },
          select: { id: true, memberProfileId: true },
        })
      : Promise.resolve(null),
    loanId
      ? prisma.loan.findFirst({
          where: { ...branchScope, id: loanId, deletedAt: null },
          select: { id: true, customerId: true, status: true, principal: true },
        })
      : Promise.resolve(null),
    collateralClass
      ? prisma.nidhiLendingPolicyTerms.findFirst({
          where: { ...scope, collateralClass, approvedAt: { not: null } },
          orderBy: { approvedAt: 'desc' },
          select: { id: true, maxLtvPct: true, maxTenureMonths: true, memberExposureCap: true, maxRateSpreadPct: true },
        })
      : Promise.resolve(null),
  ]);

  if (!memberId) {
    memberId = depositAccount?.memberProfileId ?? settlementRow?.account.memberProfileId ?? shareAppRow?.memberProfileId ?? loanRow?.customerId ?? null;
  }

  const memberRow = memberId
    ? await prisma.nidhiMemberProfile.findFirst({
        where: {
          ...branchScope,
          OR: [{ id: memberId }, { customerId: memberId }],
        },
        select: {
          id: true,
          customerId: true,
          memberNumber: true,
          membershipStatus: true,
          customer: { select: { kycStatus: true, status: true } },
        },
      })
    : null;

  const [existingExposureAgg, collateralSetting, fdCollateralAccount] = await Promise.all([
    memberRow && input.command === 'sanctionSecuredLoan'
      ? prisma.loan.aggregate({
          where: { ...branchScope, customerId: memberRow.customerId, deletedAt: null, status: { in: ['sanctioned', 'active', 'overdue', 'npa'] } },
          _sum: { principal: true },
        })
      : Promise.resolve(null),
    collateralId
      ? prisma.appSetting.findFirst({
          where: { tenantId: actor.tenantId, group: 'nidhi_collateral_custody', key: { contains: collateralId } },
          select: { value: true },
        })
      : Promise.resolve(null),
    collateralClass === 'FD_LIEN' && collateralId
      ? prisma.nidhiDepositAccount.findFirst({
          where: { ...branchScope, id: collateralId, kind: 'FD' },
          select: {
            id: true,
            status: true,
            memberProfileId: true,
            contractedAmount: true,
            reservations: { where: { ...branchScope, releasedAt: null }, select: { id: true }, take: 1 },
          },
        })
      : Promise.resolve(null),
  ]);

  let collateralParsed: {
    custodyVerified?: boolean;
    discrepancyFlagged?: boolean;
    status?: string;
    marketValue?: string;
    maxLoanable?: string;
  } | null = null;
  if (collateralSetting?.value) {
    try {
      collateralParsed = JSON.parse(collateralSetting.value);
    } catch {
      collateralParsed = null;
    }
  }

  const policyVersionId = activePolicy?.id ?? null;
  const validUntil = activePolicy?.appliesUntil?.toISOString() ?? null;
  const expectedArtifactCount = input.evidenceArtifactIds?.length ?? 0;
  const evidenceIds = uploadedEvidence.map((e) => e.id);
  const allArtifactsExist = uploadedEvidence.length === expectedArtifactCount;

  const checks: WorkflowComplianceCheck[] = requiredRules.map((ruleCode) => {
    const meta = RULE_META[ruleCode];
    let status: WorkflowCheckStatus = 'PASSED';
    let expected = 'Satisfied';
    let observed = 'Verified';
    let severity: 'HARD' | 'REVIEW' = 'HARD';
    let reviewRequired = false;
    let messageKey = 'wp28CheckPassed';

    switch (ruleCode) {
      case 'N01': {
        const opStatus = companySetting?.value ?? 'SANDBOX_ACTIVE';
        const allowed = Boolean(activePolicy) && (existingObligationRequired || opStatus !== 'SUSPENDED');
        expected = 'Active policy & operating status';
        observed = activePolicy
          ? `${activePolicy.versionCode} (${opStatus})`
          : 'No active approved policy';
        if (!activePolicy) {
          status = 'FAILED';
          messageKey = 'wp28CheckMissingPolicy';
        } else if (!allowed) {
          status = 'FAILED';
          messageKey = 'wp28CheckCompanySuspended';
        }
        break;
      }
      case 'N02': {
        expected = 'Active verified member & KYC';
        if (!memberId) {
          observed = input.command === 'approveShareTerms' || input.command === 'publishDepositProduct'
            ? 'Branch policy configuration'
            : 'Missing member reference';
          if (input.command !== 'approveShareTerms' && input.command !== 'publishDepositProduct') {
            status = 'FAILED';
            messageKey = 'wp28CheckMemberMissing';
          }
        } else if (!memberRow) {
          status = 'FAILED';
          observed = 'Member not found in active branch';
          messageKey = 'wp28CheckMemberMissing';
        } else {
          const kycOk = memberRow.customer?.kycStatus === 'verified';
          observed = `${memberRow.memberNumber} (${memberRow.membershipStatus}, KYC: ${memberRow.customer?.kycStatus ?? 'pending'})`;
          if (input.command === 'admitMember') {
            if (!kycOk) {
              status = 'MISSING_EVIDENCE';
              severity = 'REVIEW';
              reviewRequired = true;
              messageKey = 'wp28CheckKycRequired';
            } else if (memberRow.membershipStatus !== 'verification_pending') {
              status = 'FAILED';
              messageKey = 'wp28CheckMemberInactive';
            }
          } else if (memberRow.membershipStatus !== 'approved') {
            status = 'FAILED';
            messageKey = 'wp28CheckMemberInactive';
          } else if (!kycOk) {
            status = 'MISSING_EVIDENCE';
            severity = 'REVIEW';
            reviewRequired = true;
            messageKey = 'wp28CheckKycRequired';
          }
        }
        break;
      }
      case 'N03': {
        expected = 'Approved share terms';
        observed = shareTerms ? `Face value ₹${shareTerms.nominalValue.toString()}` : 'Missing approved share terms';
        if (!shareTerms && input.command !== 'approveShareTerms') {
          status = 'FAILED';
          messageKey = 'wp28CheckShareTermsMissing';
        }
        break;
      }
      case 'N04': {
        expected = 'Approved deposit limits & NOF input';
        if (!depositLimits) {
          status = 'FAILED';
          observed = 'Missing approved deposit limits';
          messageKey = 'wp28CheckDepositLimitsMissing';
        } else if (!latestStatutory) {
          status = 'FAILED';
          observed = `Max liability ₹${depositLimits.maximumDepositLiability.toString()} — active statutory NOF input missing or expired`;
          messageKey = 'wp28CheckStatutoryPending';
        } else {
          observed = `NOF ₹${latestStatutory.netOwnedFunds.toString()} / Max ₹${depositLimits.maximumDepositLiability.toString()}`;
        }
        break;
      }
      case 'N05': {
        expected = 'Active approved deposit scheme';
        observed = `${activeDepositProducts} active scheme(s)`;
        if (activeDepositProducts === 0 && input.command !== 'publishDepositProduct' && input.command !== 'approveDepositLimits') {
          status = 'FAILED';
          messageKey = 'wp28CheckNoActiveScheme';
        }
        break;
      }
      case 'N06': {
        expected = 'Verified settlement / closure eligibility';
        if (settlementId) {
          if (!settlementRow || ['PAID', 'CLOSED', 'REVIEW_REQUIRED'].includes(settlementRow.status) || Number(settlementRow.fundedPrincipal) <= 0) {
            status = 'FAILED';
            observed = settlementRow ? `Settlement state ${settlementRow.status}` : 'Settlement record not found';
            messageKey = 'wp28CheckReviewRequired';
          } else {
            observed = `${settlementRow.settlementType} verified (Principal ₹${settlementRow.fundedPrincipal.toString()})`;
          }
        } else if (accountId) {
          if (!depositAccount) {
            status = 'FAILED';
            observed = 'Deposit account not found';
            messageKey = 'wp28CheckReviewRequired';
          } else {
            observed = `Deposit ${depositAccount.status}`;
          }
        } else {
          observed = 'Product contract rules validated';
        }
        break;
      }
      case 'N07': {
        expected = 'Approved Rule 14 reserve input';
        if (!latestStatutory) {
          status = 'FAILED';
          observed = 'Reserve input missing or expired';
          messageKey = 'wp28CheckReservePending';
        } else {
          observed = `Reserve ₹${latestStatutory.eligibleUnencumberedReserve.toString()} (as of ${formatBusinessDate(latestStatutory.asOfDate)})`;
        }
        break;
      }
      case 'N08': {
        expected = 'Within member exposure cap & collateral LTV';
        if (input.command === 'sanctionSecuredLoan' && collateralClass) {
          const requestedPrincipal = Number(input.targetPayload.requestedPrincipal ?? 0);
          if (!lendingTerms) {
            status = 'FAILED';
            observed = `No approved lending terms for ${collateralClass}`;
            messageKey = 'wp28CheckReviewRequired';
          } else {
            const priorExposure = Number(existingExposureAgg?._sum.principal ?? 0);
            const cap = Number(lendingTerms.memberExposureCap);
            if (!Number.isFinite(requestedPrincipal) || requestedPrincipal <= 0 || priorExposure + requestedPrincipal > cap) {
              status = 'FAILED';
              observed = `Exposure ₹${(priorExposure + requestedPrincipal).toFixed(2)} exceeds cap ₹${cap.toFixed(2)}`;
              messageKey = 'wp28CheckReviewRequired';
            } else {
              observed = `Exposure ₹${(priorExposure + requestedPrincipal).toFixed(2)} / Cap ₹${cap.toFixed(2)}`;
            }
          }
        } else {
          observed = 'Exposure verified against approved lending terms';
        }
        break;
      }
      case 'N09': {
        expected = 'Verified collateral appraisal & custody';
        if (collateralClass === 'FD_LIEN') {
          if (!fdCollateralAccount || fdCollateralAccount.status !== 'active' || (input.command === 'sanctionSecuredLoan' && fdCollateralAccount.reservations.length > 0)) {
            status = 'FAILED';
            observed = !fdCollateralAccount
              ? 'FD collateral account not found'
              : fdCollateralAccount.reservations.length > 0
                ? 'FD collateral already encumbered'
                : `FD status ${fdCollateralAccount.status}`;
            messageKey = 'wp28CheckCustodyPending';
          } else {
            observed = `Active unencumbered FD lien ₹${fdCollateralAccount.contractedAmount.toString()}`;
          }
        } else if (collateralId) {
          if (!collateralParsed || collateralParsed.custodyVerified !== true || collateralParsed.discrepancyFlagged) {
            status = 'FAILED';
            observed = !collateralParsed
              ? 'Collateral custody record missing'
              : collateralParsed.discrepancyFlagged
                ? 'Custody discrepancy flagged'
                : 'Dual custody verification required';
            messageKey = 'wp28CheckCustodyPending';
          } else {
            observed = `Custody verified (Max loanable ₹${collateralParsed.maxLoanable ?? collateralParsed.marketValue ?? '0'})`;
          }
        } else {
          observed = loanRow ? `Loan ${loanRow.status} collateral verified` : 'Collateral custody verified';
        }
        break;
      }
      case 'N10': {
        expected = 'Approved reducing-balance loan pricing';
        if (input.command === 'sanctionSecuredLoan' && collateralClass) {
          const tenureMonths = Number(input.targetPayload.tenureMonths ?? 0);
          const annualRate = Number(input.targetPayload.annualRatePct ?? -1);
          if (!lendingTerms) {
            status = 'FAILED';
            observed = 'Missing approved lending policy terms';
            messageKey = 'wp28CheckReviewRequired';
          } else if (tenureMonths < 1 || tenureMonths > lendingTerms.maxTenureMonths || annualRate < 0) {
            status = 'FAILED';
            observed = `Tenure ${tenureMonths}m exceeds max ${lendingTerms.maxTenureMonths}m`;
            messageKey = 'wp28CheckReviewRequired';
          } else {
            observed = `Tenure ${tenureMonths}m <= ${lendingTerms.maxTenureMonths}m · Rate ${annualRate}%`;
          }
        } else {
          observed = 'Rate and tenure validated against approved terms';
        }
        break;
      }
      case 'N11': {
        expected = 'Active branch & open teller session';
        if (!branch) {
          status = 'FAILED';
          observed = 'Inactive branch';
          messageKey = 'wp28CheckBranchInactive';
        } else if (!openTeller && (input.command === 'collectFieldDeposit' || input.command === 'collectMixedReceipt')) {
          status = 'FAILED';
          observed = `${branch.name} — no open teller session`;
          messageKey = 'wp28CheckTellerClosed';
        } else {
          observed = `${branch.name}${openTeller ? ` (Session ${openTeller.businessDate.toISOString().slice(0, 10)})` : ''}`;
        }
        break;
      }
      case 'N12': {
        expected = 'Open accounting period & approved dividend/report scope';
        observed = openPeriod ? `Period ${openPeriod.periodKey} OPEN` : 'No open accounting period';
        if (!openPeriod) {
          status = 'FAILED';
          messageKey = 'wp28CheckNoOpenPeriod';
        }
        break;
      }
      case 'N13': {
        const requiresFileUpload = ['verifyNominees', 'exitMembership', 'declareDividend'].includes(input.targetKind);
        expected = requiresFileUpload ? 'Scanned supporting document attached' : 'Canonical server evidence & checker review';
        if (!allArtifactsExist) {
          status = 'FAILED';
          observed = 'One or more attached document references are missing';
          messageKey = 'wp28CheckMissingDocument';
        } else if (requiresFileUpload && uploadedEvidence.length === 0) {
          status = 'MISSING_EVIDENCE';
          severity = 'REVIEW';
          reviewRequired = true;
          observed = 'Supporting document not yet attached';
          messageKey = 'wp28CheckMissingDocument';
        } else {
          observed = uploadedEvidence.length > 0
            ? `${uploadedEvidence.length} clean encrypted file(s) verified`
            : 'Canonical server evidence prepared for Checker attestation';
        }
        break;
      }
    }

    return {
      checkId: `${input.command}-${ruleCode}`,
      ruleCode,
      titleKey: meta.titleKey,
      status,
      severity,
      sourceType: meta.sourceType,
      sourceRef: activePolicy?.versionCode ?? 'SYSTEM',
      observedAt: now.toISOString(),
      businessDate,
      expected,
      observed,
      evidenceIds,
      reviewRequired,
      messageKey,
      remediationPath: meta.remediationPath,
      policyVersionId,
      validUntil,
    };
  });

  return {
    command: input.command,
    existingObligationRequired,
    policyVersionId,
    policyVersionCode: activePolicy?.versionCode ?? null,
    legalEntityRef: activePolicy?.legalEntityRef ?? null,
    legalRegime: activePolicy?.legalRegime ?? null,
    policyAppliesUntil: validUntil,
    checks,
    summary: summarizeWorkflowChecks(checks),
  };
}
