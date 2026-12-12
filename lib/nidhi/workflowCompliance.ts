import type { NidhiCommand } from './policy';
import { commandRules } from './policy';
import type { NidhiPolicyActor } from './policyStore';
import type { RegulatoryControlClass, NidhiCompanyCohort } from './regulatory/clauseCatalogue';
import type { WP29ClauseResult } from './regulatory/clauseEvaluators';
import {
  evaluateStatutoryCompliance,
  mapClauseStatusToWorkflowStatus,
  type OverallComplianceDisposition,
} from './regulatory/evaluator';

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
  // Additive WP29 statutory clause metadata
  clauseCode?: string;
  controlClass?: RegulatoryControlClass;
  citation?: string;
  sourceCode?: string;
  sourcePage?: string;
  formulaTrace?: string;
  applicable?: boolean;
  applicabilityReason?: string;
  unit?: string;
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
  // Additive WP29 statutory engine outputs
  bundleId?: string | null;
  bundleCode?: string | null;
  bundleStatus?: string;
  applicabilityProfileId?: string | null;
  applicabilityCohort?: NidhiCompanyCohort | null;
  factsDigest?: string;
  overallDisposition?: OverallComplianceDisposition;
  clauseResults?: WP29ClauseResult[];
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
 * Pure summary aggregator for WP28/WP29 compliance checks.
 * Converts check statuses into canonical N01..N13 ruleOutcomes for policy evaluation,
 * folding multi-clause groups so FAIL > UNRESOLVED > PASS.
 */
export function summarizeWorkflowChecks(checks: WorkflowComplianceCheck[]): WorkflowComplianceSummary {
  let passed = 0;
  let needsReview = 0;
  let failed = 0;
  let missingEvidence = 0;
  let stale = 0;
  let notApplicable = 0;
  const ruleOutcomes: Record<string, 'PASS' | 'FAIL' | 'UNRESOLVED'> = {};

  const rankOutcome = (v: 'PASS' | 'FAIL' | 'UNRESOLVED' | undefined) => (v === 'FAIL' ? 3 : v === 'UNRESOLVED' ? 2 : v === 'PASS' ? 1 : 0);
  const foldOutcome = (ruleCode: string, next: 'PASS' | 'FAIL' | 'UNRESOLVED') => {
    if (rankOutcome(next) >= rankOutcome(ruleOutcomes[ruleCode])) {
      ruleOutcomes[ruleCode] = next;
    }
  };

  for (const check of checks) {
    if (check.status === 'PASSED') {
      passed += 1;
      foldOutcome(check.ruleCode, 'PASS');
    } else if (check.status === 'NOT_APPLICABLE') {
      notApplicable += 1;
      foldOutcome(check.ruleCode, 'PASS');
    } else if (check.status === 'FAILED') {
      failed += 1;
      foldOutcome(check.ruleCode, 'FAIL');
    } else if (check.status === 'MISSING_EVIDENCE') {
      missingEvidence += 1;
      foldOutcome(check.ruleCode, 'UNRESOLVED');
    } else if (check.status === 'STALE') {
      stale += 1;
      foldOutcome(check.ruleCode, 'UNRESOLVED');
    } else {
      needsReview += 1;
      foldOutcome(check.ruleCode, 'UNRESOLVED');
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
 * Evaluates authoritative database facts through the WP29 versioned statutory compliance engine.
 * Never trusts client-supplied PASS outcomes and never infers clause PASS from overall ALLOW.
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
  const stat = await evaluateStatutoryCompliance(actor, {
    command: input.command,
    subjectRef: input.subjectRef,
    stage: 'PREVIEW',
    targetKind: input.targetKind,
    targetPayload: input.targetPayload,
    evidenceArtifactIds: input.evidenceArtifactIds,
  });

  const requiredRules = commandRules[input.command] as readonly WorkflowRuleCode[];
  const requiredSet = new Set<string>(requiredRules);
  const checks: WorkflowComplianceCheck[] = [];

  for (const clause of stat.clauseResults) {
    if (!requiredSet.has(clause.legacyGroup)) continue;
    const ruleCode = clause.legacyGroup as WorkflowRuleCode;
    const meta = RULE_META[ruleCode];
    const mappedStatus = mapClauseStatusToWorkflowStatus(clause.status);
    checks.push({
      checkId: `${input.command}-${clause.clauseCode}`,
      ruleCode,
      titleKey: meta.titleKey,
      status: mappedStatus,
      severity: clause.severity,
      sourceType: clause.controlClass === 'MANUAL_ATTESTATION' ? 'HUMAN' : 'MACHINE',
      sourceRef: `${clause.citation} [${clause.sourceCode} p.${clause.sourcePage}]`,
      observedAt: stat.evaluatedAt,
      businessDate: stat.businessDate,
      expected: clause.expected,
      observed: clause.observed,
      evidenceIds: clause.evidenceIds,
      reviewRequired: clause.reviewRequired,
      messageKey: clause.messageKey,
      remediationPath: clause.remediationPath ?? meta.remediationPath,
      policyVersionId: stat.policyVersionId,
      validUntil: stat.policyAppliesUntil,
      clauseCode: clause.clauseCode,
      controlClass: clause.controlClass,
      citation: clause.citation,
      sourceCode: clause.sourceCode,
      sourcePage: clause.sourcePage,
      formulaTrace: clause.formulaTrace,
      applicable: clause.applicable,
      applicabilityReason: clause.applicabilityReason,
      unit: clause.unit,
    });
  }

  // Ensure every rule in commandRules[command] has a live check (and no unmapped rule breaks NIDHI_POLICY_RULE_SET_MISMATCH)
  for (const ruleCode of requiredRules) {
    const existingForRule = checks.some((c) => c.ruleCode === ruleCode);
    const meta = RULE_META[ruleCode];

    if (ruleCode === 'N01' && !stat.policyVersionId) {
      checks.push({
        checkId: `${input.command}-N01-POLICY`,
        ruleCode: 'N01',
        titleKey: meta.titleKey,
        status: 'FAILED',
        severity: 'HARD',
        sourceType: 'MACHINE',
        sourceRef: 'Company Policy Version',
        observedAt: stat.evaluatedAt,
        businessDate: stat.businessDate,
        expected: 'Active Checker-approved policy version',
        observed: 'No active approved policy version found',
        evidenceIds: stat.facts.subject.evidenceArtifactIds,
        reviewRequired: true,
        messageKey: 'wp28CheckMissingPolicy',
        remediationPath: meta.remediationPath,
        policyVersionId: null,
        validUntil: null,
      });
      continue;
    }

    if (ruleCode === 'N12') {
      checks.push({
        checkId: `${input.command}-N12-PERIOD`,
        ruleCode: 'N12',
        titleKey: meta.titleKey,
        status: stat.openAccountingPeriod ? 'PASSED' : 'FAILED',
        severity: 'HARD',
        sourceType: 'MACHINE',
        sourceRef: stat.policyVersionCode ?? 'ACCOUNTING_PERIOD',
        observedAt: stat.evaluatedAt,
        businessDate: stat.businessDate,
        expected: 'Open accounting period',
        observed: stat.openAccountingPeriod ? 'Accounting period open' : 'No open accounting period',
        evidenceIds: stat.facts.subject.evidenceArtifactIds,
        reviewRequired: !stat.openAccountingPeriod,
        messageKey: stat.openAccountingPeriod ? 'wp28CheckPassed' : 'wp28CheckPeriodClosed',
        remediationPath: meta.remediationPath,
        policyVersionId: stat.policyVersionId,
        validUntil: stat.policyAppliesUntil,
      });
      continue;
    }

    if (ruleCode === 'N11' && !stat.branchOpen) {
      checks.push({
        checkId: `${input.command}-N11-BRANCH`,
        ruleCode: 'N11',
        titleKey: meta.titleKey,
        status: 'FAILED',
        severity: 'HARD',
        sourceType: 'MACHINE',
        sourceRef: 'BRANCH_AUTHORITY',
        observedAt: stat.evaluatedAt,
        businessDate: stat.businessDate,
        expected: 'Active branch authorization',
        observed: 'Active branch missing or suspended',
        evidenceIds: stat.facts.subject.evidenceArtifactIds,
        reviewRequired: true,
        messageKey: 'wp28CheckBranchInactive',
        remediationPath: meta.remediationPath,
        policyVersionId: stat.policyVersionId,
        validUntil: stat.policyAppliesUntil,
      });
      continue;
    }

    if (!existingForRule) {
      checks.push({
        checkId: `${input.command}-${ruleCode}-GROUP`,
        ruleCode,
        titleKey: meta.titleKey,
        status: 'NOT_APPLICABLE',
        severity: 'HARD',
        sourceType: meta.sourceType,
        sourceRef: stat.policyVersionCode ?? 'STATUTORY_ENGINE',
        observedAt: stat.evaluatedAt,
        businessDate: stat.businessDate,
        expected: 'Covered by applicable statutory clauses',
        observed: 'No blocking violation in this rule group',
        evidenceIds: stat.facts.subject.evidenceArtifactIds,
        reviewRequired: false,
        messageKey: 'wp28CheckNotApplicable',
        remediationPath: meta.remediationPath,
        policyVersionId: stat.policyVersionId,
        validUntil: stat.policyAppliesUntil,
      });
    }
  }

  // Propagate any cross-group clause block outside requiredSet (fail-closed)
  const blockingExtra = stat.clauseResults.filter(
    (c) => !requiredSet.has(c.legacyGroup) && ['FAIL', 'STALE', 'MISSING_EVIDENCE', 'NEEDS_REVIEW'].includes(c.status),
  );
  if (blockingExtra.length > 0 && checks.length > 0) {
    const firstBlock = blockingExtra[0];
    const targetRule = requiredRules[0];
    checks.push({
      checkId: `${input.command}-${firstBlock.clauseCode}-CROSS`,
      ruleCode: targetRule,
      titleKey: RULE_META[targetRule].titleKey,
      status: mapClauseStatusToWorkflowStatus(firstBlock.status),
      severity: firstBlock.severity,
      sourceType: 'MACHINE',
      sourceRef: `${firstBlock.citation} [${firstBlock.sourceCode} p.${firstBlock.sourcePage}]`,
      observedAt: stat.evaluatedAt,
      businessDate: stat.businessDate,
      expected: firstBlock.expected,
      observed: firstBlock.observed,
      evidenceIds: firstBlock.evidenceIds,
      reviewRequired: true,
      messageKey: firstBlock.messageKey,
      remediationPath: firstBlock.remediationPath,
      policyVersionId: stat.policyVersionId,
      validUntil: stat.policyAppliesUntil,
      clauseCode: firstBlock.clauseCode,
      controlClass: firstBlock.controlClass,
      citation: firstBlock.citation,
      sourceCode: firstBlock.sourceCode,
      sourcePage: firstBlock.sourcePage,
      formulaTrace: firstBlock.formulaTrace,
    });
  }

  return {
    command: input.command,
    existingObligationRequired: stat.existingObligationRequired,
    policyVersionId: stat.policyVersionId,
    policyVersionCode: stat.policyVersionCode,
    legalEntityRef: stat.legalEntityRef,
    legalRegime: stat.legalRegime,
    policyAppliesUntil: stat.policyAppliesUntil,
    checks,
    summary: summarizeWorkflowChecks(checks),
    bundleId: stat.bundleId,
    bundleCode: stat.bundleCode,
    bundleStatus: stat.bundleStatus,
    applicabilityProfileId: stat.applicabilityProfileId,
    applicabilityCohort: stat.applicabilityCohort,
    factsDigest: stat.factsDigest,
    overallDisposition: stat.overallDisposition,
    clauseResults: stat.clauseResults,
  };
}
