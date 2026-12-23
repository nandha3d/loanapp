import type { Prisma } from '@prisma/client';
import { startOfBusinessDate } from '@/lib/businessTime';
import { nidhiMemberShareCount } from './members';
import { computeRule84TransferCapacity, type Rule84ObligationInput } from './shareClaimsRules';

type EntityScope = { tenantId: string; appType: string };
type BranchActor = { tenantId: string; appType: string; branchId: string; userId: string; role: string };

/** Resolve candidates solely for entity-wide obligation checks. Never use PAN to merge legal titles. */
export async function readShareRestrictionIdentity(tx: Prisma.TransactionClient, scope: EntityScope, customerId: string, rawPan: string | null) {
  const pan = rawPan?.trim().toUpperCase();
  if (!pan || !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) return null;
  const customers = await tx.customer.findMany({ where: { ...scope, OR: [{ id: customerId }, { pan }] }, select: { id: true } });
  const customerIds = customers.map(({ id }) => id);
  const profiles = await tx.nidhiMemberProfile.findMany({
    where: { ...scope, customerId: { in: customerIds } }, select: { id: true, membershipStatus: true },
  });
  return { customerIds, profiles, profileIds: profiles.map(({ id }) => id) };
}

export type ShareRestrictionObligationType = 'FD' | 'RD' | 'SAVINGS' | 'LOAN';

/**
 * Record an immutable per-obligation inception share holding snapshot inside the caller's tx.
 * Idempotent on (tenantId, appType, obligationType, obligationId): an existing row is never overwritten.
 */
export async function recordShareRestrictionSnapshotInTx(
  tx: Prisma.TransactionClient,
  actor: BranchActor,
  input: {
    memberProfileId: string;
    obligationType: ShareRestrictionObligationType;
    obligationId: string;
    inceptionDate: Date;
    minimumShares?: number;
    shareTermsId?: string | null;
  },
) {
  const uniqueKey = {
    tenantId_appType_obligationType_obligationId: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      obligationType: input.obligationType,
      obligationId: input.obligationId,
    },
  };
  const existing = await tx.nidhiShareRestrictionSnapshot.findUnique({ where: uniqueKey });
  if (existing) return existing;

  let minimumShares = input.minimumShares;
  if (minimumShares === undefined) {
    if (input.obligationType === 'LOAN') {
      minimumShares = 0;
    } else if (input.shareTermsId) {
      const terms = await tx.nidhiShareTerms.findFirst({
        where: { id: input.shareTermsId, tenantId: actor.tenantId, appType: actor.appType },
        select: { minimumFdShares: true, minimumRdShares: true, minimumSavingsShares: true },
      });
      minimumShares = terms
        ? input.obligationType === 'FD'
          ? terms.minimumFdShares
          : input.obligationType === 'RD'
            ? terms.minimumRdShares
            : terms.minimumSavingsShares
        : 0;
    } else {
      minimumShares = 0;
    }
  }

  const inceptionShares = await nidhiMemberShareCount(tx, actor, input.memberProfileId);
  const inceptionDay = new Date(Date.UTC(
    input.inceptionDate.getUTCFullYear(),
    input.inceptionDate.getUTCMonth(),
    input.inceptionDate.getUTCDate(),
  ));

  return tx.nidhiShareRestrictionSnapshot.create({
    data: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      branchId: actor.branchId,
      memberProfileId: input.memberProfileId,
      obligationType: input.obligationType,
      obligationId: input.obligationId,
      inceptionDate: inceptionDay,
      inceptionShares,
      minimumShares: Math.max(0, Math.trunc(minimumShares)),
      shareTermsId: input.shareTermsId ?? null,
      provenance: 'ORIGINATION',
      status: 'ACTIVE',
    },
  });
}

function maskObligationRef(id: string): string {
  const tail = id.replace(/[^a-zA-Z0-9]/g, '').slice(-4) || '0000';
  return `OBL-***${tail}`;
}

/**
 * Evaluate company-wide Rule 8(4) transfer capacity for all active deposit and savings obligations
 * belonging to the resolved identity candidates. Active loans are also included for quote transparency.
 * Uses NidhiShareTransfer.createdAt as the outbound effective timestamp (documented limitation).
 */
export async function evaluateEntityRule84TransferCapacityInTx(
  tx: Prisma.TransactionClient,
  scope: EntityScope,
  input: {
    profileIds: string[];
    customerIds: string[];
    holding: number;
    proposed: number;
    activeDeposits: Array<{ id: string; kind: string; shareTermsId: string | null }>;
    activeSavings: Array<{ id: string }>;
    activeLoans: Array<{ id: string }>;
  },
) {
  const activeObligations: Array<{ id: string; kind: ShareRestrictionObligationType }> = [
    ...input.activeDeposits.map((d) => ({
      id: d.id,
      kind: (d.kind === 'RD' ? 'RD' : 'FD') as ShareRestrictionObligationType,
    })),
    ...input.activeSavings.map((s) => ({ id: s.id, kind: 'SAVINGS' as ShareRestrictionObligationType })),
    ...input.activeLoans.map((l) => ({ id: l.id, kind: 'LOAN' as ShareRestrictionObligationType })),
  ];

  const snapshots = activeObligations.length === 0
    ? []
    : await tx.nidhiShareRestrictionSnapshot.findMany({
        where: {
          ...scope,
          memberProfileId: { in: input.profileIds },
          status: 'ACTIVE',
          obligationId: { in: activeObligations.map((o) => o.id) },
        },
        select: {
          obligationType: true,
          obligationId: true,
          inceptionDate: true,
          inceptionShares: true,
          minimumShares: true,
        },
      });

  const snapshotMap = new Map(snapshots.map((s) => [`${s.obligationType}:${s.obligationId}`, s]));

  let minRequired = 0;
  const oblInputs: Rule84ObligationInput[] = [];

  for (const obl of activeObligations) {
    const snap = snapshotMap.get(`${obl.kind}:${obl.id}`);
    if (!snap) {
      oblInputs.push({
        ref: maskObligationRef(obl.id),
        kind: obl.kind,
        inceptionDate: 'UNKNOWN',
        baseline: null,
        outboundSinceInception: 0,
      });
      continue;
    }
    if (snap.minimumShares > minRequired) {
      minRequired = snap.minimumShares;
    }
    const isoDate = snap.inceptionDate.toISOString().slice(0, 10);
    const inceptionStart = startOfBusinessDate(isoDate);
    const outboundAgg = await tx.nidhiShareTransfer.aggregate({
      where: {
        ...scope,
        fromMemberId: { in: input.profileIds },
        status: 'EXECUTED',
        createdAt: { gte: inceptionStart },
      },
      _sum: { shares: true },
    });
    oblInputs.push({
      ref: maskObligationRef(obl.id),
      kind: obl.kind,
      inceptionDate: isoDate,
      baseline: snap.inceptionShares,
      outboundSinceInception: outboundAgg._sum.shares ?? 0,
    });
  }

  const capacity = computeRule84TransferCapacity({
    holding: input.holding,
    proposed: input.proposed,
    minimumShares: minRequired,
    obligations: oblInputs,
  });

  return {
    minimumShares: minRequired,
    ...capacity,
  };
}
