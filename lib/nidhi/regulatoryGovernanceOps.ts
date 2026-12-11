import { createHash } from 'node:crypto';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiEvidenceHash, nidhiReference } from './approvalIntent';
import { NIDHI_COMPLIANCE_EXCEPTIONS_GROUP } from './complianceHolds';
import { getNidhiEdition, getNidhiHostedProfile } from './edition';
import {
  prepareEncryptedEvidence,
  purgeEncryptedEvidenceIfAllowed,
  readEncryptedEvidence,
  scanAndQuarantineEvidence,
  storeEncryptedEvidenceInTx,
} from './evidenceStorage';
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
const anyRef = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/);
const REG_FILINGS_GROUP = 'nidhi_statutory_filings';
const DOC_TEMPLATES_GROUP = 'nidhi_document_templates';
const DOC_EVIDENCE_GROUP = 'nidhi_evidence_artifacts';
const DOC_GRIEVANCE_GROUP = 'nidhi_grievance_tickets';
const AUD_INCIDENTS_GROUP = 'nidhi_security_incidents';
export { runBusinessDateScheduledJob } from "./scheduledJobs";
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
    const existing = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (existing) {
      const prior = statutoryFilingSchema.extend({
        recordedById: z.string(),
        recordedAt: z.iso.datetime(),
        sourceEvidenceHash: nidhiEvidenceHash.optional(),
        recordingMethod: z.literal('MANUAL_ACKNOWLEDGMENT').optional(),
      }).parse(JSON.parse(existing.value));
      if (existing.group === REG_FILINGS_GROUP && prior.recordedById === actor.userId &&
          Object.entries(parsed).every(([field, value]) => prior[field as keyof typeof parsed] === value) &&
          prior.statutoryInputId === parsed.statutoryInputId) return prior;
      throw new Error('NIDHI_STATUTORY_FILING_CONFLICT');
    }
    const source = parsed.statutoryInputId ? await tx.nidhiStatutoryInput.findFirst({
      where: {
        id: parsed.statutoryInputId, tenantId: actor.tenantId, appType: actor.appType,
        approvedAt: { not: null },
      },
      select: { evidenceHash: true },
    }) : null;
    if (parsed.statutoryInputId && !source) throw new Error('NIDHI_STATUTORY_INPUT_NOT_FOUND');
    const payload = {
      ...parsed,
      ...(source && { sourceEvidenceHash: source.evidenceHash }),
      recordingMethod: 'MANUAL_ACKNOWLEDGMENT' as const,
      recordedById: actor.userId,
      recordedAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(payload), group: REG_FILINGS_GROUP },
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
    const owner = await tx.user.findFirst({
      where: {
        id: parsed.ownerUserId, tenantId: actor.tenantId, appType: actor.appType,
        status: 'active', deletedAt: null,
        OR: [{ branchId: actor.branchId }, { superadminBranches: { some: { id: actor.branchId, tenantId: actor.tenantId } } }],
      },
      select: { id: true },
    });
    if (!owner) throw new Error('NIDHI_COMPLIANCE_EXCEPTION_OWNER_NOT_FOUND');

    const record = {
      ...parsed,
      appType: actor.appType,
      branchId: actor.branchId,
      status: 'OPEN' as const,
      blocksNewRegulatedActions: parsed.severity === 'CRITICAL',
      createdById: actor.userId,
      createdAt: new Date().toISOString(),
    };
    await tx.appSetting.create({
      data: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: NIDHI_COMPLIANCE_EXCEPTIONS_GROUP },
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
  const cleanCode = complianceExceptionSchema.shape.exceptionCode.parse(input.exceptionCode);
  const cleanHash = nidhiEvidenceHash.parse(input.evidenceHash);
  const cleanNote = z.string().trim().min(5).max(500).parse(input.resolutionNote);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_exc:${cleanCode}`;
    const row = await tx.appSetting.findUnique({
      where: {
        tenantId_key: { tenantId: actor.tenantId, key },
        group: NIDHI_COMPLIANCE_EXCEPTIONS_GROUP,
      },
    });
    if (!row) throw new Error('NIDHI_COMPLIANCE_EXCEPTION_NOT_FOUND');
    const prev = z.object({
      appType: z.string().optional(),
      branchId: z.string().optional(),
      createdById: z.string(),
      status: z.enum(['OPEN', 'RESOLVED']),
      resolvedById: z.string().optional(),
      resolutionEvidenceHash: z.string().optional(),
      resolutionNote: z.string().optional(),
    }).passthrough().parse(JSON.parse(row.value));
    if ((prev.appType && prev.appType !== actor.appType) || (prev.branchId && prev.branchId !== actor.branchId)) {
      throw new Error('NIDHI_COMPLIANCE_EXCEPTION_NOT_FOUND');
    }
    if (prev.createdById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }
    if (prev.status === 'RESOLVED') {
      if (prev.resolvedById === actor.userId && prev.resolutionEvidenceHash === cleanHash && prev.resolutionNote === cleanNote) {
        return prev;
      }
      throw new Error('NIDHI_COMPLIANCE_EXCEPTION_RESOLUTION_CONFLICT');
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
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_COMPLIANCE_EXCEPTION_RESOLVED',
        entityType: 'compliance_exception',
        entityId: cleanCode,
        oldValue: JSON.stringify({ status: prev.status }),
        newValue: JSON.stringify({ status: updated.status, evidenceHash: cleanHash }),
      },
    });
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
      status: 'REPORTED_UNVERIFIED' as const,
      reportedById: actor.userId,
      reportedAt: new Date().toISOString(),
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

export async function uploadScopedEvidenceArtifact(
  actor: Actor,
  input: { artifactRef: string; entityType: string; entityId: string; revision: string; legalHold?: boolean },
  content: Buffer,
  mimeType: string,
) {
  const cleanRef = anyRef.parse(input.artifactRef);
  const cleanEntityType = z.string().trim().min(2).max(64).parse(input.entityType);
  const cleanEntityId = anyRef.parse(input.entityId);
  const cleanRev = z.string().trim().min(1).max(64).parse(input.revision);
  const legalHold = Boolean(input.legalHold);
  await scanAndQuarantineEvidence(
    { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, category: 'DOCUMENT', subjectRef: cleanRef },
    actor.userId,
    content,
    mimeType,
  );
  const prepared = prepareEncryptedEvidence(content, mimeType);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await storeEncryptedEvidenceInTx(
      tx,
      {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        category: 'DOCUMENT',
        subjectRef: cleanRef,
        revision: cleanRev,
      },
      actor.userId,
      prepared,
      legalHold,
    );
    const key = `nidhi_ev:${cleanRef}`;
    const record = {
      artifactRef: cleanRef,
      entityType: cleanEntityType,
      entityId: cleanEntityId,
      revision: cleanRev,
      mimeType: prepared.mimeType,
      sizeBytes: prepared.sizeBytes,
      checksumSha256: prepared.checksumSha256,
      legalHold,
      branchId: actor.branchId,
      appType: actor.appType,
      uploadedById: actor.userId,
      uploadedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: DOC_EVIDENCE_GROUP },
      update: { value: JSON.stringify(record) },
    });
    return record;
  });
}

export function readScopedEvidenceArtifact(actor: Actor, artifactRef: string, revision: string) {
  return readEncryptedEvidence(actor, 'DOCUMENT', artifactRef, revision);
}

export async function updateGrievanceCase(
  actor: Actor,
  input: {
    ticketRef: string;
    status: 'ACKNOWLEDGED' | 'ESCALATED' | 'RESOLVED' | 'CLOSED';
    note: string;
    evidenceRevision?: string;
    evidenceContent?: Buffer;
    evidenceMimeType?: string;
  },
) {
  const cleanRef = anyRef.parse(input.ticketRef);
  const cleanNote = z.string().trim().min(5).max(500).parse(input.note);
  const prepared = input.evidenceContent && input.evidenceMimeType
    ? prepareEncryptedEvidence(input.evidenceContent, input.evidenceMimeType)
    : null;

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, input.status === 'CLOSED' || input.status === 'RESOLVED' ? 'check' : 'make');
    const key = `nidhi_grv:${cleanRef}`;
    const row = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
    });
    if (!row) throw new Error('NIDHI_GRIEVANCE_NOT_FOUND');
    const prev = JSON.parse(row.value) as {
      ticketRef: string;
      status: string;
      createdById: string;
      branchId?: string;
    };
    if (prev.branchId && prev.branchId !== actor.branchId) {
      throw new Error('NIDHI_GRIEVANCE_NOT_FOUND');
    }
    if ((input.status === 'RESOLVED' || input.status === 'CLOSED') && prev.createdById === actor.userId) {
      throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    }
    let evidenceDigest: string | undefined;
    if (prepared) {
      const rev = input.evidenceRevision ?? input.status.toLowerCase();
      await storeEncryptedEvidenceInTx(
        tx,
        {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: actor.branchId,
          category: 'GRIEVANCE',
          subjectRef: cleanRef,
          revision: rev,
        },
        actor.userId,
        prepared,
      );
      evidenceDigest = prepared.checksumSha256;
    }
    const updated = {
      ...prev,
      branchId: prev.branchId ?? actor.branchId,
      status: input.status,
      resolutionNote: cleanNote,
      ...(evidenceDigest ? { evidenceChecksumSha256: evidenceDigest } : {}),
      updatedById: actor.userId,
      updatedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(updated) } });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: `NIDHI_GRIEVANCE_${input.status}`,
        entityType: 'grievance',
        entityId: cleanRef,
        oldValue: JSON.stringify({ status: prev.status }),
        newValue: JSON.stringify({ status: input.status, note: cleanNote, evidenceDigest }),
      },
    });
    return updated;
  });
}

export function readGrievanceEvidence(actor: Actor, ticketRef: string, revision: string) {
  return readEncryptedEvidence(actor, 'GRIEVANCE', ticketRef, revision);
}

export async function renderApprovedDocumentTemplate(
  actor: Actor,
  input: { templateCode: string; version: number; variables: Record<string, string> },
) {
  const cleanCode = z.string().trim().min(2).max(64).parse(input.templateCode);
  const key = `nidhi_tpl:${cleanCode}:v${input.version}`;
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: actor.tenantId, key } },
  });
  if (!row) throw new Error('NIDHI_TEMPLATE_NOT_FOUND');
  const tpl = JSON.parse(row.value) as {
    templateCode: string;
    version: number;
    status: string;
    bodyTemplate: string;
    disclosuresIncluded?: boolean;
    mandatoryDisclosure?: string;
  };
  if (tpl.status !== 'APPROVED') throw new Error('NIDHI_TEMPLATE_NOT_APPROVED');
  const disclosure = tpl.mandatoryDisclosure ?? (tpl.disclosuresIncluded ? 'Statutory Nidhi disclosures included' : '');
  if (!disclosure) throw new Error('NIDHI_MANDATORY_DISCLOSURES_REQUIRED');

  let rendered = tpl.bodyTemplate;
  for (const [k, v] of Object.entries(input.variables)) {
    rendered = rendered.replaceAll(`{{${k}}}`, v);
  }
  const watermark = getNidhiHostedProfile() ? '[SANDBOX DEMO — NOT VALID FOR LIVE EXECUTION]\n' : '';
  const output = `${watermark}${rendered}\n\nDisclosure: ${disclosure}`;
  const contentHash = createHash('sha256').update(output).digest('hex');

  await prisma.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'NIDHI_DOCUMENT_GENERATED',
      entityType: 'document_template',
      entityId: `${cleanCode}:v${input.version}`,
      newValue: JSON.stringify({ branchId: actor.branchId, contentHash }),
    },
  });

  return { templateCode: cleanCode, version: input.version, output, contentHash, watermarked: Boolean(watermark) };
}

export async function manageMemberConsent(
  actor: Actor,
  input: { customerId: string; channel: 'SMS' | 'EMAIL' | 'WHATSAPP'; granted: boolean; purpose: string },
) {
  const cleanId = nidhiReference.parse(input.customerId);
  const key = `nidhi_consent:${cleanId}:${input.channel}`;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const record = {
      customerId: cleanId,
      branchId: actor.branchId,
      channel: input.channel,
      granted: input.granted,
      purpose: z.string().trim().min(3).max(200).parse(input.purpose),
      updatedById: actor.userId,
      updatedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: 'nidhi_member_consents' },
      update: { value: JSON.stringify(record) },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_CONSENT_UPDATED',
        entityType: 'member_consent',
        entityId: cleanId,
        newValue: JSON.stringify(record),
      },
    });
    return record;
  });
}

export async function queueDocumentReminder(
  actor: Actor,
  input: { reminderRef: string; customerId: string; channel: 'SMS' | 'EMAIL' | 'WHATSAPP'; templateCode: string; version: number; message: string },
) {
  const cleanRef = anyRef.parse(input.reminderRef);
  const cleanCustomerId = nidhiReference.parse(input.customerId);
  const consentRow = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_consent:${cleanCustomerId}:${input.channel}` } },
  });
  const consent = consentRow ? (JSON.parse(consentRow.value) as { granted: boolean }) : { granted: false };
  if (!consent.granted) {
    throw new Error('NIDHI_CONSENT_REQUIRED');
  }
  const tplRow = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_tpl:${input.templateCode}:v${input.version}` } },
  });
  if (!tplRow || (JSON.parse(tplRow.value) as { status: string }).status !== 'APPROVED') {
    throw new Error('NIDHI_TEMPLATE_NOT_APPROVED');
  }
  const sandbox = getNidhiEdition()?.environment === 'sandbox';
  const record = {
    reminderRef: cleanRef,
    customerId: cleanCustomerId,
    branchId: actor.branchId,
    channel: input.channel,
    templateCode: input.templateCode,
    version: input.version,
    status: sandbox ? ('SUPPRESSED_SANDBOX' as const) : ('QUEUED' as const),
    queuedById: actor.userId,
    queuedAt: new Date().toISOString(),
  };
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_rem:${cleanRef}` } },
    create: { tenantId: actor.tenantId, key: `nidhi_rem:${cleanRef}`, value: JSON.stringify(record), group: 'nidhi_doc_reminders' },
    update: { value: JSON.stringify(record) },
  });
  await prisma.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'NIDHI_REMINDER_OUTBOX_RECORDED',
      entityType: 'document_reminder',
      entityId: cleanRef,
      newValue: JSON.stringify(record),
    },
  });
  return record;
}

export async function queryNidhiAuditExplorer(
  actor: Actor,
  filter: { entityType?: string; action?: string; entityId?: string; correlationId?: string; limit?: number } = {},
) {
  const take = Math.min(Math.max(filter.limit ?? 50, 1), 200);
  const rows = await prisma.auditLog.findMany({
    where: {
      tenantId: actor.tenantId,
      ...(filter.entityType ? { entityType: filter.entityType } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.entityId ? { entityId: filter.entityId } : {}),
      ...(filter.correlationId ? { newValue: { contains: filter.correlationId } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take,
    select: {
      id: true,
      userId: true,
      action: true,
      entityType: true,
      entityId: true,
      oldValue: true,
      newValue: true,
      createdAt: true,
    },
  });
  return {
    branchId: actor.branchId,
    count: rows.length,
    rows,
  };
}

export async function exportScopedAuditBundle(
  actor: Actor,
  filter: { entityType?: string; action?: string; limit?: number } = {},
) {
  const result = await queryNidhiAuditExplorer(actor, filter);
  const header = 'id,createdAt,userId,action,entityType,entityId';
  const lines = result.rows.map((r) =>
    [r.id, r.createdAt.toISOString(), r.userId ?? '', r.action, r.entityType, r.entityId ?? '']
      .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
      .join(','),
  );
  const watermark = getNidhiHostedProfile() ? '# DEMO SANDBOX AUDIT EXPORT\n' : '';
  const csv = `${watermark}${header}\n${lines.join('\n')}`;
  const manifestHash = createHash('sha256').update(csv).digest('hex');
  await prisma.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'NIDHI_AUDIT_BUNDLE_EXPORTED',
      entityType: 'audit_export',
      entityId: manifestHash.slice(0, 24),
      newValue: JSON.stringify({ branchId: actor.branchId, count: result.count, manifestHash }),
    },
  });
  return { csv, manifestHash, count: result.count };
}

export async function proposeAccessReview(
  actor: Actor,
  input: { reviewRef: string; notes: string },
) {
  const cleanRef = anyRef.parse(input.reviewRef);
  const users = await prisma.user.findMany({
    where: { tenantId: actor.tenantId, appType: actor.appType, deletedAt: null },
    select: { id: true, username: true, role: true, status: true, branchId: true },
  });
  const record = {
    reviewRef: cleanRef,
    branchId: actor.branchId,
    status: 'PENDING_COMPLETION' as const,
    usersReviewed: users.length,
    inactiveUsers: users.filter((u) => u.status !== 'active').map((u) => u.id),
    notes: z.string().trim().min(3).max(300).parse(input.notes),
    proposedById: actor.userId,
    proposedAt: new Date().toISOString(),
  };
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_acc_rev:${cleanRef}` } },
    create: { tenantId: actor.tenantId, key: `nidhi_acc_rev:${cleanRef}`, value: JSON.stringify(record), group: 'nidhi_access_reviews' },
    update: { value: JSON.stringify(record) },
  });
  return record;
}

export async function completeAccessReview(
  actor: Actor,
  reviewRef: string,
  decisionNote: string,
) {
  const cleanRef = anyRef.parse(reviewRef);
  const cleanNote = z.string().trim().min(3).max(300).parse(decisionNote);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_acc_rev:${cleanRef}`;
    const row = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId: actor.tenantId, key } } });
    if (!row) throw new Error('NIDHI_ACCESS_REVIEW_NOT_FOUND');
    const prev = JSON.parse(row.value) as { proposedById: string; status: string };
    if (prev.proposedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    const completed = {
      ...prev,
      status: 'COMPLETED' as const,
      decisionNote: cleanNote,
      completedById: actor.userId,
      completedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(completed) } });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_ACCESS_REVIEW_COMPLETED',
        entityType: 'access_review',
        entityId: cleanRef,
        newValue: JSON.stringify(completed),
      },
    });
    return completed;
  });
}

export async function executePrivacyRedaction(
  actor: Actor,
  customerId: string,
  hasLegalHold = false,
) {
  const eligibility = await evaluatePrivacyDeletionRequest(actor, customerId, hasLegalHold);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const heldEvidence = await tx.nidhiEncryptedEvidence.findFirst({
      where: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        subjectRef: eligibility.customerId,
        legalHold: true,
      },
      select: { id: true },
    });
    if (heldEvidence) throw new Error('NIDHI_PRIVACY_LEGAL_HOLD');

    await tx.customer.updateMany({
      where: { id: eligibility.customerId, tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId },
      data: {
        name: `REDACTED-${eligibility.customerId.slice(0, 8)}`,
        phone: '0000000000',
        email: null,
        address: 'REDACTED',
        aadharNumber: null,
        pan: null,
      },
    });
    const evidences = await tx.nidhiEncryptedEvidence.findMany({
      where: { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId, subjectRef: eligibility.customerId },
      select: { category: true, revision: true },
    });
    for (const ev of evidences) {
      await purgeEncryptedEvidenceIfAllowed(
        tx,
        {
          tenantId: actor.tenantId,
          appType: actor.appType,
          branchId: actor.branchId,
          category: ev.category as 'KYC' | 'COLLATERAL' | 'DOCUMENT' | 'GRIEVANCE',
          subjectRef: eligibility.customerId,
          revision: ev.revision,
        },
        actor.userId,
      );
    }
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_PRIVACY_REDACTED',
        entityType: 'customer',
        entityId: eligibility.customerId,
        newValue: JSON.stringify({ branchId: actor.branchId, purgedEvidenceCount: evidences.length }),
      },
    });
    return { customerId: eligibility.customerId, redacted: true, purgedEvidenceCount: evidences.length };
  });
}

export async function resolveSecurityIncident(
  actor: Actor,
  input: { incidentRef: string; containmentAction: string; resolutionNote: string; evidenceHash: string },
) {
  const cleanRef = anyRef.parse(input.incidentRef);
  const cleanHash = nidhiEvidenceHash.parse(input.evidenceHash);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_inc:${cleanRef}`;
    const row = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId: actor.tenantId, key } } });
    if (!row) throw new Error('NIDHI_INCIDENT_NOT_FOUND');
    const prev = JSON.parse(row.value) as { openedById: string; status: string };
    if (prev.openedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    const resolved = {
      ...prev,
      status: 'RESOLVED' as const,
      containmentAction: z.string().trim().min(3).max(300).parse(input.containmentAction),
      resolutionNote: z.string().trim().min(5).max(500).parse(input.resolutionNote),
      resolutionEvidenceHash: cleanHash,
      resolvedById: actor.userId,
      resolvedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(resolved) } });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_SECURITY_INCIDENT_RESOLVED',
        entityType: 'security_incident',
        entityId: cleanRef,
        newValue: JSON.stringify(resolved),
      },
    });
    return resolved;
  });
}

export async function proposeRegulatoryCatalogue(
  actor: Actor,
  input: { versionCode: string; rulesCount: number; sourceCitation: string; evidenceHash: string },
) {
  const cleanCode = anyRef.parse(input.versionCode);
  const cleanHash = nidhiEvidenceHash.parse(input.evidenceHash);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const key = `nidhi_reg_cat:${cleanCode}`;
    const record = {
      versionCode: cleanCode,
      rulesCount: z.number().int().positive().parse(input.rulesCount),
      sourceCitation: z.string().trim().min(3).max(200).parse(input.sourceCitation),
      evidenceHash: cleanHash,
      status: 'PENDING_APPROVAL' as const,
      proposedById: actor.userId,
      proposedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key } },
      create: { tenantId: actor.tenantId, key, value: JSON.stringify(record), group: 'nidhi_reg_catalogue' },
      update: { value: JSON.stringify(record) },
    });
    return record;
  });
}

export async function approveRegulatoryCatalogue(actor: Actor, versionCode: string, expectedHash: string) {
  const cleanCode = anyRef.parse(versionCode);
  const cleanHash = nidhiEvidenceHash.parse(expectedHash);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const key = `nidhi_reg_cat:${cleanCode}`;
    const row = await tx.appSetting.findUnique({ where: { tenantId_key: { tenantId: actor.tenantId, key } } });
    if (!row) throw new Error('NIDHI_REG_CATALOGUE_NOT_FOUND');
    const prev = JSON.parse(row.value) as { proposedById: string; evidenceHash: string };
    if (prev.proposedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (prev.evidenceHash !== cleanHash) throw new Error('NIDHI_REG_CATALOGUE_HASH_MISMATCH');
    const approved = {
      ...prev,
      status: 'APPROVED' as const,
      approvedById: actor.userId,
      approvedAt: new Date().toISOString(),
    };
    await tx.appSetting.update({ where: { id: row.id }, data: { value: JSON.stringify(approved) } });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'NIDHI_REG_CATALOGUE_APPROVED',
        entityType: 'regulatory_catalogue',
        entityId: cleanCode,
        newValue: JSON.stringify(approved),
      },
    });
    return approved;
  });
}

export async function getNidhiStatutoryFilingCalendar(actor: Actor, asOfIso: string) {
  const filings = await prisma.appSetting.findMany({
    where: { tenantId: actor.tenantId, group: REG_FILINGS_GROUP },
  });
  const parsedFilings = filings.map(
    (f) => JSON.parse(f.value) as { formCode: string; periodRef: string; srnNumber: string; filedDate: string },
  );
  const filedByForm = new Map<string, (typeof parsedFilings)[number]>();
  for (const item of parsedFilings) {
    if (!filedByForm.has(item.formCode)) filedByForm.set(item.formCode, item);
  }
  const schedule = [
    { formCode: 'NDH-1', periodRef: 'FY2026-27', dueDate: '2026-06-29' },
    { formCode: 'NDH-2', periodRef: 'FY2026-27', dueDate: '2026-09-30' },
    { formCode: 'NDH-3', periodRef: '2026-H1', dueDate: '2026-10-30' },
    { formCode: 'NDH-4', periodRef: 'FY2026-27', dueDate: '2026-12-31' },
  ];
  return schedule.map((item) => {
    const filed = parsedFilings.find((f) => f.formCode === item.formCode && f.periodRef === item.periodRef) ??
      filedByForm.get(item.formCode);
    return {
      ...item,
      status: filed ? 'FILED' : item.dueDate < asOfIso ? 'OVERDUE' : 'UPCOMING',
      srnNumber: filed?.srnNumber ?? null,
      filedDate: filed?.filedDate ?? null,
    };
  });
}
