import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import { startOfBusinessDate, startOfBusinessTomorrow } from '@/lib/businessTime';
import {
  lockSandboxLedger,
  openSandboxLedgerPeriod,
  postNidhiSandboxEventInTx,
  requireNidhiSandboxDecision,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiApprovalIntentRef, nidhiCount, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
import { assertSandboxPolicyAuthority, type NidhiPolicyActor } from '../policyStore';
import { lockNidhiMemberAndDeposits } from '../deposits/accountLocks';
import { depositCalendarDay } from '../deposits/calculation';
import { DepositDecimal } from '../deposits/terms';
import { nidhiMemberShareCount, requireNidhiMember } from './members';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

export function issueOrReprintNidhiShareCertificate(
  actor: Actor,
  input: {
    allotmentId: string;
    serialNumber: string;
    templateVersion: string;
    supersedesId?: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const allotment = await tx.nidhiShareAllotment.findFirstOrThrow({
      where: { id: input.allotmentId, ...scope },
      include: { event: { select: { reversal: { select: { id: true } } } } },
    });
    if (allotment.event.reversal) throw new Error('NIDHI_SHARE_ALLOTMENT_REVERSED');

    const existingSerial = await tx.nidhiShareCertificate.findUnique({
      where: { tenantId_appType_serialNumber: { tenantId: actor.tenantId, appType: actor.appType, serialNumber: input.serialNumber } },
    });
    if (existingSerial) {
      if (existingSerial.branchId !== scope.branchId || existingSerial.allotmentId !== allotment.id ||
          existingSerial.memberProfileId !== allotment.memberProfileId || existingSerial.serialNumber !== input.serialNumber ||
          existingSerial.templateVersion !== input.templateVersion || existingSerial.supersedesId !== (input.supersedesId ?? null)) {
        throw new Error('NIDHI_SHARE_CERTIFICATE_REQUEST_CONFLICT');
      }
      return existingSerial;
    }
    const activeCertificate = await tx.nidhiShareCertificate.findFirst({
      where: { ...scope, allotmentId: allotment.id, status: 'ACTIVE' }, select: { id: true },
    });
    if (activeCertificate && activeCertificate.id !== input.supersedesId) {
      throw new Error('NIDHI_SHARE_CERTIFICATE_ALREADY_ACTIVE');
    }

    if (input.supersedesId) {
      const prior = await tx.nidhiShareCertificate.findFirstOrThrow({
        where: { id: input.supersedesId, ...scope, allotmentId: allotment.id, status: 'ACTIVE' },
      });
      await tx.nidhiShareCertificate.update({ where: { id: prior.id }, data: { status: 'SUPERSEDED' } });
    }

    const artifactHash = createHash('sha256')
      .update(JSON.stringify([allotment.id, input.serialNumber, allotment.distinctiveFrom, allotment.distinctiveTo, input.templateVersion]))
      .digest('hex');

    return tx.nidhiShareCertificate.create({
      data: {
        ...scope,
        memberProfileId: allotment.memberProfileId,
        allotmentId: allotment.id,
        serialNumber: input.serialNumber,
        distinctiveFrom: allotment.distinctiveFrom,
        distinctiveTo: allotment.distinctiveTo,
        shareCount: allotment.shareCount,
        templateVersion: input.templateVersion,
        artifactHash,
        supersedesId: input.supersedesId ?? null,
        status: 'ACTIVE',
        issuedBy: actor.userId,
      },
    });
  });
}

export function shareTransferIntentRef(
  actor: Actor,
  input: { requestKey: string; fromMemberId: string; toMemberId: string; shares: number; reason: string },
) {
  return nidhiApprovalIntentRef(actor, 'transferShares', input.fromMemberId, [
    input.requestKey,
    input.fromMemberId,
    input.toMemberId,
    input.shares,
    input.reason,
  ]);
}

export function executeNidhiShareTransfer(
  actor: Actor,
  input: {
    requestKey: string;
    fromMemberId: string;
    toMemberId: string;
    shares: number;
    reason: string;
    decisionId: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  if (input.fromMemberId === input.toMemberId || !nidhiCount.safeParse(input.shares).success) {
    throw new Error('NIDHI_SHARE_TRANSFER_INVALID');
  }
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const existing = await tx.nidhiShareTransfer.findUnique({
      where: { tenantId_appType_branchId_requestKey: { ...scope, requestKey: input.requestKey } },
    });
    if (existing) {
      if (existing.fromMemberId !== input.fromMemberId || existing.toMemberId !== input.toMemberId ||
          existing.shares !== input.shares || existing.reason !== input.reason || existing.approvalDecisionId !== input.decisionId) {
        throw new Error('NIDHI_SHARE_TRANSFER_REQUEST_CONFLICT');
      }
      return existing;
    }

    // Lock both member profiles in stable sorted order
    for (const memberId of [input.fromMemberId, input.toMemberId].sort((a, b) => a.localeCompare(b))) {
      await lockNidhiMemberAndDeposits(tx, scope, memberId, []);
    }

    await requireNidhiMember(tx, actor, input.fromMemberId);
    await requireNidhiMember(tx, actor, input.toMemberId);

    const makerId = await requireNidhiSandboxDecision(
      tx,
      actor,
      input.decisionId,
      input.fromMemberId,
      'transferShares',
      shareTransferIntentRef(actor, input),
    );

    const available = await nidhiMemberShareCount(tx, actor, input.fromMemberId);
    if (available < input.shares) throw new Error('NIDHI_SHARE_INSUFFICIENT_BALANCE');

    const obligations = await readEntityMemberObligations(tx, actor, input.fromMemberId);
    if (obligations.activeLoans > 0 || obligations.activeReservations > 0) {
      throw new Error('NIDHI_SHARE_TRANSFER_OBLIGATION_REVIEW_REQUIRED');
    }
    for (const deposit of obligations.deposits) {
      const terms = await tx.nidhiShareTerms.findFirst({
        where: { id: deposit.shareTermsId, tenantId: scope.tenantId, appType: scope.appType, branchId: deposit.branchId,
          approvedAt: { not: null } },
      });
      const version = deposit.productVersion;
      if (!terms || !version.approvedAt || version.tenantId !== scope.tenantId || version.appType !== scope.appType ||
          version.branchId !== deposit.branchId || version.product.kind !== deposit.kind) {
        throw new Error('NIDHI_SHARE_TRANSFER_APPROVED_TERMS_REQUIRED');
      }
      const minimum = deposit.kind === 'FD' ? terms.minimumFdShares : terms.minimumRdShares;
      if (available - input.shares < minimum) throw new Error('NIDHI_SHARE_TRANSFER_MINIMUM_HOLDING_BLOCKED');
    }

    return tx.nidhiShareTransfer.create({
      data: {
        ...scope,
        requestKey: input.requestKey,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        shares: input.shares,
        status: 'EXECUTED',
        reason: input.reason,
        makerId,
        checkerId: actor.userId,
        approvalDecisionId: input.decisionId,
      },
    });
  });
}

async function readEntityMemberObligations(tx: Tx, actor: Actor, memberProfileId: string) {
  const member = await requireNidhiMember(tx, actor, memberProfileId);
  const scope = { tenantId: actor.tenantId, appType: actor.appType };
  const cif = await tx.customer.findFirstOrThrow({
    where: { ...scope, branchId: actor.branchId, id: member.customerId }, select: { pan: true },
  });
  const pan = cif.pan?.trim().toUpperCase();
  if (!pan || !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) throw new Error('NIDHI_MEMBER_ENTITY_IDENTITY_REQUIRED');

  // Legal-entity obligation check after branch-scoped member authorization. IDs and amounts are never returned.
  const customers = await tx.customer.findMany({
    where: { ...scope, OR: [{ id: member.customerId }, { pan }] }, select: { id: true },
  });
  const customerIds = customers.map(({ id }) => id);
  const profiles = await tx.nidhiMemberProfile.findMany({
    where: { ...scope, customerId: { in: customerIds } }, select: { id: true, membershipStatus: true },
  });
  const profileIds = profiles.map(({ id }) => id);
  const [deposits, activeReservations, pendingPayouts, activeLoans, pendingShares, pendingDividend] = await Promise.all([
    tx.nidhiDepositAccount.findMany({
      where: { ...scope, memberProfileId: { in: profileIds }, status: { notIn: ['closed', 'cancelled', 'rejected'] } },
      select: { branchId: true, kind: true, shareTermsId: true, productVersion: { include: { product: true } } },
    }),
    tx.nidhiDepositReservation.count({
      where: { ...scope, account: { ...scope, memberProfileId: { in: profileIds } }, activeAccountId: { not: null } },
    }),
    tx.nidhiPayoutObligation.count({
      where: { ...scope, memberProfileId: { in: profileIds }, status: { notIn: ['SETTLED', 'CANCELLED'] } },
    }),
    tx.loan.count({
      where: { ...scope, customerId: { in: customerIds }, status: { notIn: ['closed', 'rejected', 'cancelled'] } },
    }),
    tx.nidhiShareApplication.count({
      where: { ...scope, memberProfileId: { in: profileIds },
        subscriptionEvent: { is: { ...scope, reversal: { is: null } } },
        OR: [{ allotment: { is: null } }, { allotment: { event: { reversal: { isNot: null } } } }],
      },
    }),
    tx.nidhiDividendDeclaration.findFirst({
      where: { ...scope, status: 'DECLARED', OR: [
        { entitlements: { equals: Prisma.DbNull } },
        ...profileIds.map((id) => ({ entitlements: { array_contains: { memberProfileId: id } } })),
      ] },
      select: { id: true },
    }),
  ]);
  return { deposits, activeReservations, pendingPayouts, activeLoans, pendingShares, pendingDividend,
    otherActiveMembership: profiles.some((profile) => profile.id !== memberProfileId && profile.membershipStatus === 'approved') };
}

const memberExitSchema = z.object({
  memberProfileId: nidhiReference,
  requestKey: nidhiReference,
  exitType: z.enum(['VOLUNTARY_EXIT', 'DECEASED_TRANSMISSION']),
  claimantName: z.string().trim().min(2).max(191).optional(),
  evidenceHash: nidhiEvidenceHash,
  decisionId: nidhiReference,
}).strict();

export function memberExitIntentRef(actor: Actor, input: Omit<z.infer<typeof memberExitSchema>, 'decisionId'>) {
  return nidhiApprovalIntentRef(actor, 'exitMembership', input.memberProfileId, [
    input.requestKey, input.exitType, input.claimantName ?? null, input.evidenceHash,
  ]);
}

export function executeNidhiMemberExit(actor: Actor, payload: z.input<typeof memberExitSchema>) {
  const input = memberExitSchema.parse(payload);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const existing = await tx.nidhiMemberExit.findUnique({
      where: { tenantId_appType_branchId_memberProfileId_requestKey: { ...scope, memberProfileId: input.memberProfileId, requestKey: input.requestKey } },
    });
    if (existing) {
      if (existing.exitType !== input.exitType || existing.evidenceHash !== input.evidenceHash ||
          existing.claimantName !== (input.claimantName ?? null) || existing.approvalDecisionId !== input.decisionId) {
        throw new Error('NIDHI_MEMBER_EXIT_REQUEST_CONFLICT');
      }
      return existing;
    }

    await lockNidhiMemberAndDeposits(tx, scope, input.memberProfileId, []);
    const makerId = await requireNidhiSandboxDecision(
      tx, actor, input.decisionId, input.memberProfileId, 'exitMembership', memberExitIntentRef(actor, input),
    );
    if (input.exitType !== 'VOLUNTARY_EXIT' || input.claimantName) throw new Error('NIDHI_MEMBER_EXIT_CLAIM_REVIEW_REQUIRED');
    const obligations = await readEntityMemberObligations(tx, actor, input.memberProfileId);
    if (obligations.deposits.length) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_ACTIVE_DEPOSITS');
    if (obligations.activeReservations) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_ACTIVE_RESERVATIONS');
    if (obligations.pendingPayouts) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_PENDING_PAYOUTS');
    if (obligations.pendingDividend) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_PENDING_DIVIDEND');
    if (obligations.activeLoans) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_ACTIVE_LOANS');
    if (obligations.pendingShares) throw new Error('NIDHI_MEMBER_EXIT_BLOCKED_PENDING_SHARES');
    if (obligations.otherActiveMembership) throw new Error('NIDHI_MEMBER_EXIT_IDENTITY_REVIEW_REQUIRED');
    if (await nidhiMemberShareCount(tx, actor, input.memberProfileId) !== 0) {
      throw new Error('NIDHI_MEMBER_EXIT_SHARE_SETTLEMENT_REQUIRED');
    }

    await tx.nidhiMemberProfile.update({
      where: { ...scope, id: input.memberProfileId, membershipStatus: 'approved' },
      data: { membershipStatus: 'exited' },
    });
    return tx.nidhiMemberExit.create({
      data: {
        ...scope,
        memberProfileId: input.memberProfileId,
        requestKey: input.requestKey,
        exitType: input.exitType,
        status: 'COMPLETED',
        evidenceHash: input.evidenceHash,
        makerId,
        checkerId: actor.userId,
        approvalDecisionId: input.decisionId,
      },
    });
  });
}

export const dividendDeclarationSchema = z.object({
  fyCode: z.string().regex(/^FY\d{4}-\d{2}$/),
  resolutionRef: nidhiReference,
  recordDate: z.iso.date(),
  businessDate: z.iso.date(),
  distributableProfit: nidhiMoney,
  dividendRatePct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
  statutoryCapPct: z.string().regex(/^(0|[1-9]\d{0,2})(\.\d{1,6})?$/),
  faceValue: nidhiMoney,
  evidenceHash: nidhiEvidenceHash,
  termsDecisionId: nidhiReference,
  decisionId: nidhiReference,
}).strict();

type DividendInput = z.infer<typeof dividendDeclarationSchema>;
type DividendTerms = Omit<DividendInput, 'termsDecisionId' | 'decisionId'>;

export async function computeNidhiDividendEntitlements(tx: Tx, actor: Actor, input: DividendTerms) {
  const recordDate = depositCalendarDay(input.recordDate);
  if (recordDate > sandboxLedgerBusinessDay(input.businessDate)) throw new Error('NIDHI_DIVIDEND_RECORD_DATE_INVALID');
  const rate = new DepositDecimal(input.dividendRatePct);
  if (rate.lte(0) || rate.gt(input.statutoryCapPct)) throw new Error('NIDHI_DIVIDEND_CAP_EXCEEDED');
  const faceValue = new DepositDecimal(input.faceValue);
  const entity = { tenantId: actor.tenantId, appType: actor.appType };
  const [allotments, transfers] = await Promise.all([
    tx.nidhiShareAllotment.findMany({
      where: { ...entity, allotmentDate: { lte: recordDate }, event: { ...entity, businessDate: { lte: recordDate },
        OR: [{ reversal: { is: null } }, { reversal: { is: { ...entity, businessDate: { gt: recordDate } } } }] } },
      select: { memberProfileId: true, shareCount: true, nominalValue: true, paidAmount: true },
    }),
    tx.nidhiShareTransfer.findMany({
      where: { ...entity, status: 'EXECUTED', createdAt: { lt: startOfBusinessTomorrow(startOfBusinessDate(input.recordDate)) } },
      select: { fromMemberId: true, toMemberId: true, shares: true },
    }),
  ]);
  const balances = new Map<string, number>();
  for (const allotment of allotments) {
    if (!allotment.nominalValue.eq(faceValue) || !allotment.paidAmount.eq(faceValue.times(allotment.shareCount))) {
      throw new Error('NIDHI_DIVIDEND_SHARE_CAPITAL_MISMATCH');
    }
    balances.set(allotment.memberProfileId, (balances.get(allotment.memberProfileId) ?? 0) + allotment.shareCount);
  }
  for (const transfer of transfers) {
    balances.set(transfer.fromMemberId, (balances.get(transfer.fromMemberId) ?? 0) - transfer.shares);
    balances.set(transfer.toMemberId, (balances.get(transfer.toMemberId) ?? 0) + transfer.shares);
  }
  if ([...balances.values()].some((shares) => shares < 0)) throw new Error('NIDHI_DIVIDEND_SHARE_BALANCE_MISMATCH');

  const entitlements = [...balances.entries()].filter(([, shares]) => shares > 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([memberProfileId, shares]) => ({
      memberProfileId, shares,
      grossAmount: faceValue.times(rate).times(shares).div(100).toFixed(2, DepositDecimal.ROUND_HALF_UP),
    }));
  const eligibleShares = entitlements.reduce((sum, row) => sum + row.shares, 0);
  if (!nidhiCount.safeParse(eligibleShares).success) throw new Error('NIDHI_DIVIDEND_NO_ELIGIBLE_SHARES');
  const totalGross = entitlements.reduce((sum, row) => sum.plus(row.grossAmount), new DepositDecimal(0));
  if (totalGross.gt(input.distributableProfit)) throw new Error('NIDHI_DIVIDEND_EXCEEDS_PROFIT');
  if (totalGross.lte(0)) throw new Error('NIDHI_DIVIDEND_ZERO_AMOUNT');
  return { eligibleShares, totalGross: totalGross.toFixed(2), entitlements };
}

export function dividendTermsIntentRef(actor: Actor, terms: DividendTerms, entitlements: Awaited<ReturnType<typeof computeNidhiDividendEntitlements>>) {
  const { fyCode, resolutionRef, recordDate, businessDate, distributableProfit, dividendRatePct, statutoryCapPct, faceValue, evidenceHash } = terms;
  return nidhiApprovalIntentRef(actor, 'payDividend', resolutionRef, [
    fyCode, recordDate, businessDate, distributableProfit, dividendRatePct, statutoryCapPct, faceValue, evidenceHash,
    createHash('sha256').update(JSON.stringify(entitlements)).digest('hex'),
  ]);
}

export function quoteNidhiDividend(actor: Actor, payload: DividendTerms) {
  const terms = dividendDeclarationSchema.omit({ termsDecisionId: true, decisionId: true }).parse(payload);
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    const entitlements = await computeNidhiDividendEntitlements(tx, actor, terms);
    return { ...entitlements, intentRef: dividendTermsIntentRef(actor, terms, entitlements) };
  });
}

export function declareNidhiDividend(
  actor: Actor,
  matrix: NidhiPostingMatrix,
  input: z.input<typeof dividendDeclarationSchema>,
) {
  const parsed = dividendDeclarationSchema.parse(input);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  const rDate = depositCalendarDay(parsed.recordDate);
  const bDate = sandboxLedgerBusinessDay(parsed.businessDate);

  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    await openSandboxLedgerPeriod(tx, actor, bDate);

    const existing = await tx.nidhiDividendDeclaration.findFirst({
      where: { tenantId: scope.tenantId, appType: scope.appType, fyCode: parsed.fyCode, resolutionRef: parsed.resolutionRef },
      include: { declarationEvent: { select: { businessDate: true } } },
    });
    if (existing) {
      if (existing.branchId !== scope.branchId || existing.recordDate.getTime() !== rDate.getTime() ||
          existing.declarationEvent?.businessDate.getTime() !== bDate.getTime() ||
          existing.approvalDecisionId !== parsed.decisionId || existing.termsDecisionId !== parsed.termsDecisionId ||
          existing.evidenceHash !== parsed.evidenceHash || !existing.distributableProfit.eq(parsed.distributableProfit) ||
          !existing.dividendRatePct.eq(parsed.dividendRatePct) || !existing.statutoryCapPct.eq(parsed.statutoryCapPct) ||
          !existing.faceValue.eq(parsed.faceValue)) throw new Error('NIDHI_DIVIDEND_REQUEST_CONFLICT');
      return existing;
    }

    const snapshot = await computeNidhiDividendEntitlements(tx, actor, parsed);
    const makerId = await requireNidhiSandboxDecision(tx, actor, parsed.termsDecisionId, parsed.resolutionRef,
      'payDividend', dividendTermsIntentRef(actor, parsed, snapshot));

    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      kind: 'dividend_declared',
      subjectRef: parsed.resolutionRef,
      sourceRef: `div-decl-${parsed.fyCode.toLowerCase()}-${parsed.resolutionRef}`.slice(0, 128),
      sequence: 1,
      businessDate: parsed.businessDate,
      decisionId: parsed.decisionId,
      components: { gross: snapshot.totalGross },
    });

    return tx.nidhiDividendDeclaration.create({
      data: {
        ...scope,
        fyCode: parsed.fyCode,
        resolutionRef: parsed.resolutionRef,
        recordDate: rDate,
        distributableProfit: parsed.distributableProfit,
        dividendRatePct: parsed.dividendRatePct,
        statutoryCapPct: parsed.statutoryCapPct,
        eligibleShares: snapshot.eligibleShares,
        faceValue: parsed.faceValue,
        totalGross: snapshot.totalGross,
        status: 'DECLARED',
        makerId,
        checkerId: actor.userId,
        approvalDecisionId: parsed.decisionId,
        termsDecisionId: parsed.termsDecisionId,
        evidenceHash: parsed.evidenceHash,
        entitlements: snapshot.entitlements,
        declarationEventId: event.id,
      },
    });
  });
}

export async function listNidhiShareLifecycle(actor: Actor) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return prisma.$transaction(async (tx) => {
    await assertSandboxPolicyAuthority(tx, actor, 'evaluate');
    const [certificates, transfers, dividends] = await Promise.all([
      tx.nidhiShareCertificate.findMany({ where: scope, orderBy: { issuedAt: 'desc' }, take: 25 }),
      tx.nidhiShareTransfer.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 25 }),
      tx.nidhiDividendDeclaration.findMany({ where: scope, orderBy: { createdAt: 'desc' }, take: 25 }),
    ]);
    return {
      certificates: certificates.map((c) => ({
        id: c.id, kind: 'CERTIFICATE' as const, reference: c.serialNumber,
        detail: `${c.distinctiveFrom}-${c.distinctiveTo} (${c.shareCount})`,
        amount: '0.00', status: c.status, date: c.issuedAt.toISOString().slice(0, 10),
      })),
      transfers: transfers.map((t) => ({
        id: t.id, kind: 'TRANSFER' as const, reference: t.requestKey,
        detail: `${t.fromMemberId} -> ${t.toMemberId} (${t.shares})`,
        amount: '0.00', status: t.status, date: t.createdAt.toISOString().slice(0, 10),
      })),
      dividends: dividends.map((d) => ({
        id: d.id, kind: 'DIVIDEND' as const, reference: `${d.fyCode} / ${d.resolutionRef}`,
        detail: `${d.eligibleShares} shares @ ${d.dividendRatePct.toFixed(2)}%`,
        amount: d.totalGross.toFixed(2), status: d.status, date: d.recordDate.toISOString().slice(0, 10),
      })),
    };
  });
}
