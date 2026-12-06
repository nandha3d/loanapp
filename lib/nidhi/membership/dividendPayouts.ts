import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import { lockSandboxLedger, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { DepositDecimal } from '../deposits/terms';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { requireNidhiMember } from './members';

const dividendSource = 'DIVIDEND';
export const dividendPayoutDraftSchema = z.object({
  declarationId: nidhiReference,
  memberProfileId: nidhiReference,
  batchKey: nidhiReference,
  businessDate: z.iso.date(),
  taxAmount: nidhiMoney,
  evidenceHash: nidhiEvidenceHash,
}).strict();
const entitlementSchema = z.array(z.object({
  memberProfileId: nidhiReference, shares: nidhiCount, grossAmount: nidhiMoney,
}));
const snapshotSchema = z.object({
  declarationId: nidhiReference,
  evidenceHash: nidhiEvidenceHash,
  beneficiary: z.object({ memberProfileId: nidhiReference, customerId: nidhiReference,
    name: z.string(), verifiedAt: z.string(), verifiedById: nidhiReference }),
});

function scopeOf({ tenantId, appType, branchId }: NidhiPolicyActor) {
  return { tenantId, appType, branchId };
}

function dividendObligationRef(declarationId: string, memberProfileId: string) {
  return createHash('sha256').update(JSON.stringify([declarationId, memberProfileId])).digest('hex');
}

export function readDividendPayoutSnapshot(snapshot: Prisma.JsonValue) {
  return snapshotSchema.parse(snapshot);
}

export async function loadDividendBeneficiary(tx: Prisma.TransactionClient, actor: NidhiPolicyActor, memberProfileId: string) {
  const member = await requireNidhiMember(tx, actor, memberProfileId);
  const customer = await tx.customer.findFirstOrThrow({
    where: { ...scopeOf(actor), id: member.customerId },
    select: { name: true, kycVerifiedAt: true, kycVerifiedById: true },
  });
  return snapshotSchema.shape.beneficiary.parse({
    memberProfileId, customerId: member.customerId, name: customer.name,
    verifiedAt: customer.kycVerifiedAt?.toISOString(), verifiedById: customer.kycVerifiedById,
  });
}

export function createNidhiDividendPayoutBatch(actor: NidhiPolicyActor, payload: z.input<typeof dividendPayoutDraftSchema>) {
  const input = dividendPayoutDraftSchema.parse(payload);
  const scope = scopeOf(actor);
  const businessDate = sandboxLedgerBusinessDay(input.businessDate);
  const tax = new DepositDecimal(input.taxAmount);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const declaration = await tx.nidhiDividendDeclaration.findFirstOrThrow({
      where: { ...scope, id: input.declarationId, status: 'DECLARED',
        declarationEvent: { is: { ...scope, businessDate: { lte: businessDate }, reversal: { is: null } } } },
    });
    const entitlement = entitlementSchema.parse(declaration.entitlements).find((row) => row.memberProfileId === input.memberProfileId);
    if (!entitlement) throw new Error('NIDHI_DIVIDEND_ENTITLEMENT_REQUIRED');
    const beneficiary = await loadDividendBeneficiary(tx, actor, input.memberProfileId);
    const gross = new DepositDecimal(entitlement.grossAmount);
    const net = gross.minus(tax);
    if (net.lte(0)) throw new Error('NIDHI_DIVIDEND_POSITIVE_BANK_AMOUNT_REQUIRED');
    const sourceId = dividendObligationRef(declaration.id, input.memberProfileId);
    const snapshot = { declarationId: declaration.id, evidenceHash: input.evidenceHash, beneficiary };
    const payloadHash = createHash('sha256').update(JSON.stringify([
      scope, input.batchKey, input.businessDate, sourceId, gross.toFixed(2), tax.toFixed(2), snapshot,
    ])).digest('hex');
    const prior = await tx.nidhiPayoutBatch.findUnique({
      where: { tenantId_appType_branchId_batchKey: { ...scope, batchKey: input.batchKey } }, include: { attempts: true },
    });
    if (prior) {
      if (prior.payoutType !== dividendSource || prior.payloadHash !== payloadHash) throw new Error('NIDHI_PAYOUT_BATCH_CONFLICT');
      return prior;
    }
    const source = { ...scope, sourceType: dividendSource, sourceId, periodCutoff: declaration.recordDate };
    if (await tx.nidhiPayoutObligation.findUnique({
      where: { tenantId_appType_branchId_sourceType_sourceId_periodCutoff: source }, select: { id: true },
    })) throw new Error('NIDHI_DIVIDEND_OBLIGATION_EXISTS');
    const obligation = await tx.nidhiPayoutObligation.create({
      data: { ...source, memberProfileId: input.memberProfileId, contractVersionId: declaration.id,
        beneficiarySnapshot: snapshot, grossAmount: gross, taxAmount: tax, netAmount: net, previouslyWithheld: '0.00', status: 'DUE' },
    });
    return tx.nidhiPayoutBatch.create({
      data: { ...scope, batchKey: input.batchKey, payoutType: dividendSource, businessDate, status: 'DRAFT',
        totalGross: gross, totalTax: tax, totalNet: net, itemCount: 1, payloadHash, makerId: actor.userId,
        attempts: { create: { ...scope, obligationId: obligation.id, activeObligationId: obligation.id, attemptNo: 1,
          grossAmount: gross, taxAmount: tax, netAmount: net, status: 'CREATED' } } },
      include: { attempts: true },
    });
  });
}

export function listNidhiDividendPaymentWork(actor: NidhiPolicyActor) {
  const scope = scopeOf(actor);
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const [declarations, batches] = await Promise.all([
      tx.nidhiDividendDeclaration.findMany({ where: { ...scope, status: 'DECLARED', declarationEvent: { is: { reversal: null } } },
        orderBy: [{ recordDate: 'desc' }, { id: 'desc' }], take: 25,
        select: { id: true, resolutionRef: true, fyCode: true, entitlements: true } }),
      tx.nidhiPayoutBatch.findMany({ where: { ...scope, payoutType: dividendSource },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 25,
        include: { attempts: { where: scope, take: 1, select: { obligation: { select: {
          memberProfileId: true, beneficiarySnapshot: true,
        } } } } } }),
    ]);
    const registers = declarations.map((declaration) => ({ ...declaration, entitlements: entitlementSchema
      .safeParse(declaration.entitlements).data ?? [] }));
    const memberIds = new Set(registers.flatMap(({ entitlements }) => entitlements.map(({ memberProfileId }) => memberProfileId)));
    for (const batch of batches) {
      const obligation = batch.attempts[0]?.obligation;
      if (obligation) memberIds.add(obligation.memberProfileId);
    }
    const members = await tx.nidhiMemberProfile.findMany({ where: { ...scope, id: { in: [...memberIds] } },
      orderBy: { memberNumber: 'asc' }, select: { id: true, memberNumber: true, membershipStatus: true } });
    const membersById = new Map(members.map((member) => [member.id, member]));
    const existing = await tx.nidhiPayoutObligation.findMany({ where: { ...scope, sourceType: dividendSource,
      contractVersionId: { in: declarations.map(({ id }) => id) } },
      select: { contractVersionId: true, memberProfileId: true } });
    const allocated = new Set(existing.map((row) => dividendObligationRef(row.contractVersionId, row.memberProfileId)));
    return {
      options: registers.flatMap(({ id, resolutionRef, fyCode, entitlements }) => entitlements.flatMap((row) => {
        const member = membersById.get(row.memberProfileId);
        if (member?.membershipStatus !== 'approved' || new DepositDecimal(row.grossAmount).lte(0) ||
            allocated.has(dividendObligationRef(id, member.id))) return [];
        return [{ declarationId: id, memberProfileId: member.id, memberNumber: member.memberNumber,
          resolutionRef, fyCode, grossAmount: row.grossAmount }];
      })),
      batches: batches.map((batch) => {
        const obligation = batch.attempts[0]?.obligation;
        return { id: batch.id, batchKey: batch.batchKey, payloadHash: batch.payloadHash, status: batch.status,
          payoutType: batch.payoutType, memberNumber: obligation ? membersById.get(obligation.memberProfileId)?.memberNumber : undefined,
          evidenceHash: obligation ? readDividendPayoutSnapshot(obligation.beneficiarySnapshot).evidenceHash : '',
          totalGross: batch.totalGross.toFixed(2), totalTax: batch.totalTax.toFixed(2), totalNet: batch.totalNet.toFixed(2) };
      }),
    };
  });
}

export function reconcileNidhiDividendDeclaration(actor: NidhiPolicyActor, id: string) {
  const scope = scopeOf(actor);
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const declaration = await tx.nidhiDividendDeclaration.findFirstOrThrow({
      where: { ...scope, id: nidhiReference.parse(id) },
    });
    const totals = await tx.nidhiPayoutObligation.aggregate({
      where: { ...scope, sourceType: dividendSource, contractVersionId: declaration.id, status: 'SETTLED' },
      _sum: { grossAmount: true, taxAmount: true, netAmount: true },
    });
    const amount = declaration.totalGross.minus(totals._sum.grossAmount ?? '0');
    return { declaredGross: declaration.totalGross.toFixed(2), outstandingGross: amount.toFixed(2),
      confirmedNet: totals._sum.netAmount?.toFixed(2) ?? '0.00', confirmedTax: totals._sum.taxAmount?.toFixed(2) ?? '0.00' };
  });
}
