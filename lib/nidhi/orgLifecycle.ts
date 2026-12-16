import { Prisma } from '@prisma/client';
import { z } from 'zod';
import {
  lockSandboxLedger,
  postNidhiSandboxEventInTx,
  runNidhiLedgerTransaction,
} from '@/lib/accounting/nidhiLedger';
import { reconcileNidhiBranchPair } from '@/lib/accounting/nidhiLedgerControls';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import prisma from '@/lib/db';
import { nidhiEvidenceHash, nidhiMoney, nidhiReference } from './approvalIntent';
import {
  NIDHI_BRANCH_AUTHORITY_APPROVAL, NIDHI_BRANCH_LIMITS_PREFIX, readBranchAuthorityReview, readNidhiBranchLimitVersions,
} from './branchAuthority';
import { getNidhiEdition, isNidhiSandboxRuntimeAllowed, isNidhiStaffScope, NIDHI_APP_TYPE } from './edition';
import {
  type ApprovalRuleVersion,
  type BranchLimitVersion,
  type CompanyOperatingStatus,
  companyLegalRevisionSchema,
  evaluateApprovalRuleVersion,
  evaluateBranchActivationEligibility,
} from './orgGovernance';
import type { NidhiPolicyActor } from './policyStore';

type Actor = NidhiPolicyActor;

const OPERATING_STATUS_KEY = 'nidhi_company_operating_status';
const COMPANY_PROFILE_KEY = 'nidhi_company_profile';
const COMPANY_REVISIONS_KEY = 'nidhi_company_profile_revisions';
const LEGAL_REV_DRAFT_PREFIX = 'nidhi_legal_rev_draft:';
const OP_STATUS_DRAFT_PREFIX = 'nidhi_op_status_draft:';
const BRANCH_META_PREFIX = 'nidhi_branch_meta:';
const BRANCH_LIMITS_PREFIX = NIDHI_BRANCH_LIMITS_PREFIX;
const BRANCH_CLOSURE_PREFIX = 'nidhi_branch_closure:';

function assertOrgActor(actor: Actor) {
  const edition = getNidhiEdition();
  if (!edition || !isNidhiSandboxRuntimeAllowed() || !isNidhiStaffScope(edition, actor)) {
    throw new Error('NIDHI_STAFF_ADMIN_FORBIDDEN');
  }
  return edition;
}

export async function getCompanyOperatingStatus(tenantId: string): Promise<{
  status: CompanyOperatingStatus;
  effectiveDate: string | null;
  evidenceHash: string | null;
}> {
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: OPERATING_STATUS_KEY } },
    select: { value: true },
  });
  if (!row?.value) return { status: 'SANDBOX', effectiveDate: null, evidenceHash: null };
  try {
    const parsed = JSON.parse(row.value) as Partial<{
      status: CompanyOperatingStatus;
      effectiveDate: string | null;
      evidenceHash: string | null;
    }>;
    return {
      status: parsed.status ?? 'SANDBOX',
      effectiveDate: parsed.effectiveDate ?? null,
      evidenceHash: parsed.evidenceHash ?? null,
    };
  } catch {
    return { status: 'SANDBOX', effectiveDate: null, evidenceHash: null };
  }
}

export async function proposeCompanyLegalRevision(
  actor: Actor,
  input: z.input<typeof companyLegalRevisionSchema>,
) {
  const edition = assertOrgActor(actor);
  const parsed = companyLegalRevisionSchema.parse(input);
  const regNorm = parsed.registrationNumber.trim().toLowerCase();

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    // Enforce deployment-wide unique legal registration number across active tenants
    const otherProfiles = await tx.appSetting.findMany({
      where: { key: COMPANY_PROFILE_KEY, NOT: { tenantId: edition.tenantId } },
      select: { value: true },
    });
    for (const row of otherProfiles) {
      try {
        const other = JSON.parse(row.value) as { registrationNumber?: string };
        if (other.registrationNumber?.trim().toLowerCase() === regNorm) {
          throw new Error('NIDHI_REG_NUMBER_DUPLICATE');
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'NIDHI_REG_NUMBER_DUPLICATE') throw err;
      }
    }

    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: 'nidhi_company_legal_rev',
        entityId: edition.tenantId,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: `${parsed.legalName} (${parsed.registrationNumber}) [ev:${parsed.evidenceHash.slice(0, 12)}]`,
      },
    });
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key: `${LEGAL_REV_DRAFT_PREFIX}${approval.id}`,
        value: JSON.stringify(parsed),
        group: 'nidhi_company',
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_company_legal_revision_proposed',
        entityType: 'tenant',
        entityId: edition.tenantId,
        newValue: JSON.stringify({ approvalId: approval.id, ...parsed }),
      },
    });
    return { approvalId: approval.id, status: approval.status };
  });
}

export async function approveCompanyLegalRevision(actor: Actor, approvalId: string) {
  const edition = assertOrgActor(actor);
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: 'nidhi_company_legal_rev',
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const draftRow = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${LEGAL_REV_DRAFT_PREFIX}${id}` } },
      select: { value: true },
    });
    if (!draftRow?.value) throw new Error('NIDHI_COMPANY_REVISION_NOT_FOUND');
    const draft = companyLegalRevisionSchema.parse(JSON.parse(draftRow.value));

    const [currentRow, revRow] = await Promise.all([
      tx.appSetting.findUnique({
        where: { tenantId_key: { tenantId: actor.tenantId, key: COMPANY_PROFILE_KEY } },
        select: { value: true },
      }),
      tx.appSetting.findUnique({
        where: { tenantId_key: { tenantId: actor.tenantId, key: COMPANY_REVISIONS_KEY } },
        select: { value: true },
      }),
    ]);

    const history: unknown[] = revRow?.value ? (JSON.parse(revRow.value) as unknown[]) : [];
    if (currentRow?.value) {
      history.unshift({
        supersededAt: new Date().toISOString(),
        previous: JSON.parse(currentRow.value),
        approvedById: actor.userId,
        approvalId: id,
      });
    }

    const nextProfile = {
      ...(currentRow?.value ? (JSON.parse(currentRow.value) as Record<string, unknown>) : {}),
      legalName: draft.legalName,
      registrationNumber: draft.registrationNumber,
      incorporationDate: draft.incorporationDate,
      address: draft.address,
      supportEmail: draft.supportEmail ?? '',
      supportPhone: draft.supportPhone ?? '',
      timezone: draft.timezone ?? 'Asia/Kolkata',
      fiscalYearStartMonth: draft.fiscalYearStartMonth ?? 4,
      evidenceHash: draft.evidenceHash,
      approvedAt: new Date().toISOString(),
      approvedById: actor.userId,
    };

    await tx.tenant.update({ where: { id: edition.tenantId }, data: { name: draft.legalName } });
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: COMPANY_PROFILE_KEY } },
      update: { value: JSON.stringify(nextProfile), group: 'nidhi_company' },
      create: { tenantId: actor.tenantId, key: COMPANY_PROFILE_KEY, value: JSON.stringify(nextProfile), group: 'nidhi_company' },
    });
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: COMPANY_REVISIONS_KEY } },
      update: { value: JSON.stringify(history.slice(0, 25)), group: 'nidhi_company' },
      create: { tenantId: actor.tenantId, key: COMPANY_REVISIONS_KEY, value: JSON.stringify(history.slice(0, 25)), group: 'nidhi_company' },
    });
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_company_legal_revision_approved',
        entityType: 'tenant',
        entityId: edition.tenantId,
        oldValue: currentRow?.value ?? null,
        newValue: JSON.stringify(nextProfile),
      },
    });
    return { approved: true, legalName: draft.legalName, revisionCount: history.length };
  });
}

export async function proposeOperatingStatusChange(
  actor: Actor,
  input: {
    nextStatus: CompanyOperatingStatus;
    effectiveDate: string;
    evidenceHash: string;
    reason: string;
  },
) {
  assertOrgActor(actor);
  const parsed = z.object({
    nextStatus: z.enum(['DRAFT', 'SANDBOX', 'ACTIVE_SANDBOX_SIM', 'SUSPENDED', 'RESTRICTED_SERVICING_ONLY']),
    effectiveDate: z.iso.date(),
    evidenceHash: nidhiEvidenceHash,
    reason: z.string().trim().min(3).max(300),
  }).parse(input);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    if (parsed.nextStatus === 'ACTIVE_SANDBOX_SIM') {
      const effDt = new Date(`${parsed.effectiveDate}T00:00:00.000Z`);
      const [approvedLegal, approvedApp, approvedStat] = await Promise.all([
        tx.nidhiCompanyLegalRevision.findFirst({
          where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, status: 'APPROVED', approvedAt: { not: null } },
          select: { id: true },
        }),
        tx.nidhiCompanyApplicabilityProfile.findFirst({
          where: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            approvedAt: { not: null },
            declarationStatus: 'DECLARED',
            effectiveFrom: { lte: effDt },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: effDt } }],
          },
          select: { id: true },
        }),
        tx.nidhiStatutoryInput.findFirst({
          where: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            approvedAt: { not: null },
            effectiveFrom: { lte: effDt },
            effectiveTo: { gt: effDt },
          },
          select: { id: true },
        }),
      ]);
      if (!approvedLegal || !approvedApp || !approvedStat) {
        throw new Error('NIDHI_OPERATING_ACTIVATION_PREREQUISITES_UNRESOLVED');
      }
    }
    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: 'nidhi_operating_status',
        entityId: actor.tenantId,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: `${parsed.nextStatus} effective ${parsed.effectiveDate}: ${parsed.reason}`,
      },
    });
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key: `${OP_STATUS_DRAFT_PREFIX}${approval.id}`,
        value: JSON.stringify(parsed),
        group: 'nidhi_company',
      },
    });
    return { approvalId: approval.id, status: approval.status };
  });
}

export async function approveOperatingStatusChange(actor: Actor, approvalId: string) {
  assertOrgActor(actor);
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: 'nidhi_operating_status',
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const draftRow = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${OP_STATUS_DRAFT_PREFIX}${id}` } },
      select: { value: true },
    });
    if (!draftRow?.value) throw new Error('NIDHI_OPERATING_STATUS_NOT_FOUND');
    const draft = JSON.parse(draftRow.value) as {
      nextStatus: CompanyOperatingStatus;
      effectiveDate: string;
      evidenceHash: string;
      reason: string;
    };

    if (draft.nextStatus === 'ACTIVE_SANDBOX_SIM') {
      const effDt = new Date(`${draft.effectiveDate}T00:00:00.000Z`);
      const [approvedLegal, approvedApp, approvedStat] = await Promise.all([
        tx.nidhiCompanyLegalRevision.findFirst({
          where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, status: 'APPROVED', approvedAt: { not: null } },
          select: { id: true },
        }),
        tx.nidhiCompanyApplicabilityProfile.findFirst({
          where: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            approvedAt: { not: null },
            declarationStatus: 'DECLARED',
            effectiveFrom: { lte: effDt },
            OR: [{ effectiveTo: null }, { effectiveTo: { gt: effDt } }],
          },
          select: { id: true },
        }),
        tx.nidhiStatutoryInput.findFirst({
          where: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            approvedAt: { not: null },
            effectiveFrom: { lte: effDt },
            effectiveTo: { gt: effDt },
          },
          select: { id: true },
        }),
      ]);
      if (!approvedLegal || !approvedApp || !approvedStat) {
        throw new Error('NIDHI_OPERATING_ACTIVATION_PREREQUISITES_UNRESOLVED');
      }
    }

    const next = {
      status: draft.nextStatus,
      effectiveDate: draft.effectiveDate,
      evidenceHash: draft.evidenceHash,
      approvedById: actor.userId,
      approvedAt: new Date().toISOString(),
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: OPERATING_STATUS_KEY } },
      update: { value: JSON.stringify(next), group: 'nidhi_company' },
      create: { tenantId: actor.tenantId, key: OPERATING_STATUS_KEY, value: JSON.stringify(next), group: 'nidhi_company' },
    });
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_operating_status_approved',
        entityType: 'tenant',
        entityId: actor.tenantId,
        newValue: JSON.stringify(next),
      },
    });
    return next;
  });
}

export async function proposePlannedBranch(
  actor: Actor,
  input: { name: string; code: string; state: string; district: string; address: string; evidenceHash: string },
) {
  assertOrgActor(actor);
  const parsed = z.object({
    name: z.string().trim().min(2).max(80),
    code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,16}$/),
    state: z.string().trim().min(2).max(80),
    district: z.string().trim().min(2).max(80),
    address: z.string().trim().min(5).max(240),
    evidenceHash: nidhiEvidenceHash,
  }).parse(input);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const existing = await tx.branch.findFirst({
      where: { tenantId: actor.tenantId, code: parsed.code.toUpperCase(), deletedAt: null },
      select: { id: true },
    });
    if (existing) throw new Error('NIDHI_BRANCH_CODE_DUPLICATE');

    const created = await tx.branch.create({
      data: {
        tenantId: actor.tenantId,
        name: parsed.name,
        code: parsed.code.toUpperCase(),
        address: parsed.address,
        status: 'planned',
        enabledModules: JSON.stringify([NIDHI_APP_TYPE]),
      },
      select: { id: true, name: true, code: true, status: true },
    });
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${BRANCH_META_PREFIX}${created.id}` } },
      update: {
        value: JSON.stringify({ state: parsed.state, district: parsed.district, address: parsed.address, evidenceHash: parsed.evidenceHash }),
        group: 'nidhi_branch',
      },
      create: {
        tenantId: actor.tenantId,
        key: `${BRANCH_META_PREFIX}${created.id}`,
        value: JSON.stringify({ state: parsed.state, district: parsed.district, address: parsed.address, evidenceHash: parsed.evidenceHash }),
        group: 'nidhi_branch',
      },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_branch_planned',
        entityType: 'branch',
        entityId: created.id,
        newValue: JSON.stringify({ ...created, state: parsed.state, district: parsed.district }),
      },
    });
    return created;
  });
}

export async function activatePlannedBranch(
  actor: Actor,
  branchId: string,
  input: { profitableThreeYears: boolean; filingsCurrent: boolean; hasPermission: boolean; evidenceHash: string },
) {
  assertOrgActor(actor);
  const id = nidhiReference.parse(branchId);
  const op = await getCompanyOperatingStatus(actor.tenantId);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const branch = await tx.branch.findFirst({
      where: { id, tenantId: actor.tenantId, deletedAt: null },
      select: { id: true, name: true, code: true, status: true, address: true },
    });
    if (!branch) throw new Error('NIDHI_BRANCH_NOT_FOUND');
    if (branch.status !== 'planned') throw new Error('NIDHI_BRANCH_STATE_INVALID');

    const metaRow = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${BRANCH_META_PREFIX}${branch.id}` } },
      select: { value: true },
    });
    const meta = metaRow?.value ? (JSON.parse(metaRow.value) as { state?: string; district?: string; address?: string }) : {};
    const check = evaluateBranchActivationEligibility({
      companyOperatingStatus: op.status,
      profitableThreeYears: input.profitableThreeYears,
      filingsCurrent: input.filingsCurrent,
      hasPermission: input.hasPermission,
      state: meta.state ?? '',
      district: meta.district ?? '',
      address: meta.address ?? branch.address ?? '',
      evidenceHash: input.evidenceHash,
    });

    if (!check.eligible) {
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: 'nidhi_branch_activation_denied',
          entityType: 'branch',
          entityId: branch.id,
          newValue: JSON.stringify({ reasons: check.reasons }),
        },
      });
      return { activated: false as const, status: 'planned' as const, reasons: check.reasons };
    }

    const updated = await tx.branch.update({
      where: { id: branch.id },
      data: { status: 'active' },
      select: { id: true, name: true, code: true, status: true },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_branch_activated',
        entityType: 'branch',
        entityId: branch.id,
        newValue: JSON.stringify(updated),
      },
    });
    return { activated: true as const, status: 'active' as const, reasons: [] as string[] };
  });
}

export async function requestBranchClosure(
  actor: Actor,
  branchId: string,
  input: { targetBranchId: string; settlementPlan: string; recoveryPlan: string; evidenceHash: string },
) {
  assertOrgActor(actor);
  const parsed = z.object({
    targetBranchId: nidhiReference,
    settlementPlan: z.string().trim().min(5).max(500),
    recoveryPlan: z.string().trim().min(5).max(500),
    evidenceHash: nidhiEvidenceHash,
  }).parse(input);
  if (branchId === parsed.targetBranchId) throw new Error('NIDHI_BRANCH_CLOSURE_TARGET_INVALID');

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const [closing, target] = await Promise.all([
      tx.branch.findFirst({ where: { id: branchId, tenantId: actor.tenantId, status: 'active', deletedAt: null } }),
      tx.branch.findFirst({ where: { id: parsed.targetBranchId, tenantId: actor.tenantId, status: 'active', deletedAt: null } }),
    ]);
    if (!closing || !target) throw new Error('NIDHI_BRANCH_NOT_FOUND');

    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: closing.id,
        entityType: 'nidhi_branch_closure',
        entityId: closing.id,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: `Close ${closing.code ?? closing.id} -> ${target.code ?? target.id}`,
      },
    });
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key: `${BRANCH_CLOSURE_PREFIX}${approval.id}`,
        value: JSON.stringify(parsed),
        group: 'nidhi_branch',
      },
    });
    return { approvalId: approval.id, status: approval.status };
  });
}

export async function approveBranchClosure(actor: Actor, approvalId: string) {
  assertOrgActor(actor);
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: 'nidhi_branch_closure',
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const draftRow = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${BRANCH_CLOSURE_PREFIX}${id}` } },
      select: { value: true },
    });
    if (!draftRow?.value) throw new Error('NIDHI_BRANCH_CLOSURE_NOT_FOUND');
    const draft = JSON.parse(draftRow.value) as {
      targetBranchId: string;
      settlementPlan: string;
      recoveryPlan: string;
      evidenceHash: string;
    };

    const [openDeposits, openLoans, openTellerSessions, nonZeroCash] = await Promise.all([
      tx.nidhiDepositAccount.count({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId, status: { notIn: ['closed', 'cancelled', 'rejected'] } },
      }),
      tx.loan.count({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId, status: { notIn: ['closed', 'rejected', 'cancelled'] } },
      }),
      tx.nidhiTellerSession.count({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId, status: { not: 'CLOSED' } },
      }),
      tx.branchCashAccount.count({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId, balance: { gt: 0 } },
      }),
    ]);
    if (openDeposits > 0 || openLoans > 0 || openTellerSessions > 0 || nonZeroCash > 0) {
      throw new Error('NIDHI_BRANCH_CLOSURE_OBLIGATIONS_EXIST');
    }

    await tx.branch.update({ where: { id: req.entityId }, data: { status: 'closed', operationalState: 'CLOSED' } });
    // Reassign open customers and members cleanly without altering historical journal entries or events
    const [custRes, memRes] = await Promise.all([
      tx.customer.updateMany({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId, deletedAt: null },
        data: { branchId: draft.targetBranchId },
      }),
      tx.nidhiMemberProfile.updateMany({
        where: { tenantId: actor.tenantId, appType: actor.appType, branchId: req.entityId },
        data: { branchId: draft.targetBranchId },
      }),
    ]);

    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_branch_closed',
        entityType: 'branch',
        entityId: req.entityId,
        newValue: JSON.stringify({
          targetBranchId: draft.targetBranchId,
          reassignedCustomers: custRes.count,
          reassignedMembers: memRes.count,
          settlementPlan: draft.settlementPlan,
        }),
      },
    });
    return { closedBranchId: req.entityId, targetBranchId: draft.targetBranchId, reassignedMembers: memRes.count };
  });
}

export async function proposeBranchControlLimits(
  actor: Actor,
  input: { branchId: string; effectiveFrom: string; maxMakerAmount: string; maxCashAmount: string; reason: string },
) {
  assertOrgActor(actor);
  const parsed = z.object({
    branchId: nidhiReference,
    effectiveFrom: z.iso.date(),
    maxMakerAmount: nidhiMoney,
    maxCashAmount: nidhiMoney,
    reason: z.string().trim().min(3).max(300),
  }).parse(input);
  if (parsed.branchId !== actor.branchId) throw new Error('NIDHI_BRANCH_NOT_FOUND');

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const branch = await tx.branch.findFirst({
      where: { id: parsed.branchId, tenantId: actor.tenantId, status: 'active', deletedAt: null },
      select: { id: true },
    });
    if (!branch) throw new Error('NIDHI_BRANCH_NOT_FOUND');

    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: parsed.branchId,
        entityType: 'nidhi_branch_limit',
        entityId: parsed.branchId,
        amount: new Prisma.Decimal(parsed.maxMakerAmount),
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: `${parsed.reason} (effective ${parsed.effectiveFrom})`,
      },
    });
    await tx.appSetting.create({
      data: {
        tenantId: actor.tenantId,
        key: `${BRANCH_LIMITS_PREFIX}draft:${approval.id}`,
        value: JSON.stringify(parsed),
        group: 'nidhi_branch',
      },
    });
    return { approvalId: approval.id, status: approval.status };
  });
}

export async function approveBranchControlLimits(actor: Actor, approvalId: string) {
  assertOrgActor(actor);
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: 'nidhi_branch_limit',
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const draftRow = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${BRANCH_LIMITS_PREFIX}draft:${id}` } },
      select: { value: true },
    });
    if (!draftRow?.value) throw new Error('NIDHI_BRANCH_LIMIT_NOT_FOUND');
    const draft = JSON.parse(draftRow.value) as {
      branchId: string;
      effectiveFrom: string;
      maxMakerAmount: string;
      maxCashAmount: string;
      reason: string;
    };
    if (draft.branchId !== actor.branchId || req.entityId !== draft.branchId) throw new Error('NIDHI_BRANCH_LIMIT_NOT_FOUND');

    const versions = await readNidhiBranchLimitVersions(tx, actor);
    const nextVersion: BranchLimitVersion = {
      version: versions.reduce((latest, version) => Math.max(latest, version.version), 0) + 1,
      maxMakerAmount: draft.maxMakerAmount,
      maxCashAmount: draft.maxCashAmount,
      effectiveFrom: draft.effectiveFrom,
      approved: true,
      reason: draft.reason,
    };
    versions.unshift(nextVersion);

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `${BRANCH_LIMITS_PREFIX}${draft.branchId}` } },
      update: { value: JSON.stringify(versions), group: 'nidhi_branch' },
      create: {
        tenantId: actor.tenantId,
        key: `${BRANCH_LIMITS_PREFIX}${draft.branchId}`,
        value: JSON.stringify(versions),
        group: 'nidhi_branch',
      },
    });
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    return nextVersion;
  });
}

export async function listOrgGovernanceOverview(tenantId: string, activeBranchId: string, actor: Actor, throughDate: string) {
  const [opStatus, revRow, allBranches, limitRows, pendingApprovals] = await Promise.all([
    getCompanyOperatingStatus(tenantId),
    prisma.appSetting.findUnique({
      where: { tenantId_key: { tenantId, key: COMPANY_REVISIONS_KEY } },
      select: { value: true },
    }),
    prisma.branch.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, code: true, status: true, address: true },
    }),
    prisma.appSetting.findMany({
      where: { tenantId, key: { startsWith: BRANCH_LIMITS_PREFIX } },
      select: { key: true, value: true },
    }),
    prisma.accountingApproval.findMany({
      where: {
        tenantId,
        appType: actor.appType,
        OR: [
          { entityType: { in: ['nidhi_company_legal_rev', 'nidhi_operating_status', 'nidhi_branch_closure'] } },
          { branchId: activeBranchId, entityType: { in: ['nidhi_branch_limit', NIDHI_BRANCH_AUTHORITY_APPROVAL] } },
        ],
        status: 'pending',
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: { id: true, entityType: true, entityId: true, reviewNote: true, requestedById: true, createdAt: true },
    }),
  ]);

  const siblingActiveBranches = allBranches.filter((b) => b.status === 'active' && b.id !== activeBranchId);
  const transfers: Array<{
    counterpartyBranchId: string;
    counterpartyName: string;
    sourceRef: string;
    sequence: number;
    clearingNet: string;
    matched: boolean;
  }> = [];

  for (const sib of siblingActiveBranches) {
    try {
      const pairs = await reconcileNidhiBranchPair(actor, sib.id, throughDate);
      for (const p of pairs) {
        transfers.push({
          counterpartyBranchId: sib.id,
          counterpartyName: sib.name,
          sourceRef: p.sourceRef,
          sequence: p.sequence,
          clearingNet: p.clearingNet,
          matched: p.matched,
        });
      }
    } catch {
      // Skip if checker authority or cross-branch lock is unavailable for read view
    }
  }

  const branchLimits = limitRows
    .filter((r) => !r.key.startsWith(`${BRANCH_LIMITS_PREFIX}draft:`))
    .map((r) => ({
      branchId: r.key.slice(BRANCH_LIMITS_PREFIX.length),
      versions: JSON.parse(r.value) as BranchLimitVersion[],
    }));

  return {
    operatingStatus: opStatus,
    legalRevisions: revRow?.value ? (JSON.parse(revRow.value) as unknown[]) : [],
    allBranches,
    branchLimits,
    pendingOrgApprovals: pendingApprovals.flatMap((a) => {
      const isAuthorityRequest = a.entityType === NIDHI_BRANCH_AUTHORITY_APPROVAL;
      const authority = isAuthorityRequest ? readBranchAuthorityReview(a.reviewNote) : null;
      if (isAuthorityRequest && (!authority || authority.authorityDay !== throughDate)) return [];
      return [{
        id: a.id,
        entityType: a.entityType,
        entityId: a.entityId,
        note: authority ? null : a.reviewNote,
        authority: authority && { amount: authority.amount, cash: authority.cash },
        isOwnProposal: a.requestedById === actor.userId,
        createdAt: a.createdAt.toISOString().slice(0, 10),
      }];
    }),
    interbranchTransfers: transfers,
  };
}

export async function postInterbranchTransfer(
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: {
    direction: 'out' | 'in';
    counterpartyBranchId: string;
    sourceRef: string;
    sequence: number;
    businessDate: string;
    amount: string;
    decisionId: string;
  },
) {
  assertOrgActor(actor);
  return runNidhiLedgerTransaction((tx) =>
    postNidhiSandboxEventInTx(tx, actor, matrix, {
      kind: input.direction === 'out' ? 'branch_transfer_out' : 'branch_transfer_in',
      subjectRef: input.counterpartyBranchId,
      sourceRef: input.sourceRef,
      sequence: input.sequence,
      businessDate: input.businessDate,
      components: { amount: input.amount },
      decisionId: input.decisionId,
    }),
  );
}

const approvalRuleSchema = z.object({
  version: z.string().trim().min(1).max(32),
  action: z.string().trim().min(2).max(64),
  minAmount: nidhiMoney,
  maxAmount: nidhiMoney,
  scope: z.enum(['BRANCH', 'ENTITY']),
  requiredApproverRole: z.string().trim().min(2).max(64),
}).strict();

export async function proposeApprovalRuleMatrix(
  actor: Actor,
  input: { versionCode: string; rules: ApprovalRuleVersion[]; evidenceHash: string },
) {
  assertOrgActor(actor);
  const cleanCode = nidhiReference.parse(input.versionCode);
  const cleanHash = nidhiEvidenceHash.parse(input.evidenceHash);
  const rules = z.array(approvalRuleSchema).min(1).parse(input.rules);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: 'nidhi_approval_rule_matrix',
        entityId: cleanCode,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        requestedById: actor.userId,
        reviewNote: JSON.stringify({ versionCode: cleanCode, rules, evidenceHash: cleanHash }),
      },
      select: { id: true, entityId: true, status: true },
    });
    return approval;
  });
}

export async function approveApprovalRuleMatrix(actor: Actor, approvalId: string, expectedHash: string) {
  assertOrgActor(actor);
  const cleanId = nidhiReference.parse(approvalId);
  const cleanHash = nidhiEvidenceHash.parse(expectedHash);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const approval = await tx.accountingApproval.findFirst({
      where: {
        id: cleanId,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: 'nidhi_approval_rule_matrix',
        status: 'pending',
      },
    });
    if (!approval || !approval.reviewNote) throw new Error('NIDHI_APPROVAL_NOT_FOUND');
    if (approval.requestedById === actor.userId) throw new Error('NIDHI_SELF_APPROVAL_PROHIBITED');
    const payload = JSON.parse(approval.reviewNote) as { versionCode: string; rules: ApprovalRuleVersion[]; evidenceHash: string };
    if (payload.evidenceHash !== cleanHash) throw new Error('NIDHI_STALE_APPROVAL_PAYLOAD_MODIFIED');

    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: 'nidhi_approval_rule_matrix' } },
      create: {
        tenantId: actor.tenantId,
        key: 'nidhi_approval_rule_matrix',
        value: JSON.stringify({ ...payload, approvedById: actor.userId, approvedAt: new Date().toISOString() }),
        group: 'nidhi_org_governance',
      },
      update: {
        value: JSON.stringify({ ...payload, approvedById: actor.userId, approvedAt: new Date().toISOString() }),
      },
    });
    await tx.accountingApproval.update({
      where: { id: approval.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    return payload;
  });
}

export async function evaluateDbApprovalRule(
  tenantId: string,
  input: { action: string; amount: string; scope: 'BRANCH' | 'ENTITY' },
) {
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: 'nidhi_approval_rule_matrix' } },
    select: { value: true },
  });
  if (!row) throw new Error('NIDHI_APPROVAL_RULE_MISSING');
  const parsed = JSON.parse(row.value) as { rules?: ApprovalRuleVersion[] };
  return evaluateApprovalRuleVersion(parsed.rules ?? [], input);
}
