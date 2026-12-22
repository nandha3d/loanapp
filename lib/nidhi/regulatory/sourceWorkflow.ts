import { createHash, randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import prisma from '@/lib/db';
import { resolveNidhiProfessionalDesignationsInTx, resolveNidhiStaffAuthoritiesInTx } from '../authority';
import { NIDHI_APP_TYPE } from '../edition';
import { isProductionFinancialExecutionEnabled } from '../execution/router';
import type { NidhiPolicyActor } from '../policyStore';
import {
  COMPATIBILITY_GROUP_METADATA,
  REGULATORY_SOURCE_INVENTORY,
  resolveSourceCategory,
  type RegulatorySourceCategory,
  type RegulatorySourceClass,
} from '../regulatorySourceCatalogue';
import { importRegulatorySourceArtifact, validateRegulatorySourceUrl } from './sourceLibrary';

export const SOURCE_MAINTENANCE_TICKETS_KEY = 'nidhi_source_maintenance_tickets';
export const SOURCE_MONITOR_STATE_KEY = 'nidhi_source_monitor_state';
export const SOURCE_SUPPORTING_REVIEWS_KEY = 'nidhi_source_supporting_reviews';
export const SOURCE_REASSESSMENT_ALERTS_KEY = 'nidhi_source_reassessment_alerts';

export type SourceMaintenanceTicketKind =
  | 'BROKEN_URL'
  | 'URL_CORRECTION'
  | 'CONTENT_DRIFT'
  | 'AMENDMENT_ALERT'
  | 'WITHDRAWN_ALERT';

export type SourceMaintenanceTicketStatus =
  | 'OPEN'
  | 'VALIDATED'
  | 'ARCHIVED'
  | 'IN_REVIEW'
  | 'RETURNED'
  | 'REJECTED'
  | 'APPROVED'
  | 'PUBLISHED';

export type SourceMaintenanceTicket = {
  id: string;
  sourceCode: string;
  sourceCategory: RegulatorySourceCategory;
  kind: SourceMaintenanceTicketKind;
  status: SourceMaintenanceTicketStatus;
  observedUrl: string | null;
  proposedUrl: string | null;
  reason: string;
  validationResult: SourceUrlValidationResult | null;
  linkedArtifactId: string | null;
  proposedById: string;
  proposedByRole: string;
  reviewerId: string | null;
  reviewerRole: string | null;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SourceUrlValidationResult = {
  checkedUrl: string;
  finalUrl: string | null;
  httpStatus: number | null;
  redirected: boolean;
  redirectCount: number;
  contentType: string | null;
  byteLength: number | null;
  checksumSha256: string | null;
  tlsError: string | null;
  defectCode: string | null;
  reachable: boolean;
  checkedAt: string;
  advisoryOnly: true;
};

export type SourceMonitorSnapshot = {
  lastRunAt: string | null;
  sourceResults: Record<string, SourceUrlValidationResult>;
  pendingReviewCount: number;
  brokenCount: number;
  redirectCount: number;
  driftCount: number;
  affectedPoliciesCount: number;
};

export type SupportingReviewEntry = {
  id: string;
  entityType: 'SOURCE' | 'APPLICABILITY' | 'RESERVE';
  entityId: string;
  reviewerId: string;
  reviewerName: string | null;
  designations: string[];
  notes: string;
  createdAt: string;
};

export type PolicyReassessmentAlert = {
  id: string;
  sourceCode: string;
  artifactId: string;
  revision: number;
  affectedGroups: string[];
  affectedPolicyIds: string[];
  status: 'REASSESSMENT_REQUIRED' | 'ACKNOWLEDGED';
  triggeredById: string;
  triggeredAt: string;
};

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function parseJsonObject<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function getSourceSpec(sourceCode: string) {
  const code = sourceCode.trim().toUpperCase();
  return REGULATORY_SOURCE_INVENTORY.find((s) => s.sourceCode === code) ?? null;
}

export function getRequiredReviewerLabel(category: RegulatorySourceCategory): string {
  if (category === 'FINANCIAL') return 'CHARTERED_ACCOUNTANT';
  if (category === 'LEGAL') return 'COMPANY_SECRETARY_OR_LEGAL';
  return 'DELEGATED_CHECKER';
}

export async function readSourceTickets(tenantId: string, db: PrismaClient = prisma): Promise<SourceMaintenanceTicket[]> {
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: SOURCE_MAINTENANCE_TICKETS_KEY } },
    select: { value: true },
  });
  return parseJsonArray<SourceMaintenanceTicket>(row?.value);
}

async function writeSourceTickets(tenantId: string, tickets: SourceMaintenanceTicket[], db: PrismaClient = prisma) {
  await db.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: SOURCE_MAINTENANCE_TICKETS_KEY } },
    update: { value: JSON.stringify(tickets), group: 'nidhi_regulatory' },
    create: {
      tenantId,
      key: SOURCE_MAINTENANCE_TICKETS_KEY,
      value: JSON.stringify(tickets),
      group: 'nidhi_regulatory',
    },
  });
}

export async function readSourceMonitorState(tenantId: string, db: PrismaClient = prisma): Promise<SourceMonitorSnapshot> {
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: SOURCE_MONITOR_STATE_KEY } },
    select: { value: true },
  });
  return parseJsonObject<SourceMonitorSnapshot>(row?.value, {
    lastRunAt: null,
    sourceResults: {},
    pendingReviewCount: 0,
    brokenCount: 0,
    redirectCount: 0,
    driftCount: 0,
    affectedPoliciesCount: 0,
  });
}

export async function readSupportingReviews(tenantId: string, db: PrismaClient = prisma): Promise<SupportingReviewEntry[]> {
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: SOURCE_SUPPORTING_REVIEWS_KEY } },
    select: { value: true },
  });
  return parseJsonArray<SupportingReviewEntry>(row?.value);
}

export async function readReassessmentAlerts(tenantId: string, db: PrismaClient = prisma): Promise<PolicyReassessmentAlert[]> {
  const row = await db.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: SOURCE_REASSESSMENT_ALERTS_KEY } },
    select: { value: true },
  });
  return parseJsonArray<PolicyReassessmentAlert>(row?.value);
}

export async function buildLinkedPoliciesBySource(tenantId: string, db: PrismaClient = prisma) {
  const [policies, clauses] = await Promise.all([
    db.nidhiPolicyVersion.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE },
      orderBy: { appliesFrom: 'desc' },
      select: { id: true, versionCode: true, legalRegime: true, appliesFrom: true, appliesUntil: true },
    }),
    db.nidhiStatutoryClauseRevision.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE },
      orderBy: [{ clauseCode: 'asc' }, { revision: 'desc' }],
      select: { id: true, clauseCode: true, legacyGroup: true, title: true, citation: true, reviewStatus: true, sourceArtifactId: true },
    }),
  ]);
  const alerts = await readReassessmentAlerts(tenantId, db);

  const bySource: Record<
    string,
    {
      groups: Array<{ ruleId: string; title: string; statuteRef: string }>;
      clauses: Array<{ id: string; clauseCode: string; title: string; citation: string; reviewStatus: string }>;
      policies: Array<{ id: string; versionCode: string; legalRegime: string; reassessmentRequired: boolean }>;
    }
  > = {};

  for (const spec of REGULATORY_SOURCE_INVENTORY) {
    const groups = Object.entries(COMPATIBILITY_GROUP_METADATA)
      .filter(([, meta]) => meta.sourceCode === spec.sourceCode)
      .map(([ruleId, meta]) => ({ ruleId, title: meta.title, statuteRef: meta.statuteRef }));
    const groupIds = new Set(groups.map((g) => g.ruleId));
    const matchedClauses = clauses.filter((c) => groupIds.has(c.legacyGroup));
    const sourceAlerts = alerts.filter((a) => a.sourceCode === spec.sourceCode && a.status === 'REASSESSMENT_REQUIRED');
    const alertPolicyIds = new Set(sourceAlerts.flatMap((a) => a.affectedPolicyIds));

    bySource[spec.sourceCode] = {
      groups,
      clauses: matchedClauses.map((c) => ({
        id: c.id,
        clauseCode: c.clauseCode,
        title: c.title,
        citation: c.citation,
        reviewStatus: c.reviewStatus,
      })),
      policies: policies.slice(0, 10).map((p) => ({
        id: p.id,
        versionCode: p.versionCode,
        legalRegime: p.legalRegime,
        reassessmentRequired: alertPolicyIds.has(p.id),
      })),
    };
  }
  return bySource;
}

/**
 * SSRF-safe HTTP check of an official statutory source URL.
 * Never disables TLS verification globally; surfaces explicit TLS errors instead.
 */
export async function probeRegulatorySourceUrl(
  rawUrl: string,
  sourceClass: RegulatorySourceClass | string,
  options: { downloadBody?: boolean; maxBytes?: number; timeoutMs?: number } = {},
): Promise<{ result: SourceUrlValidationResult; body?: Buffer }> {
  const checkedAt = new Date().toISOString();
  const check = validateRegulatorySourceUrl(rawUrl, sourceClass);
  if (!check.valid) {
    return {
      result: {
        checkedUrl: rawUrl,
        finalUrl: null,
        httpStatus: null,
        redirected: false,
        redirectCount: 0,
        contentType: null,
        byteLength: null,
        checksumSha256: null,
        tlsError: null,
        defectCode: check.code,
        reachable: false,
        checkedAt,
        advisoryOnly: true,
      },
    };
  }

  let currentUrl = check.url.toString();
  let redirectCount = 0;
  const maxRedirects = 5;
  const timeoutMs = options.timeoutMs ?? 12000;
  const maxBytes = options.maxBytes ?? 15 * 1024 * 1024;

  try {
    while (redirectCount <= maxRedirects) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      let res: Response;
      try {
        res = await fetch(currentUrl, {
          method: 'GET',
          redirect: 'manual',
          signal: ctrl.signal,
          headers: { 'User-Agent': 'NidhiCore-SourceMonitor/1.0' },
        });
      } finally {
        clearTimeout(timer);
      }

      if ([301, 302, 303, 307, 308].includes(res.status)) {
        const loc = res.headers.get('location');
        res.body?.cancel?.().catch(() => null);
        if (!loc) break;
        const nextUrl = new URL(loc, currentUrl).toString();
        const nextCheck = validateRegulatorySourceUrl(nextUrl, sourceClass);
        if (!nextCheck.valid) {
          return {
            result: {
              checkedUrl: rawUrl,
              finalUrl: nextUrl,
              httpStatus: res.status,
              redirected: true,
              redirectCount: redirectCount + 1,
              contentType: null,
              byteLength: null,
              checksumSha256: null,
              tlsError: null,
              defectCode: 'NIDHI_SOURCE_UNSAFE_REDIRECT',
              reachable: false,
              checkedAt,
              advisoryOnly: true,
            },
          };
        }
        currentUrl = nextCheck.url.toString();
        redirectCount += 1;
        continue;
      }

      const contentType = res.headers.get('content-type') ?? null;
      const contentLengthHeader = res.headers.get('content-length');
      let body: Buffer | undefined;
      let checksumSha256: string | null = null;
      let byteLength: number | null = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : null;

      if (options.downloadBody && res.ok) {
        const arr = new Uint8Array(await res.arrayBuffer());
        if (arr.byteLength > maxBytes) {
          return {
            result: {
              checkedUrl: rawUrl,
              finalUrl: currentUrl,
              httpStatus: res.status,
              redirected: redirectCount > 0,
              redirectCount,
              contentType,
              byteLength: arr.byteLength,
              checksumSha256: null,
              tlsError: null,
              defectCode: 'NIDHI_SOURCE_BYTES_TOO_LARGE',
              reachable: true,
              checkedAt,
              advisoryOnly: true,
            },
          };
        }
        body = Buffer.from(arr);
        byteLength = body.byteLength;
        checksumSha256 = createHash('sha256').update(body).digest('hex');
      } else {
        res.body?.cancel?.().catch(() => null);
      }

      const defectCode = res.status >= 400
        ? res.status === 404
          ? 'HTTP_404_BROKEN_LINK'
          : res.status === 403
            ? 'HTTP_403_WAF_BLOCK_MANUAL_UPLOAD'
            : `HTTP_${res.status}_ERROR`
        : null;

      return {
        result: {
          checkedUrl: rawUrl,
          finalUrl: currentUrl,
          httpStatus: res.status,
          redirected: redirectCount > 0,
          redirectCount,
          contentType,
          byteLength: Number.isFinite(byteLength) ? byteLength : null,
          checksumSha256,
          tlsError: null,
          defectCode,
          reachable: res.ok,
          checkedAt,
          advisoryOnly: true,
        },
        body,
      };
    }

    return {
      result: {
        checkedUrl: rawUrl,
        finalUrl: currentUrl,
        httpStatus: null,
        redirected: true,
        redirectCount,
        contentType: null,
        byteLength: null,
        checksumSha256: null,
        tlsError: null,
        defectCode: 'NIDHI_SOURCE_TOO_MANY_REDIRECTS',
        reachable: false,
        checkedAt,
        advisoryOnly: true,
      },
    };
  } catch (err) {
    const cause = err instanceof Error && 'cause' in err ? (err.cause as { code?: string } | undefined) : undefined;
    const msg = err instanceof Error ? err.message : String(err);
    const tlsCode = cause?.code && /CERT|TLS|SSL|SIGNATURE|HOSTNAME/i.test(cause.code) ? cause.code : null;
    return {
      result: {
        checkedUrl: rawUrl,
        finalUrl: null,
        httpStatus: null,
        redirected: false,
        redirectCount,
        contentType: null,
        byteLength: null,
        checksumSha256: null,
        tlsError: tlsCode ?? (/certificate|signature/i.test(msg) ? msg : null),
        defectCode: tlsCode ? `TLS_${tlsCode}` : 'NETWORK_UNREACHABLE',
        reachable: false,
        checkedAt,
        advisoryOnly: true,
      },
    };
  }
}

export async function reportBrokenSourceUrl(
  actor: NidhiPolicyActor & { role: string },
  input: { sourceCode: string; observedUrl?: string | null; notes: string },
  db: PrismaClient = prisma,
) {
  const spec = getSourceSpec(input.sourceCode);
  if (!spec) throw new Error('NIDHI_SOURCE_CODE_UNKNOWN');
  const now = new Date().toISOString();
  const ticket: SourceMaintenanceTicket = {
    id: `srctkt-${randomUUID()}`,
    sourceCode: spec.sourceCode,
    sourceCategory: spec.sourceCategory,
    kind: 'BROKEN_URL',
    status: 'OPEN',
    observedUrl: input.observedUrl?.trim() || spec.originalUrl,
    proposedUrl: null,
    reason: input.notes.trim().slice(0, 500),
    validationResult: null,
    linkedArtifactId: null,
    proposedById: actor.userId,
    proposedByRole: actor.role,
    reviewerId: null,
    reviewerRole: null,
    reviewNotes: null,
    createdAt: now,
    updatedAt: now,
  };
  const existing = await readSourceTickets(actor.tenantId, db);
  await writeSourceTickets(actor.tenantId, [ticket, ...existing].slice(0, 200), db);
  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_source_broken_reported',
      entityType: 'NidhiRegulatorySource',
      entityId: spec.sourceCode,
      newValue: JSON.stringify({ ticketId: ticket.id, observedUrl: ticket.observedUrl, reason: ticket.reason }),
    },
  });
  return ticket;
}

export async function proposeSourceUrlCorrection(
  actor: NidhiPolicyActor & { role: string },
  input: { sourceCode: string; proposedUrl: string; reason: string },
  db: PrismaClient = prisma,
) {
  const spec = getSourceSpec(input.sourceCode);
  if (!spec) throw new Error('NIDHI_SOURCE_CODE_UNKNOWN');
  const urlCheck = validateRegulatorySourceUrl(input.proposedUrl, spec.sourceClass);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.code);
  }
  const now = new Date().toISOString();
  const ticket: SourceMaintenanceTicket = {
    id: `srctkt-${randomUUID()}`,
    sourceCode: spec.sourceCode,
    sourceCategory: spec.sourceCategory,
    kind: 'URL_CORRECTION',
    status: 'VALIDATED',
    observedUrl: spec.originalUrl,
    proposedUrl: urlCheck.url.toString(),
    reason: input.reason.trim().slice(0, 500),
    validationResult: null,
    linkedArtifactId: null,
    proposedById: actor.userId,
    proposedByRole: actor.role,
    reviewerId: null,
    reviewerRole: null,
    reviewNotes: null,
    createdAt: now,
    updatedAt: now,
  };
  const existing = await readSourceTickets(actor.tenantId, db);
  await writeSourceTickets(actor.tenantId, [ticket, ...existing].slice(0, 200), db);
  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_source_correction_proposed',
      entityType: 'NidhiRegulatorySource',
      entityId: spec.sourceCode,
      newValue: JSON.stringify({ ticketId: ticket.id, proposedUrl: ticket.proposedUrl, reason: ticket.reason }),
    },
  });
  return ticket;
}

export async function retrieveAndArchiveFromUrl(
  actor: NidhiPolicyActor,
  input: { sourceCode: string; url: string; ticketId?: string | null },
  db: PrismaClient = prisma,
) {
  const spec = getSourceSpec(input.sourceCode);
  if (!spec) throw new Error('NIDHI_SOURCE_CODE_UNKNOWN');
  const { result, body } = await probeRegulatorySourceUrl(input.url, spec.sourceClass, { downloadBody: true });
  if (!result.reachable || !body) {
    throw new Error(result.defectCode || 'NIDHI_SOURCE_RETRIEVAL_FAILED');
  }

  const isPdf = (result.contentType ?? '').toLowerCase().includes('pdf') || body.subarray(0, 5).equals(Buffer.from('%PDF-'));
  const artifact = await importRegulatorySourceArtifact(
    actor,
    {
      sourceCode: spec.sourceCode,
      title: spec.title,
      issuer: spec.issuer,
      notificationNumber: spec.notificationNumber,
      sourceClass: spec.sourceClass,
      notificationDate: spec.notificationDate,
      publicationDate: spec.notificationDate,
      commencementDate: spec.commencementDate,
      originalUrl: input.url,
      finalUrl: result.finalUrl ?? input.url,
      httpStatus: result.httpStatus ?? 200,
      contentType: isPdf ? 'application/pdf' : 'text/plain',
      contentBase64: body.toString('base64'),
      declaredSha256: result.checksumSha256,
      pageCount: 1,
    },
    db,
  );

  if (input.ticketId) {
    const tickets = await readSourceTickets(actor.tenantId, db);
    const updated = tickets.map((t) =>
      t.id === input.ticketId
        ? {
            ...t,
            status: 'ARCHIVED' as const,
            linkedArtifactId: artifact.id,
            validationResult: result,
            updatedAt: new Date().toISOString(),
          }
        : t,
    );
    await writeSourceTickets(actor.tenantId, updated, db);
  }

  return { artifact, validation: result };
}

export async function submitSourceForIndependentReview(
  actor: NidhiPolicyActor,
  input: { artifactId: string; ticketId?: string | null; notes: string },
  db: PrismaClient = prisma,
) {
  const artifact = await db.nidhiRegulatorySourceArtifact.findFirst({
    where: { id: input.artifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
  });
  if (!artifact) throw new Error('NIDHI_SOURCE_ARTIFACT_NOT_FOUND');

  const category = resolveSourceCategory(artifact.sourceCode, artifact.sourceClass);
  const tickets = await readSourceTickets(actor.tenantId, db);
  const now = new Date().toISOString();
  let matched = false;
  const nextTickets = tickets.map((t) => {
    if (input.ticketId ? t.id === input.ticketId : t.linkedArtifactId === artifact.id) {
      matched = true;
      return {
        ...t,
        status: 'IN_REVIEW' as const,
        linkedArtifactId: artifact.id,
        reviewNotes: input.notes.trim().slice(0, 500),
        updatedAt: now,
      };
    }
    return t;
  });

  if (!matched) {
    nextTickets.unshift({
      id: `srctkt-${randomUUID()}`,
      sourceCode: artifact.sourceCode,
      sourceCategory: category,
      kind: 'URL_CORRECTION',
      status: 'IN_REVIEW',
      observedUrl: artifact.originalUrl,
      proposedUrl: artifact.finalUrl ?? artifact.originalUrl,
      reason: input.notes.trim().slice(0, 500),
      validationResult: null,
      linkedArtifactId: artifact.id,
      proposedById: actor.userId,
      proposedByRole: 'maker',
      reviewerId: null,
      reviewerRole: null,
      reviewNotes: null,
      createdAt: now,
      updatedAt: now,
    });
  }
  await writeSourceTickets(actor.tenantId, nextTickets.slice(0, 200), db);

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_source_submitted_for_review',
      entityType: 'NidhiRegulatorySourceArtifact',
      entityId: artifact.id,
      newValue: JSON.stringify({
        sourceCode: artifact.sourceCode,
        sourceCategory: category,
        routedTo: getRequiredReviewerLabel(category),
      }),
    },
  });

  return { artifactId: artifact.id, sourceCode: artifact.sourceCode, routedTo: getRequiredReviewerLabel(category) };
}

export async function publishActiveSourceAndReassess(
  actor: NidhiPolicyActor,
  input: { artifactId: string; ticketId?: string | null },
  db: PrismaClient = prisma,
) {
  const artifact = await db.nidhiRegulatorySourceArtifact.findFirst({
    where: { id: input.artifactId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
  });
  if (!artifact) throw new Error('NIDHI_SOURCE_ARTIFACT_NOT_FOUND');

  const isProd = isProductionFinancialExecutionEnabled();
  if (isProd && artifact.reviewState !== 'PROFESSIONALLY_REVIEWED') {
    throw new Error('NIDHI_SIMULATION_REVIEW_BLOCKED_IN_PROD');
  }
  if (!['SIMULATION_REVIEWED', 'PROFESSIONALLY_REVIEWED'].includes(artifact.reviewState)) {
    throw new Error('NIDHI_SOURCE_NOT_APPROVED_FOR_PUBLISH');
  }

  const affectedGroups = Object.entries(COMPATIBILITY_GROUP_METADATA)
    .filter(([, meta]) => meta.sourceCode === artifact.sourceCode)
    .map(([ruleId]) => ruleId);

  const policies = await db.nidhiPolicyVersion.findMany({
    where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE },
    select: { id: true },
  });

  const alert: PolicyReassessmentAlert = {
    id: `reassess-${randomUUID()}`,
    sourceCode: artifact.sourceCode,
    artifactId: artifact.id,
    revision: artifact.revision,
    affectedGroups,
    affectedPolicyIds: policies.map((p) => p.id),
    status: 'REASSESSMENT_REQUIRED',
    triggeredById: actor.userId,
    triggeredAt: new Date().toISOString(),
  };

  const existingAlerts = await readReassessmentAlerts(actor.tenantId, db);
  await db.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: SOURCE_REASSESSMENT_ALERTS_KEY } },
    update: { value: JSON.stringify([alert, ...existingAlerts].slice(0, 100)), group: 'nidhi_regulatory' },
    create: {
      tenantId: actor.tenantId,
      key: SOURCE_REASSESSMENT_ALERTS_KEY,
      value: JSON.stringify([alert, ...existingAlerts].slice(0, 100)),
      group: 'nidhi_regulatory',
    },
  });

  if (input.ticketId) {
    const tickets = await readSourceTickets(actor.tenantId, db);
    const updated = tickets.map((t) =>
      t.id === input.ticketId ? { ...t, status: 'PUBLISHED' as const, updatedAt: new Date().toISOString() } : t,
    );
    await writeSourceTickets(actor.tenantId, updated, db);
  }

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_source_published',
      entityType: 'NidhiRegulatorySourceArtifact',
      entityId: artifact.id,
      newValue: JSON.stringify({
        sourceCode: artifact.sourceCode,
        revision: artifact.revision,
        affectedGroups,
        affectedPolicyCount: policies.length,
        policyReassessmentAlertId: alert.id,
      }),
    },
  });

  return { published: true, artifactId: artifact.id, sourceCode: artifact.sourceCode, revision: artifact.revision, alert };
}

export async function recordSupportingProfessionalReview(
  actor: NidhiPolicyActor,
  input: { entityType: 'SOURCE' | 'APPLICABILITY' | 'RESERVE'; entityId: string; notes: string },
  db: PrismaClient = prisma,
) {
  const isProd = isProductionFinancialExecutionEnabled();
  const [prof, auth, user] = await Promise.all([
    resolveNidhiProfessionalDesignationsInTx(db, actor, { requireVerifiedCredential: isProd }),
    resolveNidhiStaffAuthoritiesInTx(db, actor),
    db.user.findFirst({ where: { id: actor.userId, tenantId: actor.tenantId }, select: { name: true, username: true } }),
  ]);

  const effective = isProd ? prof.verifiedDesignations : prof.designations;
  const isProfessional =
    effective.includes('chartered_accountant') ||
    effective.includes('company_secretary') ||
    effective.includes('legal_reviewer');
  if (!isProfessional && auth.reviewerRole !== 'checker') {
    throw new Error('NIDHI_SUPPORTING_REVIEW_AUTHORITY_DENIED');
  }

  const entry: SupportingReviewEntry = {
    id: `suprev-${randomUUID()}`,
    entityType: input.entityType,
    entityId: input.entityId,
    reviewerId: actor.userId,
    reviewerName: user?.name || user?.username || null,
    designations: effective.length ? effective : ['checker'],
    notes: input.notes.trim().slice(0, 500),
    createdAt: new Date().toISOString(),
  };

  const existing = await readSupportingReviews(actor.tenantId, db);
  await db.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: SOURCE_SUPPORTING_REVIEWS_KEY } },
    update: { value: JSON.stringify([entry, ...existing].slice(0, 200)), group: 'nidhi_regulatory' },
    create: {
      tenantId: actor.tenantId,
      key: SOURCE_SUPPORTING_REVIEWS_KEY,
      value: JSON.stringify([entry, ...existing].slice(0, 200)),
      group: 'nidhi_regulatory',
    },
  });

  await db.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'nidhi_supporting_review_recorded',
      entityType: input.entityType,
      entityId: input.entityId,
      newValue: JSON.stringify(entry),
    },
  });
  return entry;
}

/**
 * Advisory regulatory change monitor. Never mutates approved policies, active source versions,
 * or professional certifications.
 */
export async function runStatutorySourceMonitorForTenant(
  tenantId: string,
  db: PrismaClient = prisma,
): Promise<SourceMonitorSnapshot> {
  const [artifacts, alerts] = await Promise.all([
    db.nidhiRegulatorySourceArtifact.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE },
      orderBy: [{ sourceCode: 'asc' }, { revision: 'desc' }],
      select: { sourceCode: true, originalUrl: true, checksumSha256: true, reviewState: true },
    }),
    readReassessmentAlerts(tenantId, db),
  ]);

  const latestByCode = new Map<string, typeof artifacts[number]>();
  for (const a of artifacts) {
    if (!latestByCode.has(a.sourceCode)) latestByCode.set(a.sourceCode, a);
  }

  const sourceResults: Record<string, SourceUrlValidationResult> = {};
  let brokenCount = 0;
  let redirectCount = 0;
  let driftCount = 0;

  for (const spec of REGULATORY_SOURCE_INVENTORY) {
    const latest = latestByCode.get(spec.sourceCode);
    const url = latest?.originalUrl ?? spec.originalUrl;
    const { result } = await probeRegulatorySourceUrl(url, spec.sourceClass, { downloadBody: false, timeoutMs: 8000 });
    sourceResults[spec.sourceCode] = result;
    if (!result.reachable || result.defectCode) brokenCount += 1;
    if (result.redirected) redirectCount += 1;
    if (result.checksumSha256 && latest?.checksumSha256 && result.checksumSha256 !== latest.checksumSha256) {
      driftCount += 1;
    }
  }

  const pendingReviewCount = artifacts.filter((a) => a.reviewState === 'PENDING_REVIEW').length;
  const affectedPoliciesCount = alerts.filter((a) => a.status === 'REASSESSMENT_REQUIRED').length;

  const snapshot: SourceMonitorSnapshot = {
    lastRunAt: new Date().toISOString(),
    sourceResults,
    pendingReviewCount,
    brokenCount,
    redirectCount,
    driftCount,
    affectedPoliciesCount,
  };

  await db.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: SOURCE_MONITOR_STATE_KEY } },
    update: { value: JSON.stringify(snapshot), group: 'nidhi_regulatory' },
    create: {
      tenantId,
      key: SOURCE_MONITOR_STATE_KEY,
      value: JSON.stringify(snapshot),
      group: 'nidhi_regulatory',
    },
  });

  await db.auditLog.create({
    data: {
      tenantId,
      userId: 'SYSTEM_MONITOR',
      action: 'nidhi_statutory_monitor_completed',
      entityType: 'NidhiRegulatorySourceMonitor',
      entityId: tenantId,
      newValue: JSON.stringify({
        checkedCount: Object.keys(sourceResults).length,
        brokenCount,
        redirectCount,
        driftCount,
        pendingReviewCount,
        affectedPoliciesCount,
      }),
    },
  });

  return snapshot;
}
