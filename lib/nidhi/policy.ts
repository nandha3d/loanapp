import { NIDHI_APP_TYPE } from './edition';

export const commandRules = {
  admitMember: ['N02'],
  verifyNominees: ['N02', 'N13'],
  approveShareTerms: ['N02', 'N03'],
  approveDepositLimits: ['N01', 'N04', 'N05', 'N07'],
  publishDepositProduct: ['N01', 'N05', 'N06', 'N13'],
  allotShares: ['N02', 'N03'],
  transferShares: ['N02', 'N03'],
  exitMembership: ['N02', 'N03', 'N13'],
  openDeposit: ['N01', 'N02', 'N03', 'N04', 'N05', 'N07', 'N13'],
  acceptDeposit: ['N01', 'N02', 'N04', 'N07', 'N13'],
  collectFieldDeposit: ['N01', 'N02', 'N04', 'N07', 'N11', 'N13'],
  collectMixedReceipt: ['N01', 'N02', 'N04', 'N07', 'N11', 'N13'],
  renewDeposit: ['N01', 'N02', 'N03', 'N04', 'N05', 'N07', 'N13'],
  sanctionSecuredLoan: ['N01', 'N02', 'N03', 'N08', 'N09', 'N10'],
  fundSecuredLoan: ['N01', 'N02', 'N03', 'N08', 'N09', 'N10', 'N13'],
  repayLoan: ['N13'],
  closeDeposit: ['N06', 'N13'],
  payInterest: ['N13'],
  payDividend: ['N12', 'N13'],
  recoverLoan: ['N09', 'N13'],
  transferBranchCash: ['N13'],
  correctFinancialEvent: ['N13'],
  activateImport: ['N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N07', 'N08', 'N09', 'N10', 'N11', 'N12', 'N13'],
} as const;

const prohibitedCommands = new Set([
  'originateUnsecuredLoan', 'openCurrentAccount', 'acceptPublicDeposit', 'repledgeMemberSecurity',
  'payDepositMobilizationCommission', 'publicDepositSolicitation', 'borrowToOnLend',
]);

export type NidhiCommand = keyof typeof commandRules;
type RuleId = (typeof commandRules)[NidhiCommand][number];

type SubjectScope = Readonly<{
  tenantId: string;
  appType: string;
  branchId: string;
  subjectId: string;
}>;

export type NidhiPolicyVersion = Readonly<{
  id: string;
  tenantId: string;
  status: 'DRAFT' | 'APPROVED' | 'REVOKED';
  appliesFrom: Date;
  appliesUntil: Date;
  makerId: string;
  checkerId: string;
  evidenceHash: string;
}>;

export type NidhiPolicyFacts = SubjectScope & Readonly<{
  ref: string;
  command: NidhiCommand;
  policyVersionId: string;
  observedAt: Date;
  validUntil: Date;
  existingObligation?: boolean;
  rules: Partial<Record<RuleId, 'PASS' | 'FAIL' | 'UNRESOLVED'>>;
}>;

type Reason = 'POLICY_SATISFIED' | 'PROHIBITED_COMMAND' | 'UNKNOWN_COMMAND' | 'SCOPE_MISMATCH' |
  'APPROVAL_REQUIRED' | 'FACTS_REQUIRED' | 'RULE_FAILED' | 'RULE_UNRESOLVED' | 'OBLIGATION_UNVERIFIED';

export const existingObligationCommands = new Set<NidhiCommand>([
  'repayLoan', 'closeDeposit', 'payInterest', 'recoverLoan', 'collectMixedReceipt', 'correctFinancialEvent',
]);

/**
 * Evaluate a snapshot for read-only policy review. Callers must supply server-owned scope,
 * verified approval records and evaluated facts. This result grants no execution authority.
 */
export function assessNidhiPolicy(
  command: string,
  scope: SubjectScope,
  version: NidhiPolicyVersion | null,
  facts: NidhiPolicyFacts | null,
  asOf: Date,
) {
  const decision = (status: 'ALLOW' | 'DENY' | 'REVIEW_REQUIRED', reason: Reason,
    refs?: { policyVersionId: string; factsRef?: string; rules?: readonly RuleId[] }) => ({
    status, reason, policyVersionId: refs?.policyVersionId ?? null, factsRef: refs?.factsRef ?? null,
    rules: refs?.rules ?? [], executionAllowed: false as const,
  });

  if (prohibitedCommands.has(command)) return decision('DENY', 'PROHIBITED_COMMAND');
  if (!Object.hasOwn(commandRules, command)) return decision('DENY', 'UNKNOWN_COMMAND');
  if (!scope.tenantId || !scope.branchId || !scope.subjectId || scope.appType !== NIDHI_APP_TYPE ||
      (version && version.tenantId !== scope.tenantId)) {
    return decision('DENY', 'SCOPE_MISMATCH');
  }

  const time = asOf.getTime();
  if (!version?.id || version.status !== 'APPROVED' ||
      !version.makerId || !version.checkerId || version.makerId === version.checkerId ||
      !/^[a-f0-9]{64}$/i.test(version.evidenceHash) ||
      !(version.appliesFrom.getTime() <= time && time < version.appliesUntil.getTime())) {
    return decision('REVIEW_REQUIRED', 'APPROVAL_REQUIRED');
  }

  const policyVersionId = version.id;
  if (!facts?.ref || facts.command !== command || facts.policyVersionId !== policyVersionId ||
      !(facts.observedAt.getTime() <= time && time < facts.validUntil.getTime())) {
    return decision('REVIEW_REQUIRED', 'FACTS_REQUIRED', { policyVersionId });
  }
  if (facts.tenantId !== scope.tenantId || facts.appType !== scope.appType ||
      facts.branchId !== scope.branchId || facts.subjectId !== scope.subjectId) {
    return decision('DENY', 'SCOPE_MISMATCH');
  }

  const refs = { policyVersionId, factsRef: facts.ref };
  const knownCommand = command as NidhiCommand;
  if (existingObligationCommands.has(knownCommand) && facts.existingObligation !== true) {
    return decision('REVIEW_REQUIRED', 'OBLIGATION_UNVERIFIED', refs);
  }
  const requiredRules = commandRules[knownCommand];
  const failed = requiredRules.filter((rule) => facts.rules[rule] === 'FAIL');
  if (failed.length) return decision('DENY', 'RULE_FAILED', { ...refs, rules: failed });
  const unresolved = requiredRules.filter((rule) => facts.rules[rule] !== 'PASS');
  if (unresolved.length) return decision('REVIEW_REQUIRED', 'RULE_UNRESOLVED', { ...refs, rules: unresolved });
  return decision('ALLOW', 'POLICY_SATISFIED', { ...refs, rules: requiredRules });
}
