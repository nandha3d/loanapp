import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { nidhiEvidenceHash, nidhiMoney } from './approvalIntent';

const Decimal = Prisma.Decimal.clone({ precision: 34 });

export type CompanyOperatingStatus = 'DRAFT' | 'SANDBOX' | 'ACTIVE_SANDBOX_SIM' | 'RESTRICTED_SERVICING_ONLY' | 'SUSPENDED';

export const companyLegalRevisionSchema = z.object({
  legalName: z.string().trim().min(2).max(120),
  registrationNumber: z.string().trim().min(4).max(80),
  incorporationDate: z.iso.date(),
  address: z.string().trim().min(5).max(240),
  supportEmail: z.string().trim().email().or(z.literal('')).optional(),
  supportPhone: z.string().trim().max(24).optional(),
  timezone: z.string().trim().min(2).max(60).optional(),
  fiscalYearStartMonth: z.number().int().min(1).max(12).optional(),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export type BranchEligibilityInput = {
  companyOperatingStatus: CompanyOperatingStatus | 'ACTIVE';
  profitableThreeYears: boolean;
  filingsCurrent: boolean;
  hasPermission: boolean;
  state: string;
  district: string;
  address: string;
  evidenceHash: string;
};

export function evaluateBranchActivationEligibility(input: BranchEligibilityInput): {
  eligible: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (input.companyOperatingStatus === 'DRAFT' || input.companyOperatingStatus === 'SUSPENDED') {
    reasons.push('COMPANY_STATUS_NOT_ELIGIBLE');
  }
  if (!input.profitableThreeYears) reasons.push('THREE_YEAR_PROFITABILITY_REQUIRED');
  if (!input.filingsCurrent) reasons.push('STATUTORY_FILINGS_OVERDUE');
  if (!input.hasPermission) reasons.push('REGULATORY_PERMISSION_REQUIRED');
  if (!input.state.trim() || !input.district.trim() || !input.address.trim()) {
    reasons.push('BRANCH_LOCATION_INCOMPLETE');
  }
  if (!/^[a-fA-F0-9]{64}$/.test(input.evidenceHash.trim())) {
    reasons.push('EVIDENCE_HASH_REQUIRED');
  }
  return { eligible: reasons.length === 0, reasons };
}

export function evaluateOperatingModeAction(
  status: CompanyOperatingStatus | 'ACTIVE',
  actionKind: 'LIVE_ORIGINATION' | 'SANDBOX_DEMO' | 'SERVICING' | 'READ',
): { allowed: boolean; errorCode: string | null } {
  if (actionKind === 'LIVE_ORIGINATION') {
    if (status === 'DRAFT' || status === 'SANDBOX' || status === 'ACTIVE_SANDBOX_SIM') {
      return { allowed: false, errorCode: 'NIDHI_COMPANY_NOT_LIVE_ACTIVE' };
    }
    if (status === 'SUSPENDED' || status === 'RESTRICTED_SERVICING_ONLY') {
      return { allowed: false, errorCode: 'NIDHI_COMPANY_SUSPENDED_NO_NEW_BUSINESS' };
    }
  }
  if ((status === 'SUSPENDED' || status === 'RESTRICTED_SERVICING_ONLY') && actionKind === 'SANDBOX_DEMO') {
    return { allowed: false, errorCode: 'NIDHI_COMPANY_SUSPENDED_NO_NEW_BUSINESS' };
  }
  return { allowed: true, errorCode: null };
}

export type BranchLimitVersion = {
  version: number;
  maxMakerAmount: string;
  maxCashAmount: string;
  effectiveFrom: string;
  approved: boolean;
  reason?: string;
};

export function evaluateBranchAuthorityLimit(
  amount: string,
  limit: Pick<BranchLimitVersion, 'maxMakerAmount' | 'effectiveFrom' | 'approved'> | null,
  asOfDate: string,
): { withinLimit: boolean; routeToApproval: boolean; reason: string } {
  const amt = new Decimal(nidhiMoney.parse(amount));
  if (!limit || !limit.approved) {
    return { withinLimit: false, routeToApproval: true, reason: 'APPROVED_BRANCH_LIMIT_REQUIRED' };
  }
  if (asOfDate < limit.effectiveFrom) {
    return { withinLimit: false, routeToApproval: true, reason: 'LIMIT_NOT_YET_EFFECTIVE' };
  }
  const cap = new Decimal(nidhiMoney.parse(limit.maxMakerAmount));
  if (amt.gt(cap)) {
    return { withinLimit: false, routeToApproval: true, reason: 'EXCEEDS_BRANCH_AUTHORITY_LIMIT' };
  }
  return { withinLimit: true, routeToApproval: false, reason: 'WITHIN_BRANCH_LIMIT' };
}

export type ApprovalRuleVersion = {
  version: string;
  action: string;
  minAmount: string;
  maxAmount: string;
  scope: 'BRANCH' | 'ENTITY';
  requiredApproverRole: string;
};

export function evaluateApprovalRuleVersion(
  rules: readonly ApprovalRuleVersion[],
  input: { action: string; amount: string; scope: 'BRANCH' | 'ENTITY' },
): ApprovalRuleVersion {
  const amt = new Decimal(nidhiMoney.parse(input.amount));
  const matched = rules.find((rule) => {
    if (rule.action !== input.action || rule.scope !== input.scope) return false;
    return amt.gte(rule.minAmount) && amt.lte(rule.maxAmount);
  });
  if (!matched) throw new Error('NIDHI_APPROVAL_RULE_MISSING');
  return matched;
}
