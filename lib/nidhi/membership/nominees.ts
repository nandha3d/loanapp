import { Prisma, type NidhiMemberNominee } from '@prisma/client';
import { z } from 'zod';
import { lockSandboxLedger, requireNidhiSandboxDecision, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { nidhiApprovalIntentRef, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import type { NidhiPolicyActor } from '../policyStore';
import { requireNidhiMember } from './members';
import { prepareNomineeProof, storeNomineeProofInTx } from './nomineeProof';

const revisionSchema = z.object({
  revision: nidhiReference,
  effectiveFrom: z.iso.date(),
  evidenceHash: nidhiEvidenceHash,
  nominees: z.array(z.object({
    nomineeRef: nidhiReference,
    relationship: nidhiReference,
    sharePct: nidhiMoney,
    minor: z.boolean(),
    guardianRef: nidhiReference.optional(),
  }).strict().refine((item) => item.minor === !!item.guardianRef)).min(1).max(100),
}).strict();

export const nomineeProofProposalSchema = revisionSchema.omit({ evidenceHash: true }).extend({ memberProfileId: nidhiReference });

export function nomineeRevisionIntent(actor: NidhiPolicyActor, memberProfileId: string, rows: NidhiMemberNominee[]) {
  return nidhiApprovalIntentRef(actor, 'verifyNominees', memberProfileId, rows.flatMap((row) => [
    row.revision, row.nomineeNumber, row.nomineeRef, row.relationship, row.sharePct.toFixed(2),
    row.guardianRef, row.effectiveFrom.toISOString(), row.evidenceHash, row.makerId,
  ]));
}

export function proposeNidhiNominees(
  actor: NidhiPolicyActor, memberProfileId: string, input: z.input<typeof revisionSchema>,
) {
  return storeNomineeRevision(actor, memberProfileId, input);
}

export async function proposeNidhiNomineesWithProof(
  actor: NidhiPolicyActor, input: z.input<typeof nomineeProofProposalSchema>, content: Buffer, mimeType: string,
) {
  const { memberProfileId, ...revision } = nomineeProofProposalSchema.parse(input);
  const proof = await prepareNomineeProof(content, mimeType);
  return storeNomineeRevision(actor, memberProfileId, { ...revision, evidenceHash: proof.checksumSha256 }, proof);
}

function storeNomineeRevision(
  actor: NidhiPolicyActor, memberProfileId: string, input: z.input<typeof revisionSchema>,
  proof?: Awaited<ReturnType<typeof prepareNomineeProof>>,
) {
  const { tenantId, appType, branchId, userId: makerId } = actor;
  const { revision, effectiveFrom, evidenceHash, nominees } = revisionSchema.parse(input);
  const date = sandboxLedgerBusinessDay(effectiveFrom);
  const shares = nominees.map((row) => new Prisma.Decimal(row.sharePct));
  if (shares.some((share) => !share.gt(0)) || !shares.reduce((sum, share) => sum.plus(share), new Prisma.Decimal(0)).eq(100) ||
      new Set(nominees.map(({ nomineeRef }) => nomineeRef)).size !== nominees.length) {
    throw new Error('NIDHI_NOMINEE_DISTRIBUTION');
  }
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    await requireNidhiMember(tx, actor, memberProfileId);
    const where = { tenantId, appType, branchId, memberProfileId, revision };
    const prior = await tx.nidhiMemberNominee.findMany({ where, orderBy: { nomineeNumber: 'asc' } });
    if (prior.length) {
      if (prior.length !== nominees.length || prior.some((row, index) => row.makerId !== makerId ||
          row.evidenceHash !== evidenceHash || row.effectiveFrom.getTime() !== date.getTime() ||
          row.nomineeRef !== nominees[index].nomineeRef || row.relationship !== nominees[index].relationship ||
          row.guardianRef !== (nominees[index].guardianRef ?? null) || !row.sharePct.eq(shares[index]))) {
        throw new Error('NIDHI_NOMINEE_REVISION_CONFLICT');
      }
      if (proof) await storeNomineeProofInTx(tx, where, makerId, proof);
      return prior;
    }
    await tx.nidhiMemberNominee.createMany({ data: nominees.map(({ nomineeRef, relationship, guardianRef }, index) => ({
      ...where, nomineeNumber: index + 1, nomineeRef, nomineeName: nomineeRef, relationship, guardianRef, sharePct: shares[index],
      status: 'SUBMITTED', isMinor: Boolean(guardianRef), declarationAccepted: true,
      makerId, effectiveFrom: date, evidenceHash,
    })) });
    if (proof) await storeNomineeProofInTx(tx, where, makerId, proof);
    return tx.nidhiMemberNominee.findMany({ where, orderBy: { nomineeNumber: 'asc' } });
  });
}

export function verifyNidhiNominees(actor: NidhiPolicyActor, memberProfileId: string, revision: string, decisionId: string) {
  const { tenantId, appType, branchId, userId: checkerId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    await requireNidhiMember(tx, actor, memberProfileId);
    const where = { tenantId, appType, branchId, memberProfileId, revision };
    const nominees = await tx.nidhiMemberNominee.findMany({ where, orderBy: { nomineeNumber: 'asc' } });
    if (!nominees.length) throw new Error('NIDHI_NOMINEE_REVISION_REQUIRED');
    const makerId = await requireNidhiSandboxDecision(tx, actor, decisionId, memberProfileId,
      'verifyNominees', nomineeRevisionIntent(actor, memberProfileId, nominees));
    if (nominees.some((nominee) => nominee.makerId !== makerId)) throw new Error('NIDHI_NOMINEE_MAKER');
    if (nominees.every((nominee) => nominee.checkerId === checkerId)) return nominees;
    const head = nominees[0];
    if (await tx.nidhiMemberNominee.count({ where: {
      tenantId, appType, branchId, memberProfileId, revision: { not: revision }, verifiedAt: { not: null },
      scopeType: head.scopeType,
      ...(head.scopeType === 'ACCOUNT' ? { depositAccountId: head.depositAccountId } : {}),
      status: { not: 'SUPERSEDED' },
      OR: [
        { effectiveFrom: { gt: head.effectiveFrom } },
        { effectiveFrom: head.effectiveFrom, revisionNumber: { gte: head.revisionNumber } },
      ],
    } })) throw new Error('NIDHI_NOMINEE_EFFECTIVE_DATE_CONFLICT');
    const now = new Date();
    await tx.nidhiMemberNominee.updateMany({
      where: {
        tenantId,
        appType,
        branchId,
        memberProfileId,
        revision: { not: revision },
        scopeType: head.scopeType,
        ...(head.scopeType === 'ACCOUNT' ? { depositAccountId: head.depositAccountId } : {}),
        status: 'VERIFIED',
        OR: [
          { effectiveFrom: { lt: head.effectiveFrom } },
          { effectiveFrom: head.effectiveFrom, revisionNumber: { lt: head.revisionNumber } },
        ],
      },
      data: { status: 'SUPERSEDED', supersededAt: now, supersededByRevision: revision },
    });
    await tx.nidhiMemberNominee.updateMany({
      where: { ...where, checkerId: null },
      data: { checkerId, verifiedAt: now, status: 'VERIFIED', reviewedById: checkerId, reviewedAt: now },
    });
    return tx.nidhiMemberNominee.findMany({ where, orderBy: { nomineeNumber: 'asc' } });
  });
}
