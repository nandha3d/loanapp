import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import prisma from '@/lib/db';
import { nidhiEvidenceHash, nidhiReference } from './approvalIntent';
import type { NidhiPolicyActor } from './policyStore';
import {
  checkEffectiveWindowOverlap,
  loanSchemeInputSchema,
} from './deposits/productLifecycleRules';

type Actor = NidhiPolicyActor;
const LOAN_SCHEME_ENTITY = 'nidhi_loan_scheme';
const LOAN_RETIRE_ENTITY = 'nidhi_loan_scheme_retire';
const LOAN_SCHEME_GROUP = 'nidhi_loan_schemes';

export type StoredLoanScheme = z.infer<typeof loanSchemeInputSchema> & {
  id: string;
  approvalId: string;
  approvedAt: string;
  retiredAt: string | null;
};

export async function listApprovedLoanSchemes(tenantId: string): Promise<StoredLoanScheme[]> {
  const [rows, retirements] = await Promise.all([
    prisma.appSetting.findMany({
      where: { tenantId, group: LOAN_SCHEME_GROUP },
      orderBy: { key: 'asc' },
    }),
    prisma.accountingApproval.findMany({
      where: { tenantId, entityType: LOAN_RETIRE_ENTITY, status: 'approved' },
      select: { entityId: true, reviewedAt: true },
    }),
  ]);
  const retiredMap = new Map(retirements.map((r) => [r.entityId, r.reviewedAt?.toISOString() ?? null]));
  const result: StoredLoanScheme[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.value) as StoredLoanScheme;
      result.push({
        ...parsed,
        retiredAt: retiredMap.get(parsed.id) ?? null,
      });
    } catch {}
  }
  return result;
}

export function proposeNidhiLoanScheme(actor: Actor, input: z.input<typeof loanSchemeInputSchema>) {
  const parsed = loanSchemeInputSchema.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const existingRows = await tx.appSetting.findMany({
      where: { tenantId: actor.tenantId, group: LOAN_SCHEME_GROUP },
    });
    const sameCodeWindows = existingRows
      .map((r) => {
        try {
          return JSON.parse(r.value) as StoredLoanScheme;
        } catch {
          return null;
        }
      })
      .filter((s): s is StoredLoanScheme => Boolean(s && s.code === parsed.code && !s.retiredAt));

    if (checkEffectiveWindowOverlap(sameCodeWindows, parsed)) {
      throw new Error('NIDHI_LOAN_SCHEME_OVERLAP');
    }

    const schemeId = `${parsed.code}.${parsed.versionCode}`;
    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: LOAN_SCHEME_ENTITY,
        entityId: schemeId,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: JSON.stringify(parsed),
      },
    });
    return { approvalId: approval.id, schemeId, status: approval.status, ...parsed };
  });
}

export function approveNidhiLoanScheme(actor: Actor, approvalId: string) {
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: LOAN_SCHEME_ENTITY,
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');

    const parsed = loanSchemeInputSchema.parse(JSON.parse(req.reviewNote ?? '{}'));
    const existingRows = await tx.appSetting.findMany({
      where: { tenantId: actor.tenantId, group: LOAN_SCHEME_GROUP },
    });
    const sameCodeWindows = existingRows
      .map((r) => {
        try {
          return JSON.parse(r.value) as StoredLoanScheme;
        } catch {
          return null;
        }
      })
      .filter((s): s is StoredLoanScheme => Boolean(s && s.code === parsed.code && !s.retiredAt));

    if (checkEffectiveWindowOverlap(sameCodeWindows, parsed)) {
      throw new Error('NIDHI_LOAN_SCHEME_OVERLAP');
    }

    const approvedAt = new Date();
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: approvedAt },
    });
    const stored: StoredLoanScheme = {
      ...parsed,
      id: req.entityId,
      approvalId: req.id,
      approvedAt: approvedAt.toISOString(),
      retiredAt: null,
    };
    await tx.appSetting.upsert({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_loan_scheme:${req.entityId}` } },
      create: {
        tenantId: actor.tenantId,
        key: `nidhi_loan_scheme:${req.entityId}`,
        value: JSON.stringify(stored),
        group: LOAN_SCHEME_GROUP,
      },
      update: { value: JSON.stringify(stored) },
    });
    return stored;
  });
}

const retireLoanSchemeInput = z.object({
  schemeId: nidhiReference,
  reason: z.string().trim().min(3).max(255),
  evidenceHash: nidhiEvidenceHash,
}).strict();

export function proposeLoanSchemeRetirement(actor: Actor, input: z.input<typeof retireLoanSchemeInput>) {
  const parsed = retireLoanSchemeInput.parse(input);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const schemeSetting = await tx.appSetting.findUnique({
      where: { tenantId_key: { tenantId: actor.tenantId, key: `nidhi_loan_scheme:${parsed.schemeId}` } },
    });
    if (!schemeSetting) throw new Error('NIDHI_LOAN_SCHEME_NOT_FOUND');
    const approval = await tx.accountingApproval.create({
      data: {
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        entityType: LOAN_RETIRE_ENTITY,
        entityId: parsed.schemeId,
        amount: 0,
        approverRole: 'nidhi_policy_checker',
        status: 'pending',
        requestedById: actor.userId,
        reviewNote: JSON.stringify(parsed),
      },
    });
    return { approvalId: approval.id, schemeId: parsed.schemeId, status: approval.status };
  });
}

export function approveLoanSchemeRetirement(actor: Actor, approvalId: string) {
  const id = nidhiReference.parse(approvalId);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const req = await tx.accountingApproval.findFirst({
      where: {
        id,
        tenantId: actor.tenantId,
        appType: actor.appType,
        entityType: LOAN_RETIRE_ENTITY,
        approverRole: 'nidhi_policy_checker',
      },
    });
    if (!req || req.requestedById === actor.userId) throw new Error('NIDHI_POLICY_AUTHORITY_DENIED');
    if (req.status !== 'pending') throw new Error('NIDHI_APPROVAL_ALREADY_DECIDED');
    await tx.accountingApproval.update({
      where: { id: req.id },
      data: { status: 'approved', approvedById: actor.userId, reviewedAt: new Date() },
    });
    return { approvalId: req.id, schemeId: req.entityId, status: 'retired' as const };
  });
}
