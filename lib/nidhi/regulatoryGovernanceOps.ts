import { createHash } from 'node:crypto';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiEvidenceHash, nidhiReference } from './approvalIntent';
import type { NidhiPolicyActor } from './policyStore';
import {
  companyOperatingStatusSchema,
  complianceExceptionSchema,
  documentTemplateSchema,
  evaluateBranchEligibility,
  evaluatePrivacyDeletionEligibility,
  evidenceUploadSchema,
  grievanceTicketSchema,
  openingBalanceRowSchema,
  securityIncidentSchema,
  statutoryFilingSchema,
  validateOpeningBalanceDryRun,
} from './regulatoryDocRules';

type Actor = NidhiPolicyActor;
const REG_STATUS_KEY = 'nidhi_company_operating_status';
const REG_FILINGS_GROUP = 'nidhi_statutory_filings';
const REG_EXCEPTIONS_GROUP = 'nidhi_compliance_exceptions';
const DOC_TEMPLATES_GROUP = 'nidhi_document_templates';
const DOC_EVIDENCE_GROUP = 'nidhi_evidence_artifacts';
const DOC_GRIEVANCE_GROUP = 'nidhi_grievance_tickets';
const AUD_INCIDENTS_GROUP = 'nidhi_security_incidents';
const PLT_JOBS_GROUP = 'nidhi_scheduled_jobs';
const PLT_DRILLS_GROUP = 'nidhi_backup_drills';

export async function setCompanyOperatingStatus(
  actor: Actor,
  input: z.input<typeof companyOperatingStatusSchema>,
) {
  const parsed = companyOperatingStatusSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const payload = {
      ...parsed,
      servicingOnly: parsed.operatingStatus !== 'NOTIFIED',
      updatedById: actor.userId,
      updatedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: REG_STATUS_KEY } },
      create: {
        tenantId: actor.tenantId,
        key: REG_STATUS_KEY,
        value: JSON.stringify(payload),
        group: 'nidhi_regulatory',
      },
      update: { value: JSON.stringify(payload) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_COMPANY_OPERATING_STATUS_SET',
        entityType: 'company_status',
        entityId: actor.tenantId,
        newValue: JSON.stringify(payload),
      },
    });
    return payload;
  });
}

export async function recordStatutoryFilingSrn(
  actor: Actor,
  input: z.input<typeof statutoryFilingSchema>,
) {
  const parsed = statutoryFilingSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_filing:${parsed.formCode}:${parsed.periodRef}`;
    const payload = { ...parsed, recordedById: actor.userId, recordedAt: new Date().toISOString() };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(payload), group: REG_FILINGS_GROUP },
      update: { value: JSON.stringify(payload) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_STATUTORY_FILING_RECORDED',
        entityType: 'statutory_filing',
        entityId: `${parsed.formCode}:${parsed.periodRef}`,
        newValue: JSON.stringify(payload),
      },
    });
    return payload;
  });
}

export async function logComplianceException(
  actor: Actor,
  input: z.input<typeof complianceExceptionSchema>,
) {
  const parsed = complianceExceptionSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_exc:${parsed.exceptionCode}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) throw new Error('NIDHI_COMPLIANCE_EXCEPTION_DUPLICATE');

    const record = {
      ...parsed,
      status: 'OPEN' as const,
      blocksNewRegulatedActions: parsed.severity === 'CRITICAL',
      createdById: actor.userId,
      createdAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: REG_EXCEPTIONS_GROUP },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_COMPLIANCE_EXCEPTION_LOGGED',
        entityType: 'compliance_exception',
        entityId: parsed.exceptionCode,
        newValue: JSON.stringify(record),
      },
    });
    return record;
  });
}

export async function resolveComplianceException(
  actor: Actor,
  input: { exceptionCode: string; evidenceHash: string; resolutionNote: string },
) {
  const cleanCode = z.string().trim().min(2).max(128).parse(input.exceptionCode);
  const cleanHash = nidhiEvidenceHash.parse(input.evidenceHash);
  const cleanNote = z.string().trim().min(5).max(500).parse(input.resolutionNote);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_exc:${cleanCode}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_COMPLIANCE_EXCEPTION_NOT_FOUND');
    const prev = JSON.parse(row.value) as { createdById: string; status: string };
    if (prev.createdById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }

    const updated = {
      ...prev,
      status: 'RESOLVED' as const,
      blocksNewRegulatedActions: false,
      resolutionEvidenceHash: cleanHash,
      resolutionNote: cleanNote,
      resolvedById: actor.userId,
      resolvedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(updated) } });
    return updated;
  });
}

export async function proposeDocumentTemplate(
  actor: Actor,
  input: z.input<typeof documentTemplateSchema>,
) {
  const parsed = documentTemplateSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_tpl:${parsed.templateCode}:v${parsed.version}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) throw new Error('NIDHI_TEMPLATE_VERSION_EXISTS');

    const record = {
      ...parsed,
      status: 'PENDING_APPROVAL' as const,
      proposedById: actor.userId,
      proposedAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: DOC_TEMPLATES_GROUP },
    });
    return record;
  });
}

export async function approveDocumentTemplate(
  actor: Actor,
  input: { templateCode: string; version: number },
) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_tpl:${input.templateCode}:v${input.version}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_TEMPLATE_NOT_FOUND');
    const prev = JSON.parse(row.value) as { proposedById: string };
    if (prev.proposedById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }

    const approved = {
      ...prev,
      status: 'APPROVED' as const,
      approvedById: actor.userId,
      approvedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(approved) } });
    return approved;
  });
}

export async function registerScopedEvidenceArtifact(
  actor: Actor,
  input: z.input<typeof evidenceUploadSchema>,
) {
  const parsed = evidenceUploadSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_ev:${parsed.artifactRef}`;
    const record = { ...parsed, uploadedById: actor.userId, uploadedAt: new Date().toISOString() };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: DOC_EVIDENCE_GROUP },
      update: { value: JSON.stringify(record) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_EVIDENCE_ARTIFACT_STORED',
        entityType: 'evidence_artifact',
        entityId: parsed.artifactRef,
        newValue: JSON.stringify({ mimeType: parsed.mimeType, sizeBytes: parsed.sizeBytes, legalHold: parsed.legalHold }),
      },
    });
    return record;
  });
}

export async function createGrievanceCase(
  actor: Actor,
  input: z.input<typeof grievanceTicketSchema>,
) {
  const parsed = grievanceTicketSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_grv:${parsed.ticketRef}`;
    const record = {
      ...parsed,
      status: 'OPEN' as const,
      createdById: actor.userId,
      createdAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: DOC_GRIEVANCE_GROUP },
      update: { value: JSON.stringify(record) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_GRIEVANCE_OPENED',
        entityType: 'grievance',
        entityId: parsed.ticketRef,
        newValue: JSON.stringify(record),
      },
    });
    return record;
  });
}

export async function evaluatePrivacyDeletionRequest(
  actor: Actor,
  customerId: string,
  hasLegalHold = false,
) {
  const cleanId = nidhiReference.parse(customerId);
  const [activeLoans, activeDeposits] = await Promise.all([
    prisma.loan.count({
      where: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        customerId: cleanId,
        status: { notIn: ['closed', 'settled', 'written_off'] },
        deletedAt: null,
      },
    }),
    prisma.nidhiDepositAccount.count({
      where: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        memberProfile: { customerId: cleanId },
        status: { in: ['active', 'pending_approval', 'matured'] },
      },
    }),
  ]);
  const res = evaluatePrivacyDeletionEligibility({
    hasActiveLoans: activeLoans > 0,
    hasActiveDeposits: activeDeposits > 0,
    hasLegalHold,
  });
  if (!res.eligible && res.reason) {
    throw new Error(res.reason);
  }
  return { customerId: cleanId, eligibleForRedaction: true };
}

export async function openSecurityIncident(
  actor: Actor,
  input: z.input<typeof securityIncidentSchema>,
) {
  const parsed = securityIncidentSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    const key = `nidhi_inc:${parsed.incidentRef}`;
    const record = {
      ...parsed,
      status: 'CONTAINED' as const,
      openedById: actor.userId,
      openedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: AUD_INCIDENTS_GROUP },
      update: { value: JSON.stringify(record) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_SECURITY_INCIDENT_LOGGED',
        entityType: 'security_incident',
        entityId: parsed.incidentRef,
        newValue: JSON.stringify({ severity: parsed.severity, ownerUserId: parsed.ownerUserId }),
      },
    });
    return record;
  });
}

export async function runBusinessDateScheduledJob(
  actor: Actor,
  input: { jobName: 'DAILY_ACCRUAL' | 'MATURITY_SCAN' | 'NPA_CLASSIFY'; businessDate: string },
) {
  const dateStr = z.iso.date().parse(input.businessDate);
  return runNidhiLedgerTransaction(async (tx) => {
    const key = `nidhi_job:${input.jobName}:${dateStr}`;
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) {
      return { ...(JSON.parse(existing.value) as Record<string, unknown>), replayed: true };
    }
    const run = {
      jobName: input.jobName,
      businessDate: dateStr,
      status: 'COMPLETED' as const,
      executedById: actor.userId,
      executedAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(run), group: PLT_JOBS_GROUP },
    });
    return { ...run, replayed: false };
  });
}

export async function recordBackupRestoreDrill(
  actor: Actor,
  input: { drillRef: string; rpoMinutes: number; rtoMinutes: number; ledgerChecksum: string },
) {
  const cleanHash = nidhiEvidenceHash.parse(input.ledgerChecksum);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_drill:${input.drillRef}`;
    const drill = {
      drillRef: input.drillRef,
      rpoMinutes: input.rpoMinutes,
      rtoMinutes: input.rtoMinutes,
      ledgerChecksum: cleanHash,
      verifiedById: actor.userId,
      verifiedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(drill), group: PLT_DRILLS_GROUP },
      update: { value: JSON.stringify(drill) },
    });
    return drill;
  });
}

export async function runOpeningBalanceDryRunImport(
  actor: Actor,
  rows: Array<z.input<typeof openingBalanceRowSchema>>,
) {
  const parsedRows = z.array(openingBalanceRowSchema).min(1).parse(rows);
  const summary = validateOpeningBalanceDryRun(parsedRows);
  await prisma.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'NIDHI_OPENING_BALANCE_DRY_RUN',
      entityType: 'opening_balance_import',
      entityId: summary.dryRunHash.slice(0, 24),
      newValue: JSON.stringify(summary),
    },
  });
  return summary;
}

export async function evaluateAccessReviewAndBundle(actor: Actor) {
  const [users, logs] = await Promise.all([
    prisma.user.findMany({
      where: { tenantId: actor.tenantId, deletedAt: null },
      select: { id: true, username: true, role: true, status: true, branchId: true },
    }),
    prisma.auditLog.findMany({
      where: { tenantId: actor.tenantId },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, action: true, entityType: true, createdAt: true },
    }),
  ]);
  const manifestHash = createHash('sha256').update(JSON.stringify({ users, logs })).digest('hex');
  return {
    usersReviewed: users.length,
    auditEventsSampled: logs.length,
    manifestHash,
    generatedAt: new Date().toISOString(),
  };
}

export { evaluateBranchEligibility };
