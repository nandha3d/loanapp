import { createHash } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '../edition';
import { resolveNidhiProfessionalDesignationsInTx } from '../authority';
import { isProductionFinancialExecutionEnabled } from '../execution/router';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { resolveCohortFromIncorporationDate } from './clauseEvaluators';
import {
  ALL_COMPANY_COHORTS,
  REGISTERED_HANDLER_KEYS,
  STARTER_STATUTORY_CLAUSES,
  validateCatalogueForPublication,
  type RegulatoryControlClass,
  type RegulatoryExecutionMode,
} from './clauseCatalogue';
import { REGULATORY_SOURCE_INVENTORY } from '../regulatorySourceCatalogue';

function canonicalDigest(value: unknown): string {
  const sortDeep = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(sortDeep);
    if (node && typeof node === 'object') {
      return Object.fromEntries(
        Object.keys(node as Record<string, unknown>)
          .sort()
          .map((k) => [k, sortDeep((node as Record<string, unknown>)[k])]),
      );
    }
    return node;
  };
  return createHash('sha256').update(JSON.stringify(sortDeep(value))).digest('hex');
}

export type CompanyPolicyFloorCandidate = {
  auditedNof?: string | null;
  maximumDepositLiability?: string | null;
  maximumDepositRatePct?: string | null;
  externalDepositRateCapPct?: string | null;
  minimumFdMonths?: number | null;
  minimumRdMonths?: number | null;
  maximumDepositMonths?: number | null;
  goldMaxLtvPct?: string | null;
  goldMaxTenureMonths?: number | null;
  propertyMaxLtvPct?: string | null;
  propertyMaxTenureMonths?: number | null;
  loanMaxRateSpreadPct?: string | null;
  proposedDividendRatePct?: string | null;
  shareNominalValue?: string | null;
  minimumMemberAge?: number | null;
  minimumAdmissionShares?: number | null;
  minimumFdShares?: number | null;
  minimumRdShares?: number | null;
  minimumSavingsShares?: number | null;
};

/**
 * Enforces WP29-US-B-03: company policies may tighten limits below statutory ceilings
 * (e.g. Gold LTV 70% < statutory 80%), but any attempt to weaken statutory ceilings fails closed.
 */
export function validateCompanyPolicyAgainstStatutoryBounds(
  candidate: CompanyPolicyFloorCandidate,
): { valid: true; labels: Array<{ controlClass: RegulatoryControlClass; label: string; statutoryCap: string; companyCap: string }> } | { valid: false; code: string; violations: string[] } {
  const violations: string[] = [];
  const labels: Array<{ controlClass: RegulatoryControlClass; label: string; statutoryCap: string; companyCap: string }> = [];

  if (candidate.auditedNof && candidate.maximumDepositLiability) {
    const nof = Number(candidate.auditedNof);
    const compLiab = Number(candidate.maximumDepositLiability);
    if (Number.isFinite(nof) && nof > 0 && Number.isFinite(compLiab)) {
      const statCap = nof * 20;
      if (compLiab > statCap) {
        violations.push(`Deposit liability limit ₹${compLiab.toFixed(2)} exceeds statutory 20× NOF ceiling ₹${statCap.toFixed(2)} (Rule 11).`);
      } else {
        labels.push({
          controlClass: compLiab < statCap ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
          label: 'Deposit liability ceiling (Rule 11)',
          statutoryCap: `₹${statCap.toFixed(2)}`,
          companyCap: `₹${compLiab.toFixed(2)}`,
        });
      }
    }
  }

  if (candidate.maximumDepositRatePct && candidate.externalDepositRateCapPct) {
    const rate = Number(candidate.maximumDepositRatePct);
    const statRateCap = Number(candidate.externalDepositRateCapPct);
    if (Number.isFinite(rate) && Number.isFinite(statRateCap)) {
      if (rate > statRateCap) {
        violations.push(`Deposit rate ceiling ${rate.toFixed(2)}% exceeds external RBI ceiling ${statRateCap.toFixed(2)}% (Rule 13(5)).`);
      } else {
        labels.push({
          controlClass: rate < statRateCap ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
          label: 'Maximum deposit interest rate (Rule 13(5))',
          statutoryCap: `${statRateCap.toFixed(2)}%`,
          companyCap: `${rate.toFixed(2)}%`,
        });
      }
    }
  }

  if (candidate.minimumFdMonths != null && candidate.minimumFdMonths < 6) {
    violations.push(`Minimum FD tenure ${candidate.minimumFdMonths} months is below statutory 6-month minimum (Rule 13(1)).`);
  }
  if (candidate.minimumRdMonths != null && candidate.minimumRdMonths < 12) {
    violations.push(`Minimum RD tenure ${candidate.minimumRdMonths} months is below statutory 12-month minimum (Rule 13(2)).`);
  }
  if (candidate.maximumDepositMonths != null && candidate.maximumDepositMonths > 60) {
    violations.push(`Maximum deposit tenure ${candidate.maximumDepositMonths} months exceeds statutory 60-month maximum (Rule 13(1)–(2)).`);
  }

  if (candidate.goldMaxLtvPct != null) {
    const ltv = Number(candidate.goldMaxLtvPct);
    if (Number.isFinite(ltv) && ltv > 80) {
      violations.push(`Gold LTV ${ltv.toFixed(2)}% exceeds statutory 80.00% ceiling (Rule 20(6)(d)).`);
    } else if (Number.isFinite(ltv)) {
      labels.push({
        controlClass: ltv < 80 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Gold collateral LTV ceiling',
        statutoryCap: '80.00%',
        companyCap: `${ltv.toFixed(2)}%`,
      });
    }
  }
  if (candidate.goldMaxTenureMonths != null && candidate.goldMaxTenureMonths > 12) {
    violations.push(`Gold loan tenure ${candidate.goldMaxTenureMonths} months exceeds statutory 12-month maximum (Rule 15(4)(a)).`);
  }

  if (candidate.propertyMaxLtvPct != null) {
    const ltv = Number(candidate.propertyMaxLtvPct);
    if (Number.isFinite(ltv) && ltv > 50) {
      violations.push(`Property LTV ${ltv.toFixed(2)}% exceeds statutory 50.00% ceiling (Rule 15(4)(b)).`);
    } else if (Number.isFinite(ltv)) {
      labels.push({
        controlClass: ltv < 50 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Property collateral LTV ceiling',
        statutoryCap: '50.00%',
        companyCap: `${ltv.toFixed(2)}%`,
      });
    }
  }
  if (candidate.propertyMaxTenureMonths != null && candidate.propertyMaxTenureMonths > 84) {
    violations.push(`Property loan tenure ${candidate.propertyMaxTenureMonths} months exceeds statutory 84-month maximum (Rule 15(4)(b)).`);
  }

  if (candidate.loanMaxRateSpreadPct != null) {
    const spread = Number(candidate.loanMaxRateSpreadPct);
    if (Number.isFinite(spread) && spread > 7.5) {
      violations.push(`Loan rate spread ${spread.toFixed(2)}% exceeds statutory 7.50% ceiling above highest deposit rate (Rule 16).`);
    } else if (Number.isFinite(spread)) {
      labels.push({
        controlClass: spread < 7.5 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Loan rate spread ceiling (Rule 16)',
        statutoryCap: '7.50%',
        companyCap: `${spread.toFixed(2)}%`,
      });
    }
  }

  if (candidate.proposedDividendRatePct != null) {
    const div = Number(candidate.proposedDividendRatePct);
    if (Number.isFinite(div) && div > 25) {
      violations.push(`Dividend rate ${div.toFixed(2)}% exceeds statutory 25.00% ceiling (Rule 18).`);
    }
  }

  if (candidate.shareNominalValue != null) {
    const nominal = Number(candidate.shareNominalValue);
    if (!Number.isFinite(nominal) || nominal < 10) {
      violations.push(`Share nominal value ₹${candidate.shareNominalValue} is below statutory ₹10.00 minimum (Rule 7(1)).`);
    } else {
      labels.push({
        controlClass: nominal > 10 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Equity share nominal value (Rule 7(1))',
        statutoryCap: '₹10.00',
        companyCap: `₹${nominal.toFixed(2)}`,
      });
    }
  }

  if (candidate.minimumMemberAge != null) {
    if (!Number.isInteger(candidate.minimumMemberAge) || candidate.minimumMemberAge < 18) {
      violations.push(`Minimum member age ${candidate.minimumMemberAge} years is below statutory 18-year minimum (Rule 8).`);
    } else {
      labels.push({
        controlClass: candidate.minimumMemberAge > 18 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Minimum member admission age (Rule 8)',
        statutoryCap: '18 years',
        companyCap: `${candidate.minimumMemberAge} years`,
      });
    }
  }

  if (candidate.minimumAdmissionShares != null) {
    if (!Number.isInteger(candidate.minimumAdmissionShares) || candidate.minimumAdmissionShares < 0) {
      violations.push(`Minimum admission shares ${candidate.minimumAdmissionShares} cannot be negative.`);
    } else {
      labels.push({
        controlClass: candidate.minimumAdmissionShares > 0 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Minimum shares for membership admission',
        statutoryCap: '0 shares (company policy)',
        companyCap: `${candidate.minimumAdmissionShares} shares`,
      });
    }
  }

  if (candidate.minimumFdShares != null) {
    if (!Number.isInteger(candidate.minimumFdShares) || candidate.minimumFdShares < 10) {
      violations.push(`Minimum FD shares ${candidate.minimumFdShares} is below statutory 10-share minimum (Rule 7(3)).`);
    } else {
      labels.push({
        controlClass: candidate.minimumFdShares > 10 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Minimum shares for Fixed Deposit (Rule 7(3))',
        statutoryCap: '10 shares',
        companyCap: `${candidate.minimumFdShares} shares`,
      });
    }
  }

  if (candidate.minimumRdShares != null) {
    if (!Number.isInteger(candidate.minimumRdShares) || candidate.minimumRdShares < 1) {
      violations.push(`Minimum RD shares ${candidate.minimumRdShares} is below statutory 1-share minimum (Rule 7(3)).`);
    } else {
      labels.push({
        controlClass: candidate.minimumRdShares > 1 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Minimum shares for Recurring Deposit (Rule 7(3))',
        statutoryCap: '1 share',
        companyCap: `${candidate.minimumRdShares} shares`,
      });
    }
  }

  if (candidate.minimumSavingsShares != null) {
    if (!Number.isInteger(candidate.minimumSavingsShares) || candidate.minimumSavingsShares < 1) {
      violations.push(`Minimum Savings shares ${candidate.minimumSavingsShares} is below statutory 1-share minimum (Rule 7(3)).`);
    } else {
      labels.push({
        controlClass: candidate.minimumSavingsShares > 1 ? 'COMPANY_POLICY' : 'STATUTORY_RULE',
        label: 'Minimum shares for Savings Account (Rule 7(3))',
        statutoryCap: '1 share',
        companyCap: `${candidate.minimumSavingsShares} shares`,
      });
    }
  }

  if (violations.length > 0) {
    return { valid: false, code: 'NIDHI_COMPANY_POLICY_WEAKENS_STATUTE', violations };
  }
  return { valid: true, labels };
}

export async function proposeClauseRevision(
  actor: NidhiPolicyActor,
  input: {
    clauseCode: string;
    legacyGroup: string;
    controlClass: RegulatoryControlClass;
    executionMode: RegulatoryExecutionMode;
    citation: string;
    title: string;
    paraphrase: string;
    sourceArtifactId?: string | null;
    sourceCode: string;
    sourcePage: string;
    supersedesId?: string | null;
    effectiveFrom: string;
    effectiveTo?: string | null;
    applicableCohorts?: readonly string[];
    commands: readonly string[];
    handlerKey: string;
    handlerVersion: string;
    parameters: Record<string, unknown>;
    evidenceContract?: Record<string, unknown>;
  },
  db: PrismaClient = prisma,
) {
  if (!REGISTERED_HANDLER_KEYS.has(input.handlerKey)) {
    throw new Error(`NIDHI_CLAUSE_UNMAPPED_HANDLER:${input.handlerKey}`);
  }
  const cohorts = input.applicableCohorts?.length ? input.applicableCohorts : ALL_COMPANY_COHORTS;
  const knownSources = new Set(REGULATORY_SOURCE_INVENTORY.map((s) => s.sourceCode));
  if (input.sourceArtifactId) {
    const art = await db.nidhiRegulatorySourceArtifact.findFirst({
      where: { id: input.sourceArtifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
      select: { sourceCode: true },
    });
    if (art) knownSources.add(art.sourceCode);
  }
  const catCheck = validateCatalogueForPublication(
    [
      {
        clauseCode: input.clauseCode,
        citation: input.citation,
        sourceCode: input.sourceCode,
        sourcePage: input.sourcePage,
        handlerKey: input.handlerKey,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        applicableCohorts: cohorts,
      },
    ],
    knownSources,
  );
  if (!catCheck.valid) {
    throw new Error(catCheck.errors[0]);
  }

  const existing = await db.nidhiStatutoryClauseRevision.findMany({
    where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, clauseCode: input.clauseCode },
    orderBy: { revision: 'desc' },
  });
  const nextRevision = (existing[0]?.revision ?? 0) + 1;
  const parameterDigest = canonicalDigest(input.parameters);

  const created = await db.nidhiStatutoryClauseRevision.create({
    data: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      clauseCode: input.clauseCode,
      revision: nextRevision,
      legacyGroup: input.legacyGroup,
      controlClass: input.controlClass,
      executionMode: input.executionMode,
      citation: input.citation.trim(),
      title: input.title.trim(),
      paraphrase: input.paraphrase.trim().slice(0, 500),
      sourceArtifactId: input.sourceArtifactId ?? null,
      sourcePage: input.sourcePage.trim(),
      supersedesId: input.supersedesId ?? existing[0]?.id ?? null,
      effectiveFrom: new Date(`${input.effectiveFrom}T00:00:00.000Z`),
      effectiveTo: input.effectiveTo ? new Date(`${input.effectiveTo}T00:00:00.000Z`) : null,
      applicableCohortsJson: [...cohorts],
      commandsJson: [...input.commands],
      handlerKey: input.handlerKey,
      handlerVersion: input.handlerVersion,
      parametersJson: input.parameters as object,
      parameterDigest,
      evidenceContractJson: (input.evidenceContract ?? {}) as object,
      reviewStatus: 'DRAFT_REVIEW_REQUIRED',
      curatorId: actor.userId,
    },
  });

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_clause_revision_proposed',
      entityType: 'NidhiStatutoryClauseRevision',
      entityId: created.id,
      newValue: JSON.stringify({ clauseCode: created.clauseCode, revision: created.revision, parameterDigest }),
    },
  });

  return created;
}

export async function reviewClauseRevision(
  actor: NidhiPolicyActor,
  input: {
    clauseRevisionId: string;
    reviewStatus: 'SIMULATION_REVIEWED' | 'PROFESSIONALLY_REVIEWED' | 'REJECTED';
  },
  db: PrismaClient = prisma,
) {
  const run = async (tx: Prisma.TransactionClient) => {
    const row = await tx.nidhiStatutoryClauseRevision.findFirst({
      where: { id: input.clauseRevisionId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });
    if (!row) throw new Error('NIDHI_CLAUSE_REVISION_NOT_FOUND');
    if (row.curatorId === actor.userId) {
      throw new Error('NIDHI_SELF_REVIEW_PROHIBITED');
    }
    if (row.reviewStatus === 'PROFESSIONALLY_REVIEWED') {
      throw new Error('NIDHI_PROFESSIONAL_OVERRIDE_FORBIDDEN');
    }
    if (row.reviewStatus === 'SIMULATION_REVIEWED') {
      throw new Error('NIDHI_IMMUTABLE_APPROVED_CLAUSE_REVISION');
    }
    if (row.reviewStatus !== 'DRAFT_REVIEW_REQUIRED') {
      throw new Error('NIDHI_IMMUTABLE_APPROVED_CLAUSE_REVISION');
    }
    const isProd = isProductionFinancialExecutionEnabled();
    if (isProd && input.reviewStatus === 'SIMULATION_REVIEWED') {
      throw new Error('NIDHI_SIMULATION_REVIEW_BLOCKED_IN_PROD');
    }
    if (input.reviewStatus === 'PROFESSIONALLY_REVIEWED') {
      const prof = await resolveNidhiProfessionalDesignationsInTx(tx, actor, { requireVerifiedCredential: isProd });
      const effective = isProd ? prof.verifiedDesignations : prof.designations;
      if (
        !effective.includes('company_secretary') &&
        !effective.includes('legal_reviewer') &&
        !effective.includes('chartered_accountant')
      ) {
        throw new Error('NIDHI_PROFESSIONAL_AUTHORITY_REQUIRED');
      }
      // Require bound, verified, professionally reviewed source artifact & locator.
      if (!row.sourceArtifactId || !row.sourcePage?.trim()) {
        throw new Error('NIDHI_CLAUSE_VERIFIED_SOURCE_REQUIRED');
      }
      const artifact = await tx.nidhiRegulatorySourceArtifact.findFirst({
        where: { id: row.sourceArtifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
        select: { id: true, verificationState: true, reviewState: true },
      });
      if (
        !artifact ||
        artifact.verificationState !== 'ARCHIVED_BYTES_VERIFIED' ||
        artifact.reviewState !== 'PROFESSIONALLY_REVIEWED'
      ) {
        throw new Error('NIDHI_CLAUSE_VERIFIED_SOURCE_REQUIRED');
      }
    }

    if (input.reviewStatus !== 'REJECTED') {
      const cohorts = Array.isArray(row.applicableCohortsJson) ? (row.applicableCohortsJson as string[]) : [];
      const activePeers = await tx.nidhiStatutoryClauseRevision.findMany({
        where: {
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          clauseCode: row.clauseCode,
          id: { not: row.id },
          reviewStatus: { in: ['SIMULATION_REVIEWED', 'PROFESSIONALLY_REVIEWED'] },
        },
      });
      const newFrom = row.effectiveFrom.toISOString().slice(0, 10);
      const newTo = row.effectiveTo?.toISOString().slice(0, 10) ?? '9999-12-31';
      for (const peer of activePeers) {
        const peerCohorts = Array.isArray(peer.applicableCohortsJson) ? (peer.applicableCohortsJson as string[]) : [];
        if (!cohorts.some((c) => peerCohorts.includes(c))) continue;
        const peerFrom = peer.effectiveFrom.toISOString().slice(0, 10);
        const peerTo = peer.effectiveTo?.toISOString().slice(0, 10) ?? '9999-12-31';
        // Half-open [from, to): adjacent windows (newFrom === peerTo) are allowed.
        if (newFrom < peerTo && peerFrom < newTo) {
          throw new Error(`NIDHI_CLAUSE_OVERLAPPING_EFFECTIVE_WINDOW:${row.clauseCode}`);
        }
      }
    }

    const cas = await tx.nidhiStatutoryClauseRevision.updateMany({
      where: {
        id: row.id,
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        reviewStatus: 'DRAFT_REVIEW_REQUIRED',
      },
      data: {
        reviewStatus: input.reviewStatus,
        reviewerId: actor.userId,
        reviewedAt: new Date(),
      },
    });
    if (cas.count !== 1) {
      throw new Error('NIDHI_IMMUTABLE_APPROVED_CLAUSE_REVISION');
    }

    const updated = await tx.nidhiStatutoryClauseRevision.findFirstOrThrow({
      where: { id: row.id, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_clause_revision_reviewed',
        entityType: 'NidhiStatutoryClauseRevision',
        entityId: updated.id,
        newValue: JSON.stringify({
          clauseCode: updated.clauseCode,
          reviewStatus: updated.reviewStatus,
          sourceArtifactId: updated.sourceArtifactId,
        }),
      },
    });

    return updated;
  };

  if (db === prisma && typeof db.$transaction === 'function') {
    return db.$transaction(run);
  }
  return run(db as unknown as Prisma.TransactionClient);
}

export async function publishRegulatoryBundle(
  actor: NidhiPolicyActor,
  input: {
    bundleCode: string;
    title: string;
    legalRegime: string;
    effectiveFrom: string;
    effectiveTo?: string | null;
    clauseRevisionIds: string[];
    publishMode: 'PUBLISHED_SANDBOX' | 'PUBLISHED_PROFESSIONAL';
  },
  db: PrismaClient = prisma,
) {
  if (!input.clauseRevisionIds.length) {
    throw new Error('NIDHI_BUNDLE_REQUIRES_CLAUSES');
  }
  if (input.effectiveTo && input.effectiveTo <= input.effectiveFrom) {
    throw new Error('NIDHI_INVALID_EFFECTIVE_WINDOW');
  }
  const uniqueIds = Array.from(new Set(input.clauseRevisionIds));
  if (uniqueIds.length !== input.clauseRevisionIds.length) {
    throw new Error('NIDHI_BUNDLE_DUPLICATE_CLAUSE');
  }
  const isProd = isProductionFinancialExecutionEnabled();
  if (isProd && input.publishMode === 'PUBLISHED_SANDBOX') {
    throw new Error('NIDHI_SIMULATION_REVIEW_BLOCKED_IN_PROD');
  }

  const run = async (tx: Prisma.TransactionClient) => {
    if (input.publishMode === 'PUBLISHED_PROFESSIONAL') {
      const prof = await resolveNidhiProfessionalDesignationsInTx(tx, actor, { requireVerifiedCredential: isProd });
      const effective = isProd ? prof.verifiedDesignations : prof.designations;
      if (!effective.includes('company_secretary') && !effective.includes('legal_reviewer')) {
        throw new Error('NIDHI_CS_LEGAL_AUTHORITY_REQUIRED');
      }
    }
    const clauses = await tx.nidhiStatutoryClauseRevision.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        id: { in: uniqueIds },
      },
    });
    if (clauses.length !== uniqueIds.length) {
      throw new Error('NIDHI_BUNDLE_CLAUSE_NOT_FOUND');
    }

    const seenCodes = new Set<string>();
    for (const clause of clauses) {
      if (seenCodes.has(clause.clauseCode)) {
        throw new Error(`NIDHI_BUNDLE_DUPLICATE_CLAUSE:${clause.clauseCode}`);
      }
      seenCodes.add(clause.clauseCode);
      if (!REGISTERED_HANDLER_KEYS.has(clause.handlerKey)) {
        throw new Error(`NIDHI_CLAUSE_UNMAPPED_HANDLER:${clause.handlerKey}`);
      }
      if (input.publishMode === 'PUBLISHED_PROFESSIONAL' && clause.reviewStatus !== 'PROFESSIONALLY_REVIEWED') {
        throw new Error(`NIDHI_BUNDLE_REQUIRES_PROFESSIONAL_REVIEW:${clause.clauseCode}`);
      }
      if (!['SIMULATION_REVIEWED', 'PROFESSIONALLY_REVIEWED'].includes(clause.reviewStatus)) {
        throw new Error(`NIDHI_BUNDLE_UNREVIEWED_CLAUSE:${clause.clauseCode}`);
      }
    }

    const artifacts = await tx.nidhiRegulatorySourceArtifact.findMany({
      where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
      select: { id: true, sourceCode: true, checksumSha256: true, verificationState: true, reviewState: true },
    });
    const artifactById = new Map(artifacts.map((a) => [a.id, a]));

    if (input.publishMode === 'PUBLISHED_PROFESSIONAL') {
      for (const clause of clauses) {
        const art = clause.sourceArtifactId ? artifactById.get(clause.sourceArtifactId) : null;
        if (
          !art ||
          art.verificationState !== 'ARCHIVED_BYTES_VERIFIED' ||
          art.reviewState !== 'PROFESSIONALLY_REVIEWED'
        ) {
          throw new Error(`NIDHI_BUNDLE_UNVERIFIED_SOURCE_ARTIFACT:${clause.clauseCode}`);
        }
      }
    }

    const targetReviewStatus =
      input.publishMode === 'PUBLISHED_PROFESSIONAL' ? 'PUBLISHED_PROFESSIONAL' : 'SIMULATION_REVIEWED';
    const existingBundles = await tx.nidhiRegulatoryBundle.findMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        legalRegime: input.legalRegime.trim(),
        reviewStatus: targetReviewStatus,
      },
      select: { id: true, bundleCode: true, effectiveFrom: true, effectiveTo: true },
    });
    const newTo = input.effectiveTo ?? '9999-12-31';
    for (const existingBundle of existingBundles) {
      const peerFrom = existingBundle.effectiveFrom.toISOString().slice(0, 10);
      const peerTo = existingBundle.effectiveTo?.toISOString().slice(0, 10) ?? '9999-12-31';
      if (input.effectiveFrom < peerTo && peerFrom < newTo) {
        throw new Error(`NIDHI_BUNDLE_OVERLAPPING_EFFECTIVE_WINDOW:${existingBundle.bundleCode}`);
      }
    }

    const sourceCodes = new Set([
      ...REGULATORY_SOURCE_INVENTORY.map((s) => s.sourceCode),
      ...artifacts.map((a) => a.sourceCode),
    ]);
    const check = validateCatalogueForPublication(
      clauses.map((c) => {
        const boundArt = c.sourceArtifactId ? artifactById.get(c.sourceArtifactId) : null;
        const resolvedSourceCode =
          boundArt?.sourceCode ??
          (input.publishMode === 'PUBLISHED_PROFESSIONAL'
            ? ''
            : STARTER_STATUTORY_CLAUSES.find((s) => s.clauseCode === c.clauseCode)?.sourceCode ?? '');
        return {
          clauseCode: c.clauseCode,
          citation: c.citation,
          sourceCode: resolvedSourceCode,
          sourcePage: c.sourcePage,
          handlerKey: c.handlerKey,
          effectiveFrom: c.effectiveFrom.toISOString().slice(0, 10),
          effectiveTo: c.effectiveTo?.toISOString().slice(0, 10) ?? null,
          applicableCohorts: Array.isArray(c.applicableCohortsJson) ? (c.applicableCohortsJson as string[]) : [],
        };
      }),
      sourceCodes,
    );
    if (!check.valid) {
      throw new Error(check.errors[0]);
    }

    const handlerManifest = clauses
      .map((c) => {
        const boundArt = c.sourceArtifactId ? artifactById.get(c.sourceArtifactId) : null;
        return {
          clauseCode: c.clauseCode,
          revision: c.revision,
          handlerKey: c.handlerKey,
          handlerVersion: c.handlerVersion,
          parameterDigest: c.parameterDigest,
          reviewStatus: c.reviewStatus,
          sourceArtifactId: c.sourceArtifactId ?? null,
          sourceChecksumSha256: boundArt?.checksumSha256 ?? null,
          reviewerId: c.reviewerId ?? null,
        };
      })
      .sort((a, b) => a.clauseCode.localeCompare(b.clauseCode));

    const bundleDigest = canonicalDigest({
      bundleCode: input.bundleCode.trim(),
      legalRegime: input.legalRegime.trim(),
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      publishMode: input.publishMode,
      handlerManifest,
    });

    const created = await tx.nidhiRegulatoryBundle.create({
      data: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        bundleCode: input.bundleCode.trim(),
        title: input.title.trim(),
        legalRegime: input.legalRegime.trim(),
        effectiveFrom: new Date(`${input.effectiveFrom}T00:00:00.000Z`),
        effectiveTo: input.effectiveTo ? new Date(`${input.effectiveTo}T00:00:00.000Z`) : null,
        clauseRevisionIdsJson: uniqueIds,
        bundleDigest,
        handlerManifestJson: handlerManifest,
        reviewStatus: targetReviewStatus,
        curatorId: actor.userId,
        reviewerId: clauses[0]?.reviewerId ?? null,
        publisherId: actor.userId,
        reviewedAt: new Date(),
        publishedAt: new Date(),
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_regulatory_bundle_published',
        entityType: 'NidhiRegulatoryBundle',
        entityId: created.id,
        newValue: JSON.stringify({ bundleCode: created.bundleCode, bundleDigest, reviewStatus: created.reviewStatus }),
      },
    });

    return created;
  };

  if (db === prisma && typeof db.$transaction === 'function') {
    return db.$transaction(run);
  }
  return run(db as unknown as Prisma.TransactionClient);
}

export type PolicyComparisonResult = {
  leftPolicyId: string;
  rightPolicyId: string;
  leftVersionCode: string;
  rightVersionCode: string;
  leftRegimeLabel: string;
  rightRegimeLabel: string;
  regimeLabelOnlyDiff: boolean;
  statutoryParameterDiffs: Array<{
    field: string;
    leftValue: string;
    rightValue: string;
    controlClass: RegulatoryControlClass;
    citation: string;
  }>;
  companyParameterDiffs: Array<{
    field: string;
    leftValue: string;
    rightValue: string;
    controlClass: RegulatoryControlClass;
  }>;
  unchangedClauses: Array<{ clauseCode: string; citation: string; controlClass: RegulatoryControlClass }>;
};

export async function comparePoliciesAndBundles(
  actor: Pick<NidhiPolicyActor, 'tenantId' | 'appType'>,
  leftPolicyId: string,
  rightPolicyId: string,
  db: PrismaClient = prisma,
): Promise<PolicyComparisonResult> {
  const scope = { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE };
  const [policies, shareTermsRows, depositLimitsRows] = await Promise.all([
    db.nidhiPolicyVersion.findMany({
      where: { ...scope, id: { in: [leftPolicyId, rightPolicyId] } },
    }),
    db.nidhiShareTerms.findMany({
      where: { ...scope, policyVersionId: { in: [leftPolicyId, rightPolicyId] } },
      orderBy: { id: 'desc' },
    }),
    db.nidhiDepositLimits.findMany({
      where: { ...scope, policyVersionId: { in: [leftPolicyId, rightPolicyId] } },
      orderBy: { id: 'desc' },
    }),
  ]);

  const left = policies.find((p) => p.id === leftPolicyId);
  const right = policies.find((p) => p.id === rightPolicyId);
  if (!left || !right) {
    throw new Error('NIDHI_POLICY_COMPARISON_NOT_FOUND');
  }

  const leftShare = shareTermsRows.find((s) => s.policyVersionId === left.id);
  const rightShare = shareTermsRows.find((s) => s.policyVersionId === right.id);
  const leftLim = depositLimitsRows.find((d) => d.policyVersionId === left.id);
  const rightLim = depositLimitsRows.find((d) => d.policyVersionId === right.id);

  const companyParameterDiffs: PolicyComparisonResult['companyParameterDiffs'] = [];
  const pushDiff = (field: string, l: unknown, r: unknown) => {
    const ls = l == null ? '—' : String(l);
    const rs = r == null ? '—' : String(r);
    if (ls !== rs) {
      companyParameterDiffs.push({ field, leftValue: ls, rightValue: rs, controlClass: 'COMPANY_POLICY' });
    }
  };

  pushDiff('Effective From', left.appliesFrom.toISOString().slice(0, 10), right.appliesFrom.toISOString().slice(0, 10));
  pushDiff('Effective Until', left.appliesUntil.toISOString().slice(0, 10), right.appliesUntil.toISOString().slice(0, 10));
  pushDiff('Share Nominal Value', leftShare?.nominalValue, rightShare?.nominalValue);
  pushDiff('Min FD Shares', leftShare?.minimumFdShares, rightShare?.minimumFdShares);
  pushDiff('Min RD Shares', leftShare?.minimumRdShares, rightShare?.minimumRdShares);
  pushDiff('Company Max Deposit Liability', leftLim?.maximumDepositLiability, rightLim?.maximumDepositLiability);
  pushDiff('Company Max Deposit Rate %', leftLim?.maximumRate, rightLim?.maximumRate);
  pushDiff('Min FD Months', leftLim?.minimumFdMonths, rightLim?.minimumFdMonths);
  pushDiff('Min RD Months', leftLim?.minimumRdMonths, rightLim?.minimumRdMonths);
  pushDiff('Max Deposit Months', leftLim?.maximumMonths, rightLim?.maximumMonths);

  // Check statutory differences between effective dates (e.g. pre-2022-04-19 vs >= 2022-04-19 vs >= 2024-07-17)
  const statutoryParameterDiffs: PolicyComparisonResult['statutoryParameterDiffs'] = [];
  const leftPre2022 = left.appliesFrom < new Date('2022-04-19T00:00:00.000Z');
  const rightPre2022 = right.appliesFrom < new Date('2022-04-19T00:00:00.000Z');
  if (leftPre2022 !== rightPre2022) {
    statutoryParameterDiffs.push({
      field: 'Minimum Paid-Up Equity & NOF Floor',
      leftValue: leftPre2022 ? '₹5,00,000 Equity / ₹10,00,000 NOF (Pre-2022 cohort rules)' : '₹10,00,000 Equity / ₹20,00,000 NOF (2022 Amendment)',
      rightValue: rightPre2022 ? '₹5,00,000 Equity / ₹10,00,000 NOF (Pre-2022 cohort rules)' : '₹10,00,000 Equity / ₹20,00,000 NOF (2022 Amendment)',
      controlClass: 'STATUTORY_RULE',
      citation: 'Nidhi Rules 2014 rr.4(1), 9; 2022 G.S.R. 301(E)',
    });
  }
  const leftPre2024 = left.appliesFrom < new Date('2024-07-17T00:00:00.000Z');
  const rightPre2024 = right.appliesFrom < new Date('2024-07-17T00:00:00.000Z');
  if (leftPre2024 !== rightPre2024) {
    statutoryParameterDiffs.push({
      field: 'Rule 4(5) Nidhi Naming & Declaration Gate',
      leftValue: leftPre2024 ? 'Pre-2024 amendment applicability' : 'Post-2024 G.S.R. 413(E) Rule 4(5) compliance',
      rightValue: rightPre2024 ? 'Pre-2024 amendment applicability' : 'Post-2024 G.S.R. 413(E) Rule 4(5) compliance',
      controlClass: 'STATUTORY_RULE',
      citation: 'Nidhi Rules 2014 r.4(5); 2024 G.S.R. 413(E)',
    });
  }

  const regimeLabelOnlyDiff =
    left.legalRegime !== right.legalRegime &&
    statutoryParameterDiffs.length === 0 &&
    companyParameterDiffs.length === 0;

  const unchangedClauses = STARTER_STATUTORY_CLAUSES
    .filter((c) => !['DEF', 'NOT', 'MON'].some((p) => c.clauseCode.includes(p)))
    .map((c) => ({
      clauseCode: c.clauseCode,
      citation: c.citation,
      controlClass: c.controlClass,
    }));

  return {
    leftPolicyId: left.id,
    rightPolicyId: right.id,
    leftVersionCode: left.versionCode,
    rightVersionCode: right.versionCode,
    leftRegimeLabel: left.legalRegime,
    rightRegimeLabel: right.legalRegime,
    regimeLabelOnlyDiff,
    statutoryParameterDiffs,
    companyParameterDiffs,
    unchangedClauses,
  };
}

export async function proposeCompanyApplicabilityProfile(
  actor: NidhiPolicyActor,
  input: {
    legalName: string;
    incorporationDate: string; // YYYY-MM-DD
    declarationStatus: 'DECLARED' | 'PENDING_DECLARATION' | 'REJECTED' | 'UNDECLARED' | 'DEEMED_REVIEW_REQUIRED';
    gazetteReference?: string | null;
    gazetteDate?: string | null;
    ndh4FilingRef?: string | null;
    ndh4FiledAt?: string | null;
    commencementFilingRef?: string | null;
    commencementVerified?: boolean;
    fitAndProperVerified?: boolean;
    operatingStatus: 'SANDBOX_ACTIVE' | 'SUSPENDED' | 'RESTRICTED_SERVICING_ONLY';
    registeredState: string;
    registeredDistrict: string;
    threeConsecutiveProfitYears?: boolean;
    auditedDepositTotal?: string | null;
    auditedStatementDate?: string | null;
    auditedPaidUpCapital?: string | null;
    auditedFreeReserves?: string | null;
    accumulatedLosses?: string | null;
    intangibleAssets?: string | null;
    priorYearDividendPct?: string | null;
    externalDepositRateCapPct?: string | null;
    externalRateSourceRef?: string | null;
    highestOfferedDepositRatePct?: string | null;
    savingsBenchmarkRatePct?: string | null;
    fieldCollectionPermitted?: boolean;
    isSyntheticTraining?: boolean;
    effectiveFrom: string;
    effectiveTo?: string | null;
    governanceRecordsJson?: Record<string, unknown> | null;
    evidenceArtifactIdsJson?: string[] | null;
  },
  db: PrismaClient = prisma,
) {
  const cohort = resolveCohortFromIncorporationDate(input.incorporationDate) ?? 'POST_2022';
  return db.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'make');
    const latest = await tx.nidhiCompanyApplicabilityProfile.findFirst({
      where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
      orderBy: { revision: 'desc' },
      select: { revision: true },
    });
    const nextRevision = (latest?.revision ?? 0) + 1;

    const created = await tx.nidhiCompanyApplicabilityProfile.create({
      data: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        revision: nextRevision,
        legalName: input.legalName.trim(),
        incorporationDate: new Date(`${input.incorporationDate}T00:00:00.000Z`),
        cohort,
        declarationStatus: input.declarationStatus,
        gazetteReference: input.gazetteReference ?? null,
        gazetteDate: input.gazetteDate ? new Date(`${input.gazetteDate}T00:00:00.000Z`) : null,
        ndh4FilingRef: input.ndh4FilingRef ?? null,
        ndh4FiledAt: input.ndh4FiledAt ? new Date(`${input.ndh4FiledAt}T00:00:00.000Z`) : null,
        commencementFilingRef: input.commencementFilingRef ?? null,
        commencementVerified: Boolean(input.commencementVerified),
        fitAndProperVerified: Boolean(input.fitAndProperVerified),
        operatingStatus: input.operatingStatus,
        registeredState: input.registeredState.trim(),
        registeredDistrict: input.registeredDistrict.trim(),
        threeConsecutiveProfitYears: Boolean(input.threeConsecutiveProfitYears),
        auditedDepositTotal: input.auditedDepositTotal ?? null,
        auditedStatementDate: input.auditedStatementDate ? new Date(`${input.auditedStatementDate}T00:00:00.000Z`) : null,
        auditedPaidUpCapital: input.auditedPaidUpCapital ?? null,
        auditedFreeReserves: input.auditedFreeReserves ?? null,
        accumulatedLosses: input.accumulatedLosses ?? '0.00',
        intangibleAssets: input.intangibleAssets ?? '0.00',
        priorYearDividendPct: input.priorYearDividendPct ?? null,
        externalDepositRateCapPct: input.externalDepositRateCapPct ?? null,
        externalRateSourceRef: input.externalRateSourceRef ?? null,
        highestOfferedDepositRatePct: input.highestOfferedDepositRatePct ?? null,
        savingsBenchmarkRatePct: input.savingsBenchmarkRatePct ?? null,
        fieldCollectionPermitted: Boolean(input.fieldCollectionPermitted),
        isSyntheticTraining: input.isSyntheticTraining ?? true,
        evidenceArtifactIdsJson: input.evidenceArtifactIdsJson ?? [],
        governanceRecordsJson: (input.governanceRecordsJson ?? {}) as object,
        effectiveFrom: new Date(`${input.effectiveFrom}T00:00:00.000Z`),
        effectiveTo: input.effectiveTo ? new Date(`${input.effectiveTo}T00:00:00.000Z`) : null,
        makerId: actor.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_applicability_profile_proposed',
        entityType: 'nidhi_company_applicability_profile',
        entityId: created.id,
        newValue: JSON.stringify({ revision: created.revision, cohort, declarationStatus: created.declarationStatus }),
      },
    });
    return created;
  });
}

export async function approveCompanyApplicabilityProfile(
  actor: NidhiPolicyActor,
  profileId: string,
  db: PrismaClient = prisma,
) {
  return db.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'check');
    const target = await tx.nidhiCompanyApplicabilityProfile.findFirst({
      where: { id: profileId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });
    if (!target) throw new Error('NIDHI_APPLICABILITY_PROFILE_NOT_FOUND');
    if (target.approvedAt) throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');
    if (target.makerId === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');

    // Close any open-ended earlier approved revision whose effective window overlaps
    await tx.nidhiCompanyApplicabilityProfile.updateMany({
      where: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        approvedAt: { not: null },
        effectiveFrom: { lt: target.effectiveFrom },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: target.effectiveFrom } }],
      },
      data: { effectiveTo: target.effectiveFrom },
    });

    const approved = await tx.nidhiCompanyApplicabilityProfile.update({
      where: { id: target.id },
      data: { checkerId: actor.userId, approvedAt: new Date() },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_applicability_profile_approved',
        entityType: 'nidhi_company_applicability_profile',
        entityId: approved.id,
        newValue: JSON.stringify({ revision: approved.revision, cohort: approved.cohort }),
      },
    });
    return approved;
  });
}
