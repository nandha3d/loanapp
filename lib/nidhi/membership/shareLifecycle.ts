import { createHash } from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import prisma from '@/lib/db';
import {
  lockSandboxLedger,
  openSandboxLedgerPeriod,
  postNidhiSandboxEventInTx,
  requireNidhiSandboxDecision,
  runNidhiLedgerTransaction,
  sandboxLedgerBusinessDay,
} from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { nidhiApprovalIntentRef, nidhiEvidenceHash, nidhiMoney, nidhiReference } from '../approvalIntent';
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
    if (existingSerial) return existingSerial;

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
  input: { requestKey: string; fromMemberId: string; toMemberId: string; shares: number },
) {
  return nidhiApprovalIntentRef(actor, 'transferShares', input.fromMemberId, [
    input.requestKey,
    input.fromMemberId,
    input.toMemberId,
    input.shares,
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
    minimumRequiredShares: number;
    decisionId: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  if (input.fromMemberId === input.toMemberId || input.shares <= 0) {
    throw new Error('NIDHI_SHARE_TRANSFER_INVALID');
  }
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const existing = await tx.nidhiShareTransfer.findUnique({
      where: { tenantId_appType_branchId_requestKey: { ...scope, requestKey: input.requestKey } },
    });
    if (existing) return existing;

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

    const activeDeposits = await tx.nidhiDepositAccount.count({
      where: { ...scope, memberProfileId: input.fromMemberId, status: { in: ['approval_pending', 'funding_pending', 'active', 'matured', 'closing'] } },
    });
    if (activeDeposits > 0 && available - input.shares < input.minimumRequiredShares) {
      throw new Error('NIDHI_SHARE_TRANSFER_MINIMUM_HOLDING_BLOCKED');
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

async function checkMemberObligationsInTx(tx: Tx, scope: Pick<Actor, 'tenantId' | 'appType' | 'branchId'>, memberProfileId: string) {
  const [deposits, reservations, pendingPayouts, member] = await Promise.all([
    tx.nidhiDepositAccount.count({
      where: { ...scope, memberProfileId, status: { in: ['approval_pending', 'funding_pending', 'active', 'matured', 'closing'] } },
    }),
    tx.nidhiDepositReservation.count({
      where: { ...scope, account: { memberProfileId }, status: { in: ['RESERVED', 'ACTIVE'] } },
    }),
    tx.nidhiPayoutObligation.count({
      where: { ...scope, memberProfileId, status: { in: ['DUE', 'APPROVED', 'SUBMITTED', 'UNKNOWN', 'RETURNED'] } },
    }),
    tx.nidhiMemberProfile.findFirstOrThrow({ where: { id: memberProfileId, ...scope }, select: { customerId: true } }),
  ]);
  const activeLoans = await tx.loan.count({
    where: { tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, customerId: member.customerId, status: { in: ['active', 'overdue', 'pending_approval', 'npa'] } },
  });
  if (deposits > 0) return 'ACTIVE_DEPOSITS';
  if (reservations > 0) return 'ACTIVE_RESERVATIONS';
  if (pendingPayouts > 0) return 'PENDING_PAYOUTS';
  if (activeLoans > 0) return 'ACTIVE_LOANS';
  return null;
}

export function executeNidhiMemberExit(
  actor: Actor,
  input: {
    memberProfileId: string;
    requestKey: string;
    exitType: 'VOLUNTARY_EXIT' | 'DECEASED_TRANSMISSION';
    claimantName?: string;
    evidenceHash: string;
    decisionId: string;
  },
) {
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'check');
    const existing = await tx.nidhiMemberExit.findUnique({
      where: { tenantId_appType_branchId_memberProfileId_requestKey: { ...scope, memberProfileId: input.memberProfileId, requestKey: input.requestKey } },
    });
    if (existing) return existing;

    await lockNidhiMemberAndDeposits(tx, scope, input.memberProfileId, []);
    const blocker = await checkMemberObligationsInTx(tx, scope, input.memberProfileId);
    if (blocker) throw new Error(`NIDHI_MEMBER_EXIT_BLOCKED_${blocker}`);

    return tx.nidhiMemberExit.create({
      data: {
        ...scope,
        memberProfileId: input.memberProfileId,
        requestKey: input.requestKey,
        exitType: input.exitType,
        status: 'COMPLETED',
        claimantName: input.claimantName ?? null,
        evidenceHash: input.evidenceHash,
        makerId: actor.userId,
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
  decisionId: nidhiReference,
}).strict();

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

    const existing = await tx.nidhiDividendDeclaration.findUnique({
      where: { tenantId_appType_branchId_fyCode_resolutionRef: { ...scope, fyCode: parsed.fyCode, resolutionRef: parsed.resolutionRef } },
    });
    if (existing) return existing;

    if (new DepositDecimal(parsed.dividendRatePct).gt(parsed.statutoryCapPct)) {
      throw new Error('NIDHI_DIVIDEND_CAP_EXCEEDED');
    }

    const allotments = await tx.nidhiShareAllotment.findMany({
      where: { ...scope, createdAt: { lte: new Date(rDate.getTime() + 86_400_000 - 1) }, event: { reversal: { is: null } } },
      select: { memberProfileId: true, shareCount: true },
    });
    const eligibleShares = allotments.reduce((s, a) => s + a.shareCount, 0);
    if (eligibleShares <= 0) throw new Error('NIDHI_DIVIDEND_NO_ELIGIBLE_SHARES');

    const totalGross = new DepositDecimal(eligibleShares)
      .times(parsed.faceValue)
      .times(parsed.dividendRatePct)
      .div(100)
      .toDecimalPlaces(2, DepositDecimal.ROUND_HALF_UP);

    if (totalGross.gt(parsed.distributableProfit)) {
      throw new Error('NIDHI_DIVIDEND_EXCEEDS_PROFIT');
    }

    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, {
      kind: 'dividend_declared',
      subjectRef: parsed.resolutionRef,
      sourceRef: `div-decl-${parsed.fyCode.toLowerCase()}-${parsed.resolutionRef}`.slice(0, 128),
      sequence: 1,
      businessDate: parsed.businessDate,
      decisionId: parsed.decisionId,
      components: { gross: totalGross.toFixed(2) },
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
        eligibleShares,
        faceValue: parsed.faceValue,
        totalGross: totalGross.toFixed(2),
        status: 'DECLARED',
        makerId: actor.userId,
        checkerId: actor.userId,
        approvalDecisionId: parsed.decisionId,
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
