import { createHash, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import prisma from '@/lib/db';
import { decryptField, encryptField } from '@/lib/pii';
import { NIDHI_APP_TYPE } from '../edition';
import { requireCleanEvidence } from '../evidenceScan';
import type { NidhiPolicyActor } from '../policyStore';
import { NIDHI_EVIDENCE_MAX_BYTES } from '../regulatoryDocRules';
import {
  resolveNidhiProfessionalDesignationsInTx,
  resolveNidhiStaffAuthoritiesInTx,
} from '../authority';
import { isProductionFinancialExecutionEnabled } from '../execution/router';
import {
  ALLOWED_REGULATORY_HOSTS,
  classifyRegulatoryUrlDefect,
  COMPATIBILITY_GROUP_METADATA,
  REGULATORY_SOURCE_INVENTORY,
  resolveSourceCategory,
  type RegulatorySourceCategory,
  type RegulatorySourceClass,
} from '../regulatorySourceCatalogue';

const PLACEHOLDER_HEX_RE = /^([a-f0-9])\1{63}$/i;
const PRIVATE_HOST_RE = /^(?:localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[?::1\]?|0\.0\.0\.0)/i;
const HTML_ERROR_RE = /<\s*(?:!doctype|html|head|title|form\b[^>]*login)/i;

export type RegulatoryArtifactSummary = {
  id: string;
  sourceCode: string;
  revision: number;
  title: string;
  issuer: string;
  notificationNumber: string;
  language: string;
  sourceClass: string;
  sourceCategory: RegulatorySourceCategory;
  liveAuditStatus: string | null;
  notificationDate: string | null;
  publicationDate: string | null;
  commencementDate: string | null;
  originalUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  retrievedAt: string | null;
  contentType: string | null;
  byteLength: number | null;
  checksumSha256: string | null;
  pageCount: number | null;
  verifiedPages: Array<{ page: number; label: string; excerpt: string }>;
  verificationState: string;
  reviewState: string;
  curatorId: string;
  curatorName: string | null;
  reviewerId: string | null;
  reviewerName: string | null;
  reviewerRole: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  hasArchivedBytes: boolean;
  isAuthoritativeSource: boolean;
};

export function validateRegulatorySourceUrl(
  rawUrl: string,
  sourceClass: RegulatorySourceClass | string,
): { valid: true; url: URL } | { valid: false; code: string; reason: string } {
  const defect = classifyRegulatoryUrlDefect(rawUrl);
  if (defect === 'RESERVED_EXAMPLE_DOMAIN' || defect === 'BROKEN_LEGACY_MCA_PATH') {
    return { valid: false, code: 'NIDHI_SOURCE_PLACEHOLDER_URL', reason: `Disallowed placeholder or broken URL (${defect})` };
  }
  if (defect === 'PORTAL_HOMEPAGE_ONLY' && ['PRIMARY_ACT', 'PRINCIPAL_RULES', 'AMENDMENT', 'EXTERNAL_DIRECTIVE'].includes(sourceClass)) {
    return {
      valid: false,
      code: 'NIDHI_SOURCE_PORTAL_ONLY_DISALLOWED',
      reason: 'Discovery portal homepage cannot be published as an operative law artifact',
    };
  }
  if (defect === 'INVALID_SYNTAX' || defect === 'UNSAFE_SCHEME') {
    return { valid: false, code: 'NIDHI_SOURCE_UNSAFE_URL', reason: `Invalid or non-HTTPS regulatory source URL (${defect})` };
  }
  const parsed = new URL(rawUrl.trim());
  if (PRIVATE_HOST_RE.test(parsed.hostname)) {
    return { valid: false, code: 'NIDHI_SOURCE_PRIVATE_HOST_BLOCKED', reason: 'Private or loopback hostnames are prohibited' };
  }
  if (
    ['PRIMARY_ACT', 'PRINCIPAL_RULES', 'AMENDMENT', 'EXTERNAL_DIRECTIVE', 'ADVISORY'].includes(sourceClass) &&
    !ALLOWED_REGULATORY_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    return {
      valid: false,
      code: 'NIDHI_SOURCE_HOST_NOT_ALLOWLISTED',
      reason: `Host ${parsed.hostname} is not in the official MCA/India Code/Gazette/RBI/PIB allowlist`,
    };
  }
  return { valid: true, url: parsed };
}

function parseDateOrNull(raw: string | null | undefined): Date | null {
  if (!raw || !raw.trim()) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    throw new Error('NIDHI_INVALID_DATE');
  }
  return new Date(`${raw.trim()}T00:00:00.000Z`);
}

export async function importRegulatorySourceArtifact(
  actor: NidhiPolicyActor,
  input: {
    sourceCode: string;
    title: string;
    issuer: string;
    notificationNumber: string;
    language?: string;
    sourceClass: RegulatorySourceClass;
    notificationDate?: string | null;
    publicationDate?: string | null;
    commencementDate?: string | null;
    originalUrl: string;
    finalUrl?: string | null;
    httpStatus?: number | null;
    contentType: 'application/pdf' | 'text/plain';
    contentBase64: string;
    declaredSha256?: string | null;
    pageCount?: number | null;
    verifiedPages?: Array<{ page: number; label: string; excerpt: string }>;
  },
  db: PrismaClient = prisma,
) {
  const urlCheck = validateRegulatorySourceUrl(input.originalUrl, input.sourceClass);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.code);
  }
  if (input.finalUrl) {
    const finalCheck = validateRegulatorySourceUrl(input.finalUrl, input.sourceClass);
    if (!finalCheck.valid) {
      throw new Error('NIDHI_SOURCE_UNSAFE_REDIRECT');
    }
  }
  if (input.declaredSha256 && PLACEHOLDER_HEX_RE.test(input.declaredSha256.trim())) {
    throw new Error('NIDHI_SOURCE_FAKE_HASH_REJECTED');
  }

  const rawBytes = Buffer.from(input.contentBase64, 'base64');
  if (!rawBytes.length || rawBytes.length > NIDHI_EVIDENCE_MAX_BYTES) {
    throw new Error('NIDHI_SOURCE_BYTES_INVALID');
  }

  if (input.contentType === 'application/pdf') {
    if (!rawBytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new Error('NIDHI_SOURCE_INVALID_PDF_CONTENT');
    }
    await requireCleanEvidence(rawBytes, 'application/pdf', {
      scope: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        category: 'POLICY',
        subjectRef: input.sourceCode,
      },
      uploadedById: actor.userId,
    });
  } else {
    const asText = rawBytes.toString('utf8');
    if (HTML_ERROR_RE.test(asText)) {
      throw new Error('NIDHI_SOURCE_HTML_ERROR_OR_LOGIN_REJECTED');
    }
  }

  const checksumSha256 = createHash('sha256').update(rawBytes).digest('hex');
  if (input.declaredSha256 && input.declaredSha256.trim().toLowerCase() !== checksumSha256) {
    throw new Error('NIDHI_SOURCE_CHECKSUM_MISMATCH');
  }

  const archiveContentEnc = encryptField(rawBytes.toString('base64'));
  if (!archiveContentEnc) {
    throw new Error('NIDHI_SOURCE_ARCHIVE_ENCRYPTION_FAILED');
  }

  const sourceCode = input.sourceCode.trim().toUpperCase();
  const latest = await db.nidhiRegulatorySourceArtifact.findFirst({
    where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, sourceCode },
    orderBy: { revision: 'desc' },
    select: { revision: true },
  });
  const nextRevision = (latest?.revision ?? 0) + 1;

  const created = await db.nidhiRegulatorySourceArtifact.create({
    data: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      sourceCode,
      revision: nextRevision,
      title: input.title.trim(),
      issuer: input.issuer.trim(),
      notificationNumber: input.notificationNumber.trim(),
      language: (input.language ?? 'en').trim().slice(0, 16),
      sourceClass: input.sourceClass,
      notificationDate: parseDateOrNull(input.notificationDate),
      publicationDate: parseDateOrNull(input.publicationDate),
      commencementDate: parseDateOrNull(input.commencementDate),
      originalUrl: urlCheck.url.toString(),
      finalUrl: input.finalUrl ? input.finalUrl.trim() : urlCheck.url.toString(),
      httpStatus: input.httpStatus ?? 200,
      retrievedAt: new Date(),
      contentType: input.contentType,
      byteLength: rawBytes.length,
      checksumSha256,
      pageCount: input.pageCount ?? Math.max(1, input.verifiedPages?.length ?? 1),
      verifiedPagesJson: input.verifiedPages ?? [],
      archiveContentEnc,
      verificationState: 'ARCHIVED_BYTES_VERIFIED',
      reviewState: 'PENDING_REVIEW',
      curatorId: actor.userId,
    },
  });

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_regulatory_source_imported',
      entityType: 'NidhiRegulatorySourceArtifact',
      entityId: created.id,
      newValue: JSON.stringify({ sourceCode, revision: nextRevision, checksumSha256, byteLength: rawBytes.length }),
    },
  });

  return created;
}

export async function reviewRegulatorySourceArtifact(
  actor: NidhiPolicyActor,
  input: {
    artifactId: string;
    reviewState: 'SIMULATION_REVIEWED' | 'PROFESSIONALLY_REVIEWED' | 'RETURNED_FOR_CORRECTION' | 'REJECTED';
    reviewerRole?: 'COMPLIANCE_CHECKER' | 'LEGAL_COUNSEL' | 'COMPANY_SECRETARY' | 'CHARTERED_ACCOUNTANT';
    reviewDomain?: 'FINANCIAL_VERIFICATION' | 'STATUTORY_VERIFICATION' | 'LEGAL_INTERPRETATION';
    reviewNotes: string;
    expectedChecksumSha256?: string | null;
  },
  db: PrismaClient = prisma,
) {
  const isRejectionOrReturn =
    input.reviewState === 'REJECTED' || input.reviewState === 'RETURNED_FOR_CORRECTION';
  if (isRejectionOrReturn && input.reviewNotes.trim().length < 5) {
    throw new Error('NIDHI_REVIEW_REASON_REQUIRED');
  }

  const run = async (tx: Prisma.TransactionClient) => {
    const existing = await tx.nidhiRegulatorySourceArtifact.findFirst({
      where: { id: input.artifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });
    if (!existing) throw new Error('NIDHI_SOURCE_ARTIFACT_NOT_FOUND');
    if (existing.curatorId === actor.userId) {
      throw new Error('NIDHI_SELF_REVIEW_PROHIBITED');
    }
    // Existing professional certification is immutable — nobody (including Super Admin/Checker) may override it.
    if (existing.reviewState === 'PROFESSIONALLY_REVIEWED') {
      throw new Error('NIDHI_PROFESSIONAL_OVERRIDE_FORBIDDEN');
    }
    if (existing.reviewState !== 'PENDING_REVIEW') {
      throw new Error('NIDHI_SOURCE_ALREADY_REVIEWED');
    }
    if (
      input.expectedChecksumSha256 &&
      existing.checksumSha256 &&
      input.expectedChecksumSha256.trim().toLowerCase() !== existing.checksumSha256.toLowerCase()
    ) {
      throw new Error('NIDHI_STALE_SOURCE_DIGEST');
    }
    if (
      existing.verificationState !== 'ARCHIVED_BYTES_VERIFIED' &&
      !isRejectionOrReturn
    ) {
      throw new Error('NIDHI_SOURCE_UNVERIFIED_BYTES_CANNOT_BE_PUBLISHED');
    }
    if (
      existing.sourceClass === 'DISCOVERY_PORTAL' &&
      !isRejectionOrReturn
    ) {
      throw new Error('NIDHI_SOURCE_PORTAL_ONLY_DISALLOWED');
    }

    const isProd = isProductionFinancialExecutionEnabled();
    if (isProd && input.reviewState === 'SIMULATION_REVIEWED') {
      throw new Error('NIDHI_SIMULATION_REVIEW_BLOCKED_IN_PROD');
    }

    const [auth, prof] = await Promise.all([
      resolveNidhiStaffAuthoritiesInTx(tx, actor),
      resolveNidhiProfessionalDesignationsInTx(tx, actor, { requireVerifiedCredential: isProd }),
    ]);
    const effectiveDesignations = isProd ? prof.verifiedDesignations : prof.designations;
    // P0-01: Genuine professional certification ALWAYS requires verified external credentials,
    // even in sandbox/non-prod mode. Synthetic credentials may never record PROFESSIONALLY_REVIEWED.
    const verifiedCa = prof.verifiedDesignations.includes('chartered_accountant');
    const verifiedCs = prof.verifiedDesignations.includes('company_secretary');
    const verifiedLegal = prof.verifiedDesignations.includes('legal_reviewer');
    const hasCa = effectiveDesignations.includes('chartered_accountant');
    const hasCs = effectiveDesignations.includes('company_secretary');
    const hasLegal = effectiveDesignations.includes('legal_reviewer');
    const hasDelegatedChecker =
      auth.reviewerRole === 'checker' &&
      auth.activeGrants.some((g) => g.role === 'checker' && Boolean(g.delegatedSourceApproval));
    const category = resolveSourceCategory(existing.sourceCode, existing.sourceClass);

    // Exact authority matrix routing:
    // - FINANCIAL verification: verified CA ONLY
    // - STATUTORY_VERIFICATION (default for LEGAL sources): verified CS ONLY
    // - LEGAL_INTERPRETATION (when explicitly requested): verified Legal Counsel ONLY
    // - Never allow Super Admin, generic Checker, or synthetic credentials automatic professional authority.
    let verifiedReviewerRole: string;
    if (input.reviewState === 'PROFESSIONALLY_REVIEWED') {
      if (input.reviewDomain === 'LEGAL_INTERPRETATION') {
        if (!verifiedLegal) throw new Error('NIDHI_LEGAL_AUTHORITY_REQUIRED');
        verifiedReviewerRole = 'LEGAL_COUNSEL';
      } else if (category === 'FINANCIAL' || input.reviewDomain === 'FINANCIAL_VERIFICATION') {
        if (!verifiedCa) throw new Error('NIDHI_CA_AUTHORITY_REQUIRED');
        verifiedReviewerRole = 'CHARTERED_ACCOUNTANT';
      } else if (category === 'LEGAL') {
        if (!verifiedCs) throw new Error('NIDHI_CS_AUTHORITY_REQUIRED');
        verifiedReviewerRole = 'COMPANY_SECRETARY';
      } else {
        throw new Error('NIDHI_NON_AUTHORITATIVE_SOURCE_CANNOT_CERTIFY');
      }
    } else {
      const allowedByCategory =
        (category === 'FINANCIAL' && (hasCa || hasDelegatedChecker)) ||
        (category === 'LEGAL' && (hasCs || hasLegal || hasDelegatedChecker)) ||
        (category === 'ADVISORY_OR_SECONDARY' && hasDelegatedChecker);
      if (!allowedByCategory) {
        throw new Error('NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED');
      }
      verifiedReviewerRole = hasCa && category === 'FINANCIAL'
        ? 'CHARTERED_ACCOUNTANT'
        : hasCs && category === 'LEGAL'
          ? 'COMPANY_SECRETARY'
          : hasLegal && category === 'LEGAL'
            ? 'LEGAL_COUNSEL'
            : 'COMPLIANCE_CHECKER';
    }

    // Reject forged/conflicting caller-supplied reviewerRole claims.
    if (input.reviewerRole && input.reviewerRole !== verifiedReviewerRole) {
      throw new Error('NIDHI_FORGED_REVIEWER_ROLE_REJECTED');
    }

    const reviewedAt = new Date();
    const cas = await tx.nidhiRegulatorySourceArtifact.updateMany({
      where: {
        id: existing.id,
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        reviewState: 'PENDING_REVIEW',
      },
      data: {
        reviewState: input.reviewState,
        reviewerId: actor.userId,
        reviewerRole: verifiedReviewerRole,
        reviewedAt,
        reviewNotes: input.reviewNotes.trim().slice(0, 500),
      },
    });
    if (cas.count !== 1) {
      throw new Error('NIDHI_SOURCE_CONCURRENT_REVIEW_CONFLICT');
    }

    const updated = await tx.nidhiRegulatorySourceArtifact.findFirstOrThrow({
      where: { id: existing.id, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action:
          input.reviewState === 'RETURNED_FOR_CORRECTION'
            ? 'nidhi_source_review_returned'
            : input.reviewState === 'REJECTED'
              ? 'nidhi_source_review_rejected'
              : 'nidhi_regulatory_source_reviewed',
        entityType: 'NidhiRegulatorySourceArtifact',
        entityId: updated.id,
        newValue: JSON.stringify({
          reviewState: updated.reviewState,
          reviewerRole: verifiedReviewerRole,
          sourceCategory: category,
          checksumSha256: updated.checksumSha256,
          productionMode: isProd,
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

export async function revokeOrSupersedeSourceArtifact(
  actor: NidhiPolicyActor,
  input: {
    artifactId: string;
    action: 'REVOKED' | 'SUPERSEDED';
    reason: string;
    supersededByArtifactId?: string | null;
  },
  db: PrismaClient = prisma,
) {
  const reason = input.reason.trim();
  if (reason.length < 8) {
    throw new Error('NIDHI_REVIEW_REASON_REQUIRED');
  }

  const run = async (tx: Prisma.TransactionClient) => {
    const existing = await tx.nidhiRegulatorySourceArtifact.findFirst({
      where: { id: input.artifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    });
    if (!existing) throw new Error('NIDHI_SOURCE_ARTIFACT_NOT_FOUND');
    if (existing.reviewState === 'REVOKED' || existing.reviewState === 'SUPERSEDED') {
      throw new Error('NIDHI_SOURCE_ALREADY_REVIEWED');
    }

    if (input.action === 'SUPERSEDED' && input.supersededByArtifactId) {
      const successor = await tx.nidhiRegulatorySourceArtifact.findFirst({
        where: {
          id: input.supersededByArtifactId,
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          sourceCode: existing.sourceCode,
        },
        select: { id: true },
      });
      if (!successor) throw new Error('NIDHI_SOURCE_ARTIFACT_NOT_FOUND');
    }

    const isProd = isProductionFinancialExecutionEnabled();
    const [auth, prof] = await Promise.all([
      resolveNidhiStaffAuthoritiesInTx(tx, actor),
      resolveNidhiProfessionalDesignationsInTx(tx, actor, { requireVerifiedCredential: isProd }),
    ]);
    const effectiveDesignations = isProd ? prof.verifiedDesignations : prof.designations;
    const category = resolveSourceCategory(existing.sourceCode, existing.sourceClass);
    const hasCa = effectiveDesignations.includes('chartered_accountant');
    const hasCsOrLegal =
      effectiveDesignations.includes('company_secretary') || effectiveDesignations.includes('legal_reviewer');
    const hasCompliance = effectiveDesignations.includes('compliance_officer');
    const hasDelegatedChecker =
      auth.reviewerRole === 'checker' &&
      auth.activeGrants.some((g) => g.role === 'checker' && Boolean(g.delegatedSourceApproval));

    const authorized =
      (category === 'FINANCIAL' && (hasCa || hasCompliance)) ||
      (category === 'LEGAL' && (hasCsOrLegal || hasCompliance)) ||
      (category === 'ADVISORY_OR_SECONDARY' && (hasCompliance || hasDelegatedChecker));
    if (!authorized) {
      throw new Error('NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED');
    }
    if (existing.curatorId === actor.userId && !hasCompliance) {
      throw new Error('NIDHI_SELF_REVIEW_PROHIBITED');
    }

    const now = new Date();
    const updated = await tx.nidhiRegulatorySourceArtifact.update({
      where: { id: existing.id },
      data: {
        reviewState: input.action,
        reviewNotes: `${input.action}: ${reason}`.slice(0, 500),
      },
    });

    const affectedGroups = Object.entries(COMPATIBILITY_GROUP_METADATA)
      .filter(([, meta]) => meta.sourceCode === existing.sourceCode)
      .map(([ruleId]) => ruleId);

    const policies = await tx.nidhiPolicyVersion.findMany({
      where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
      select: { id: true, sourceRegister: true },
    });
    const affectedPolicyIds = policies
      .filter((p) => {
        if (!Array.isArray(p.sourceRegister)) return false;
        return p.sourceRegister.some((entry) => {
          const item = entry as { ruleId?: string; sourceId?: string };
          return (
            item.sourceId === existing.sourceCode ||
            (typeof item.ruleId === 'string' && affectedGroups.includes(item.ruleId))
          );
        });
      })
      .map((p) => p.id);

    const alertsKey = 'nidhi_source_reassessment_alerts';
    const existingSetting = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: alertsKey } },
      select: { value: true },
    });
    let currentAlerts: unknown[] = [];
    try {
      const parsed = existingSetting?.value ? JSON.parse(existingSetting.value) : [];
      if (Array.isArray(parsed)) currentAlerts = parsed;
    } catch {
      currentAlerts = [];
    }
    const alert = {
      id: randomUUID(),
      sourceCode: existing.sourceCode,
      artifactId: existing.id,
      revision: existing.revision,
      affectedGroups,
      affectedPolicyIds,
      status: 'REASSESSMENT_REQUIRED' as const,
      triggeredById: actor.userId,
      triggeredAt: now.toISOString(),
      reason,
      action: input.action,
      supersededByArtifactId: input.supersededByArtifactId ?? null,
    };
    const nextAlerts = [alert, ...currentAlerts].slice(0, 200);
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: alertsKey } },
      create: {
        tenantId: actor.tenantId,
        key: alertsKey,
        value: JSON.stringify(nextAlerts),
        group: 'nidhi_regulatory',
      },
      update: { value: JSON.stringify(nextAlerts) },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action:
          input.action === 'REVOKED'
            ? 'nidhi_regulatory_source_revoked'
            : 'nidhi_regulatory_source_superseded',
        entityType: 'NidhiRegulatorySourceArtifact',
        entityId: updated.id,
        newValue: JSON.stringify({
          sourceCode: existing.sourceCode,
          revision: existing.revision,
          action: input.action,
          reason,
          supersededByArtifactId: input.supersededByArtifactId ?? null,
          affectedGroups,
          affectedPolicyIds,
        }),
      },
    });

    return { artifact: updated, alert };
  };

  if (db === prisma && typeof db.$transaction === 'function') {
    return db.$transaction(run);
  }
  return run(db as unknown as Prisma.TransactionClient);
}

export async function getArchivedSourceBytes(
  actor: Pick<NidhiPolicyActor, 'tenantId' | 'appType' | 'userId'>,
  artifactId: string,
  db: PrismaClient = prisma,
) {
  const artifact = await db.nidhiRegulatorySourceArtifact.findFirst({
    where: { id: artifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
  });
  if (!artifact || !artifact.archiveContentEnc || !artifact.checksumSha256) {
    throw new Error('NIDHI_SOURCE_ARCHIVE_UNAVAILABLE');
  }
  const decrypted = decryptField(artifact.archiveContentEnc);
  if (!decrypted) {
    throw new Error('NIDHI_SOURCE_ARCHIVE_DECRYPT_FAILED');
  }
  const bytes = Buffer.from(decrypted, 'base64');
  const computed = createHash('sha256').update(bytes).digest('hex');
  if (computed !== artifact.checksumSha256) {
    throw new Error('NIDHI_ARCHIVE_INTEGRITY_MISMATCH');
  }

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_regulatory_source_retrieved',
      entityType: 'NidhiRegulatorySourceArtifact',
      entityId: artifact.id,
      newValue: JSON.stringify({ sourceCode: artifact.sourceCode, checksumSha256: computed }),
    },
  });

  return {
    artifact,
    bytes,
    checksumSha256: computed,
  };
}

export async function getSourceCompletenessReport(
  scope: { tenantId: string },
  db: PrismaClient = prisma,
): Promise<{
  asOf: string;
  totalCatalogued: number;
  archivedCount: number;
  simulationReviewedCount: number;
  professionallyReviewedCount: number;
  missingOrPendingCodes: string[];
  artifacts: RegulatoryArtifactSummary[];
}> {
  const rows = await db.nidhiRegulatorySourceArtifact.findMany({
    where: { tenantId: scope.tenantId, appType: NIDHI_APP_TYPE },
    orderBy: [{ sourceCode: 'asc' }, { revision: 'desc' }],
  });

  const userIds = Array.from(
    new Set(rows.flatMap((r) => [r.curatorId, r.reviewerId]).filter((v): v is string => Boolean(v))),
  );
  const users = userIds.length
    ? await db.user.findMany({ where: { id: { in: userIds }, tenantId: scope.tenantId }, select: { id: true, name: true, username: true } })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u.name || u.username]));

  const latestByCode = new Map<string, typeof rows[number]>();
  for (const row of rows) {
    if (!latestByCode.has(row.sourceCode)) {
      latestByCode.set(row.sourceCode, row);
    }
  }

  const summaries: RegulatoryArtifactSummary[] = REGULATORY_SOURCE_INVENTORY.map((spec) => {
    const dbRow = latestByCode.get(spec.sourceCode);
    if (dbRow) {
      return {
        id: dbRow.id,
        sourceCode: dbRow.sourceCode,
        revision: dbRow.revision,
        title: dbRow.title,
        issuer: dbRow.issuer,
        notificationNumber: dbRow.notificationNumber,
        language: dbRow.language,
        sourceClass: dbRow.sourceClass,
        sourceCategory: spec.sourceCategory,
        liveAuditStatus: spec.liveAuditStatus ?? null,
        notificationDate: dbRow.notificationDate?.toISOString().slice(0, 10) ?? null,
        publicationDate: dbRow.publicationDate?.toISOString().slice(0, 10) ?? null,
        commencementDate: dbRow.commencementDate?.toISOString().slice(0, 10) ?? null,
        originalUrl: dbRow.originalUrl,
        finalUrl: dbRow.finalUrl,
        httpStatus: dbRow.httpStatus,
        retrievedAt: dbRow.retrievedAt?.toISOString() ?? null,
        contentType: dbRow.contentType,
        byteLength: dbRow.byteLength,
        checksumSha256: dbRow.checksumSha256,
        pageCount: dbRow.pageCount,
        verifiedPages: Array.isArray(dbRow.verifiedPagesJson)
          ? (dbRow.verifiedPagesJson as Array<{ page: number; label: string; excerpt: string }>)
          : [],
        verificationState: dbRow.verificationState,
        reviewState: dbRow.reviewState,
        curatorId: dbRow.curatorId,
        curatorName: userMap.get(dbRow.curatorId) ?? null,
        reviewerId: dbRow.reviewerId,
        reviewerName: dbRow.reviewerId ? userMap.get(dbRow.reviewerId) ?? null : null,
        reviewerRole: dbRow.reviewerRole,
        reviewedAt: dbRow.reviewedAt?.toISOString() ?? null,
        reviewNotes: dbRow.reviewNotes,
        hasArchivedBytes: Boolean(dbRow.archiveContentEnc),
        isAuthoritativeSource: spec.isAuthoritativeSource,
      };
    }

    return {
      id: `catalog-${spec.sourceCode}`,
      sourceCode: spec.sourceCode,
      revision: 0,
      title: spec.title,
      issuer: spec.issuer,
      notificationNumber: spec.notificationNumber,
      language: 'en',
      sourceClass: spec.sourceClass,
      sourceCategory: spec.sourceCategory,
      liveAuditStatus: spec.liveAuditStatus ?? null,
      notificationDate: spec.notificationDate,
      publicationDate: null,
      commencementDate: spec.commencementDate,
      originalUrl: spec.originalUrl,
      finalUrl: null,
      httpStatus: null,
      retrievedAt: null,
      contentType: null,
      byteLength: null,
      checksumSha256: null,
      pageCount: null,
      verifiedPages: [],
      verificationState: spec.defaultVerificationState,
      reviewState: 'PENDING_REVIEW',
      curatorId: 'SYSTEM_CATALOGUE',
      curatorName: null,
      reviewerId: null,
      reviewerName: null,
      reviewerRole: null,
      reviewedAt: null,
      reviewNotes: spec.verificationNote,
      hasArchivedBytes: false,
      isAuthoritativeSource: spec.isAuthoritativeSource,
    };
  });

  // Also append any custom tenant-imported codes outside starter inventory
  for (const [code, dbRow] of latestByCode.entries()) {
    if (REGULATORY_SOURCE_INVENTORY.some((s) => s.sourceCode === code)) continue;
    summaries.push({
      id: dbRow.id,
      sourceCode: dbRow.sourceCode,
      revision: dbRow.revision,
      title: dbRow.title,
      issuer: dbRow.issuer,
      notificationNumber: dbRow.notificationNumber,
      language: dbRow.language,
      sourceClass: dbRow.sourceClass,
      sourceCategory: resolveSourceCategory(dbRow.sourceCode, dbRow.sourceClass),
      liveAuditStatus: null,
      notificationDate: dbRow.notificationDate?.toISOString().slice(0, 10) ?? null,
      publicationDate: dbRow.publicationDate?.toISOString().slice(0, 10) ?? null,
      commencementDate: dbRow.commencementDate?.toISOString().slice(0, 10) ?? null,
      originalUrl: dbRow.originalUrl,
      finalUrl: dbRow.finalUrl,
      httpStatus: dbRow.httpStatus,
      retrievedAt: dbRow.retrievedAt?.toISOString() ?? null,
      contentType: dbRow.contentType,
      byteLength: dbRow.byteLength,
      checksumSha256: dbRow.checksumSha256,
      pageCount: dbRow.pageCount,
      verifiedPages: Array.isArray(dbRow.verifiedPagesJson)
        ? (dbRow.verifiedPagesJson as Array<{ page: number; label: string; excerpt: string }>)
        : [],
      verificationState: dbRow.verificationState,
      reviewState: dbRow.reviewState,
      curatorId: dbRow.curatorId,
      curatorName: userMap.get(dbRow.curatorId) ?? null,
      reviewerId: dbRow.reviewerId,
      reviewerName: dbRow.reviewerId ? userMap.get(dbRow.reviewerId) ?? null : null,
      reviewerRole: dbRow.reviewerRole,
      reviewedAt: dbRow.reviewedAt?.toISOString() ?? null,
      reviewNotes: dbRow.reviewNotes,
      hasArchivedBytes: Boolean(dbRow.archiveContentEnc),
      isAuthoritativeSource: true,
    });
  }

  const archivedCount = summaries.filter((s) => s.hasArchivedBytes).length;
  const simulationReviewedCount = summaries.filter((s) => s.reviewState === 'SIMULATION_REVIEWED').length;
  const professionallyReviewedCount = summaries.filter((s) => s.reviewState === 'PROFESSIONALLY_REVIEWED').length;
  const missingOrPendingCodes = summaries
    .filter((s) => s.isAuthoritativeSource && (!s.hasArchivedBytes || s.reviewState === 'PENDING_REVIEW'))
    .map((s) => s.sourceCode);

  return {
    asOf: new Date().toISOString().slice(0, 10),
    totalCatalogued: summaries.length,
    archivedCount,
    simulationReviewedCount,
    professionallyReviewedCount,
    missingOrPendingCodes,
    artifacts: summaries,
  };
}
