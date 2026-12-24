import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { getAgentRouteIds } from '@/lib/access';
import { canAgentAccessCustomer } from '@/lib/loanPolicy';
import { buildCollectionIdempotencyKey, getCollectionSubmissionBlockReason, getLoanCollectionBlockReason } from '@/lib/collectionPolicy';
import { getSetting } from '@/lib/tenant';
import { recordPaymentLedger } from '@/lib/paymentService';
import { reallocateLoanRepayments } from '@/lib/repayments';
import { creditCollection } from '@/lib/wallet';
import { startOfBusinessDayUtc } from '@/lib/businessTime';

type Tx = Prisma.TransactionClient;

function startOfDay(value?: string | Date | null): Date {
  if (!value) return startOfBusinessDayUtc();
  const d = new Date(value);
  if (isNaN(d.getTime())) return startOfBusinessDayUtc();
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) {
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
  }
  return startOfBusinessDayUtc(d);
}

type CollectibleInstalment = {
  id: string;
  instalmentNo: number;
  dueDate: Date | string;
  dueAmount: Prisma.Decimal | number | string;
  receivedAmount: Prisma.Decimal | number | string | null;
  status: string;
};

function sameBusinessDay(a: Date | string, b: Date): boolean {
  return startOfDay(a).getTime() === b.getTime();
}

function remainingCollectibleFromInstalments(instalments: CollectibleInstalment[]): number {
  const totalDue = instalments.reduce((sum, inst) => sum + Number(inst.dueAmount), 0);
  const totalReceived = instalments.reduce((sum, inst) => sum + Number(inst.receivedAmount ?? 0), 0);
  return Math.max(0, totalDue - totalReceived);
}

async function getLoanRemainingCollectible(tx: Tx, loanId: string): Promise<number> {
  const instalments = await tx.instalment.findMany({
    where: { loanId, status: { not: 'waived' } },
    select: { id: true, instalmentNo: true, dueDate: true, dueAmount: true, receivedAmount: true, status: true },
  });
  return remainingCollectibleFromInstalments(instalments);
}

function pickActualCollectionInstalment(
  instalments: CollectibleInstalment[],
  collectionDate: Date,
): CollectibleInstalment | null {
  const byDate = [...instalments].sort((a, b) => {
    const dueDelta = startOfDay(a.dueDate).getTime() - startOfDay(b.dueDate).getTime();
    if (dueDelta !== 0) return dueDelta;
    return a.instalmentNo - b.instalmentNo;
  });
  const dueOnCollectionDate = byDate.find((inst) => sameBusinessDay(inst.dueDate, collectionDate));
  if (dueOnCollectionDate) return dueOnCollectionDate;

  const open = byDate.filter((inst) => Number(inst.dueAmount) > Number(inst.receivedAmount ?? 0));
  return open.find((inst) => startOfDay(inst.dueDate).getTime() < collectionDate.getTime())
    ?? open[0]
    ?? byDate[0]
    ?? null;
}

/** Optional GPS capture stamped onto the collection entry (mCollect route runs). */
export type CollectionGpsCapture = {
  latitude?: number | null;
  longitude?: number | null;
  gpsAccuracy?: number | null;
  gpsTimestamp?: Date | null;
  gpsAltitude?: number | null;
  locationStatus?: string | null;
};

export type RecordCollectionInput = {
  tenantId: string;
  appType: string;
  agentId: string;
  instalment: {
    id: string;
    loanId: string;
    instalmentNo: number;
    dueAmount: Prisma.Decimal | number | string;
    receivedAmount: Prisma.Decimal | number | string | null;
    collectionEntryId?: string | null;
    loan: { customerId: string; branchId: string | null; customer: { routeId: string | null } };
  };
  amount: number;
  paymentMode: string;
  idempotencyKey: string;
  collectionDate?: string | Date | null;
  /** 'verified' for QR/approved-photo, 'pending' for unverified cash. */
  verificationStatus?: string;
  remarks?: string | null;
  /**
   * Stream tag: 'field' (default, legacy) | 'route_run' | 'self_pay_upi'.
   * Lets reports separate agent-cash from digital collection. Defaults preserve
   * existing behaviour for every current caller.
   */
  source?: string;
  /** Batch run this entry belongs to (mCollect-A). */
  runId?: string | null;
  /**
   * Credit the collecting agent's cash float (cash now in hand). Default false
   * to keep the existing QR/proof caller's behaviour byte-for-byte. Route runs
   * pass true for cash lines; self-pay never credits agent float.
   */
  creditFloat?: boolean;
  /** Optional GPS capture for field collection. */
  gps?: CollectionGpsCapture | null;
  /**
   * Loan-level fast path: the caller runs the expensive loan reallocation,
   * daily-rollup recompute and float credit once after the actual-date write.
   * Single-instalment callers leave these unset.
   */
  skipReallocate?: boolean;
  skipRollup?: boolean;
  /**
   * Prefetched decision for whether cash collection must wait for customer
   * confirmation (agent-only). When provided, skips the per-call user lookup.
   */
  forceConfirmation?: boolean;
  /**
   * Prefetched tenant setting `upi_manual_verification` ('true' = admin must
   * verify UPI by hand). When undefined, looked up per call. Manual mode is
   * OFF by default — UPI/online entries auto-verify and credit the account
   * immediately, exactly like the admin "Credited to Account" button.
   */
  upiManualVerification?: boolean;
  /**
   * Actual-view collection: keep the entered amount on this instalment row even
   * when it exceeds the row's scheduled due. Used by loan-level/today-date
   * payments; callers must cap the amount at loan level before passing it in.
   */
  allowOverpayment?: boolean;
  maxAppliedAmount?: number;
};

/**
 * Records a collection against ONE instalment (actual mode — no redistribution).
 * By default it is capped at the instalment's remaining due; actual-date
 * collection callers can opt into overpayment on the selected row after capping
 * at loan level. Ensures the agent's DailyCollection,
 * writes the CollectionEntry + Payment ledger, updates the instalment, and
 * reallocates loan status. Returns the created entry id and the applied amount.
 * Shared by the cash, approved-photo, and QR collection paths.
 */
export async function recordCollection(
  tx: Tx,
  input: RecordCollectionInput,
): Promise<{ entryId: string; applied: number; created: boolean }> {
  const { tenantId, appType, agentId, instalment, amount, paymentMode, idempotencyKey } = input;
  const today = startOfDay(input.collectionDate);

  // Idempotency: if this exact entry already exists, return it.
  const existing = await tx.collectionEntry.findFirst({
    where: { idempotencyKey, tenantId },
    select: { id: true, receivedAmount: true },
  });
  if (existing) return { entryId: existing.id, applied: Number(existing.receivedAmount), created: false };

  const daily = await tx.dailyCollection.upsert({
    where: {
      tenantId_appType_agentId_date: {
        tenantId,
        appType,
        agentId,
        date: today,
      },
    },
    update: {},
    create: {
      tenantId,
      appType,
      agentId,
      branchId: instalment.loan.branchId,
      routeId: instalment.loan.customer.routeId,
      date: today,
      totalExpected: 0,
      totalCollected: 0,
      entriesCount: 0,
      status: 'open',
    },
    select: { id: true },
  });

  const room = Math.max(
    0,
    Number(instalment.dueAmount) - Number(instalment.receivedAmount ?? 0),
  );
  const maxAppliedAmount = input.maxAppliedAmount == null
    ? amount
    : Math.max(0, Number(input.maxAppliedAmount));
  if (input.allowOverpayment) {
    if (maxAppliedAmount <= 0) throw new Error('already_paid: loan fully collected');
  } else if (room <= 0) {
    throw new Error('already_paid: instalment fully collected');
  }
  const applied = input.allowOverpayment
    ? Math.min(amount, maxAppliedAmount)
    : Math.min(amount, room);

  const gps = input.gps ?? null;

  // feeConfirmationMandatory is an AGENT-only toggle. Only force customer
  // confirmation when the collector is actually an agent — admins/managers
  // collecting keep their original privilege (no mandatory confirmation).
  // Loan-level callers prefetch this once and pass `forceConfirmation`.
  let forceConfirmation = input.forceConfirmation;
  if (forceConfirmation === undefined) {
    const agent = await tx.user.findUnique({
      where: { id: agentId },
      select: { role: true, feeConfirmationMandatory: true },
    });
    forceConfirmation = agent?.role === 'agent' && !!agent?.feeConfirmationMandatory;
  }

  let verificationStatus = input.verificationStatus ?? 'pending';
  if (paymentMode === 'cash' && forceConfirmation && verificationStatus === 'pending') {
    verificationStatus = 'pending_confirmation';
  }

  // UPI/online auto-verify: unless the tenant opted into manual verification,
  // a digital payment is verified at collection time and credited to the
  // account ledger right away (same as the dashboard verify button). Only
  // applies when the caller didn't already decide the status (QR proof etc.
  // pass 'verified' explicitly and handle their own posting).
  let autoVerifiedUpi = false;
  if ((paymentMode === 'upi' || paymentMode === 'online') && verificationStatus === 'pending') {
    let manual = input.upiManualVerification;
    if (manual === undefined) {
      manual = (await getSetting(tenantId, 'upi_manual_verification', 'false')) === 'true';
    }
    if (!manual) {
      verificationStatus = 'verified';
      autoVerifiedUpi = true;
    }
  }

  const entry = await tx.collectionEntry.create({
    data: {
      tenantId,
      idempotencyKey,
      collectionId: daily.id,
      customerId: instalment.loan.customerId,
      loanId: instalment.loanId,
      dueAmount: Number(instalment.dueAmount),
      receivedAmount: applied,
      paymentMode,
      remarks: input.remarks ?? null,
      agentId,
      verificationStatus,
      source: input.source ?? 'field',
      runId: input.runId ?? null,
      lat: gps?.latitude ?? null,
      lng: gps?.longitude ?? null,
      gpsAccuracyM: gps?.gpsAccuracy ?? null,
      gpsCapturedAt: gps?.gpsTimestamp ?? null,
      gpsAltitude: gps?.gpsAltitude ?? null,
      locationStatus: gps?.locationStatus ?? 'not_captured',
    },
    select: { id: true },
  });

  await recordPaymentLedger(tx, {
    tenantId,
    loanId: instalment.loanId,
    instalmentId: instalment.id,
    amount: applied,
    paymentMode,
  });

  // Credit the account for auto-verified digital payments — byte-for-byte what
  // the manual "Credited to Account" verification writes.
  if (autoVerifiedUpi) {
    await tx.accountEntry.create({
      data: {
        tenantId,
        appType,
        entryDate: new Date(),
        type: 'collection',
        category: 'upi',
        amount: applied,
        description: `Auto-verified UPI collection (entry ${entry.id})`,
        referenceId: entry.id,
        referenceType: 'payment',
        createdBy: agentId,
        branchId: instalment.loan.branchId,
      },
    });
  }

  await tx.instalment.update({
    where: { id: instalment.id },
    data: {
      receivedAmount: { increment: applied },
      receivedAt: new Date(),
      ...(!instalment.collectionEntryId ? { collectionEntryId: entry.id } : {}),
    },
  });

  // Loan reallocation + daily rollup are O(n) each. Loan-level callers can
  // defer both and run them once after the actual-date write.
  if (!input.skipReallocate) {
    await reallocateLoanRepayments(tx, instalment.loanId);
  }

  if (!input.skipRollup) {
    const all = await tx.collectionEntry.findMany({
      where: { collectionId: daily.id },
      select: { receivedAmount: true, dueAmount: true },
    });
    await tx.dailyCollection.update({
      where: { id: daily.id },
      data: {
        totalCollected: all.reduce((s, e) => s + Number(e.receivedAmount), 0),
        totalExpected: all.reduce((s, e) => s + Number(e.dueAmount), 0),
        entriesCount: all.length,
      },
    });
  }

  // Cash-in-hand: a collecting agent now holds this cash -> credit their float.
  // Best-effort so a missing wallet table never breaks collection (mirrors the
  // v1 collection route). Self-pay callers pass creditFloat=false.
  if (input.creditFloat) {
    try {
      await creditCollection(tx, { tenantId, appType, agentId, amount: applied, entryId: entry.id });
    } catch (err) {
      console.error('[wallet] collection credit failed:', err);
    }
  }

  return { entryId: entry.id, applied, created: true };
}

export type CollectionActor = {
  tenantId: string;
  appType: string;
  userId: string;
  branchId: string | null;
  role: string;
};

export type SubmitCollectionEntryInput = {
  instalmentId: string;
  receivedAmount: number;
  paymentMode?: string;
  remarks?: string | null;
  collectionDate?: string | Date | null;
  idempotencyKey?: string;
  gps?: CollectionGpsCapture | null;
};

export type SubmitCollectionEntryOptions = {
  enforceBranchScope?: boolean;
  writeAudit?: boolean;
  appendDirectPaymentRemark?: boolean;
};

export async function submitCollectionEntry(
  actor: CollectionActor,
  input: SubmitCollectionEntryInput,
  options: SubmitCollectionEntryOptions = {},
) {
  const instalmentId = String(input.instalmentId || '');
  const receivedAmount = Number(input.receivedAmount);
  const paymentMode = String(input.paymentMode || 'cash');
  if (!instalmentId || !Number.isFinite(receivedAmount) || receivedAmount <= 0) {
    throw new Error('invalid_amount');
  }

  const instalment = await prisma.instalment.findUnique({
    where: { id: instalmentId },
    include: { loan: { include: { customer: true } } },
  });
  if (
    !instalment ||
    instalment.loan.tenantId !== actor.tenantId ||
    instalment.loan.appType !== actor.appType
  ) {
    throw new Error('not_found');
  }

  const block = getCollectionSubmissionBlockReason({
    loanStatus: instalment.loan.status,
    dueAmount: Number(instalment.dueAmount),
    receivedAmount: Number(instalment.receivedAmount || 0),
  });
  if (block) throw new Error(`already_paid: ${block}`);

  if (options.enforceBranchScope && actor.branchId && instalment.loan.branchId !== actor.branchId) {
    throw new Error('forbidden');
  }
  if (actor.role === 'agent') {
    // Match the read-side scope (buildAgentCustomerAccessWhere): an agent may
    // collect for a customer assigned directly to them OR on one of their
    // routes. Route-only here wrongly rejected directly-assigned customers.
    const routeIds = await getAgentRouteIds(actor.userId);
    if (!canAgentAccessCustomer(instalment.loan.customer, routeIds, actor.userId)) {
      throw new Error('forbidden');
    }
  }

  const collectionDate = startOfDay(input.collectionDate);
  const idempotencyKey =
    input.idempotencyKey ??
    buildCollectionIdempotencyKey({
      tenantId: actor.tenantId,
      agentId: actor.userId,
      instalmentId,
      receivedAmount,
      paymentMode,
      collectionDate,
    });

  const allocationRemark = `Direct payment for instalment #${instalment.instalmentNo} (+₹${receivedAmount})`;
  const remarks = options.appendDirectPaymentRemark
    ? [input.remarks ?? null, allocationRemark].filter(Boolean).join(' | ')
    : input.remarks ?? null;

  const result = await prisma.$transaction(async (tx) => {
    const remaining = await getLoanRemainingCollectible(tx, instalment.loanId);
    const amountToRecord = Math.min(receivedAmount, remaining);
    const rec = await recordCollection(tx, {
      tenantId: actor.tenantId,
      appType: actor.appType,
      agentId: actor.userId,
      instalment,
      amount: amountToRecord,
      paymentMode,
      idempotencyKey,
      collectionDate,
      remarks,
      creditFloat: true,
      gps: input.gps ?? null,
      allowOverpayment: true,
      maxAppliedAmount: amountToRecord,
    });

    const entry = await tx.collectionEntry.findUnique({ where: { id: rec.entryId } });
    if (!entry) throw new Error('collection_entry_not_found');

    if (options.writeAudit && rec.created) {
      await tx.auditLog.create({
        data: {
          tenantId: actor.tenantId,
          userId: actor.userId,
          action: 'create',
          entityType: 'collection',
          entityId: entry.id,
          newValue: JSON.stringify({ instalmentId, receivedAmount, paymentMode, allocation: allocationRemark }),
        },
      });
    }

    return { entry, applied: rec.applied, created: rec.created };
  });

  // Notify admins of the collection via push notification (fire-and-forget per NOTIF-1)
  if (result.applied > 0) {
    void (async () => {
      try {
        const { notifyApprovers } = await import('@/lib/notify/approvers');
        const [customer, collector] = await Promise.all([
          prisma.customer.findUnique({
            where: { id: instalment.loan.customerId },
            select: { name: true, customerCode: true, profilePhoto: true },
          }),
          prisma.user.findUnique({
            where: { id: actor.userId },
            select: { name: true },
          }),
        ]);
        const custName = customer?.name || 'Customer';
        const agentName = collector?.name || 'Agent';
        const formattedAmt = `₹${Number(result.applied).toLocaleString('en-IN')}`;
        await notifyApprovers({
          tenantId: actor.tenantId,
          branchId: instalment.loan.branchId,
          requesterBranchId: actor.branchId,
          requesterRole: actor.role,
          appType: actor.appType,
          type: 'collection_received',
          icon: customer?.profilePhoto || null,
          title: `Payment Collected: ${formattedAmt}`,
          message: `Collected ${formattedAmt} from ${custName} by ${agentName}`,
          link: '/route-tracker',
          data: {
            amount: String(result.applied),
            customerName: custName,
            agentName,
            customerId: instalment.loan.customerId,
            loanId: instalment.loanId,
            collectionEntryId: result.entry.id,
          },
        });
        // The customer's agent, when someone else took the money.
        const { notifyPaymentReceived } = await import('@/lib/notify/staffAlerts');
        await notifyPaymentReceived({
          tenantId: actor.tenantId,
          appType: actor.appType,
          loanId: instalment.loanId,
          amount: result.applied,
          collectedByUserId: actor.userId,
          dedupeId: result.entry.id,
        });
      } catch (err) {
        console.error('[submitCollectionEntry] notify collection failed:', err);
      }
    })();
  }

  return { ...result, instalment };
}

export type ActualLoanCollectionInput = {
  loanId: string;
  amount: number;
  paymentMode?: string;
  remarks?: string | null;
  collectionDate?: string | Date | null;
  expectedLoanVersion?: string;
  /** Shared by online submission and any replay of the same action. */
  idempotencyKey?: string;
  gps?: CollectionGpsCapture | null;
};

export type ActualLoanCollectionResult = {
  replayed?: boolean;
  posted: { instalmentId: string; instalmentNo: number; applied: number }[];
  applied: number;
  leftover: number;
  entryId?: string | null;
  customerId?: string;
  branchId?: string | null;
};

/**
 * Collects ONE payment and records it on the collection-date instalment for the
 * Actual schedule. It does not split the money across overdue rows; the
 * Distributed schedule remains a display-only projection of total received.
 *
 * Example: customer owes ₹500 overdue + ₹100 today and pays ₹300 today →
 * today's row receives ₹300 in Actual; Distributed can show how that ₹300 would
 * cover older dues.
 *
 * Runs in ONE transaction. Reuses `recordCollection`, so ledger, daily rollup,
 * wallet float, and loan reallocation behave exactly as a normal collection.
 * Idempotent: replaying the same payment reuses the same collection key.
 */
export async function recordActualLoanCollection(
  actor: CollectionActor,
  input: ActualLoanCollectionInput,
  options: { enforceBranchScope?: boolean } = {},
): Promise<ActualLoanCollectionResult> {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('invalid_amount');
  const paymentMode = String(input.paymentMode || 'cash');

  const loan = await prisma.loan.findUnique({
    where: { id: input.loanId },
    include: { customer: true },
  });
  if (!loan || loan.tenantId !== actor.tenantId || loan.appType !== actor.appType) {
    throw new Error('not_found');
  }

  if (options.enforceBranchScope && actor.branchId && loan.branchId !== actor.branchId) {
    throw new Error('forbidden');
  }
  if (actor.role === 'agent') {
    const routeIds = await getAgentRouteIds(actor.userId);
    if (!canAgentAccessCustomer(loan.customer, routeIds, actor.userId)) {
      throw new Error('forbidden');
    }
  }

  const collectionDate = startOfDay(input.collectionDate);

  if (input.idempotencyKey) {
    const existing = await prisma.collectionEntry.findFirst({
      where: {
        tenantId: actor.tenantId,
        idempotencyKey: input.idempotencyKey,
      },
      include: {
        instalment: { select: { id: true, instalmentNo: true } },
      },
    });
    if (existing) {
      if (existing.loanId !== loan.id || existing.agentId !== actor.userId || existing.paymentMode !== paymentMode) {
        throw new Error('loan_changed');
      }
      return {
        replayed: true,
        posted: existing.instalment ? [{
          instalmentId: existing.instalment.id,
          instalmentNo: existing.instalment.instalmentNo,
          applied: Number(existing.receivedAmount),
        }] : [],
        applied: Number(existing.receivedAmount),
        leftover: Math.max(0, amount - Number(existing.receivedAmount)),
        entryId: existing.id,
        customerId: loan.customerId,
        branchId: loan.branchId,
      };
    }
  }

  const loanBlock = getLoanCollectionBlockReason(loan.status);
  if (loanBlock) throw new Error(`already_paid: ${loanBlock}`);

  // Prefetch the agent-only confirmation decision ONCE (avoids a user lookup per
  // instalment inside the transaction).
  const collector = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: { role: true, feeConfirmationMandatory: true },
  });
  const forceConfirmation = collector?.role === 'agent' && !!collector?.feeConfirmationMandatory;

  // Prefetch the UPI manual-verification setting once for the whole batch.
  const upiManualVerification =
    (await getSetting(actor.tenantId, 'upi_manual_verification', 'false')) === 'true';

  const result = await prisma.$transaction(
    async (tx) => {
      if (input.expectedLoanVersion) {
        const rows = await tx.$queryRaw<Array<{ updated_at: Date }>>`
          SELECT updated_at FROM loans WHERE id = ${input.loanId} AND tenant_id = ${actor.tenantId}
          AND app_type = ${actor.appType} AND deleted_at IS NULL FOR UPDATE`;
        if (rows[0]?.updated_at.getTime() !== Date.parse(input.expectedLoanVersion)) throw new Error('loan_changed');
        if (actor.role === 'agent') {
          const { buildAgentCustomerAccessWhere } = await import('@/lib/loanPolicy');
          const assigned = await tx.customer.findFirst({
            where: { id: loan.customerId, tenantId: actor.tenantId, appType: actor.appType, deletedAt: null,
              AND: [buildAgentCustomerAccessWhere({ userId: actor.userId })] },
            select: { id: true },
          });
          if (!assigned) throw new Error('forbidden');
        }
      }
      const instalments = await tx.instalment.findMany({
        where: { loanId: input.loanId },
        include: { loan: { include: { customer: { select: { routeId: true } } } } },
        orderBy: [{ dueDate: 'asc' }, { instalmentNo: 'asc' }],
      });

      const payable = instalments.filter((inst) => inst.status !== 'waived');
      const loanRemaining = remainingCollectibleFromInstalments(payable);
      const amountToRecord = Math.min(amount, loanRemaining);
      if (amountToRecord <= 0) throw new Error('already_paid: loan fully collected');
      const targetInstalment = pickActualCollectionInstalment(payable, collectionDate);
      if (!targetInstalment) throw new Error('already_paid: nothing to collect');

      const posted: ActualLoanCollectionResult['posted'] = [];
      let dailyId: string | null = null;
      let firstEntryId: string | null = null;
      let cashApplied = 0;
      const idempotencyKey = input.idempotencyKey
        ?? buildCollectionIdempotencyKey({
            tenantId: actor.tenantId,
            agentId: actor.userId,
            instalmentId: targetInstalment.id,
            receivedAmount: amountToRecord,
            paymentMode,
            collectionDate,
          });

      const rec = await recordCollection(tx, {
        tenantId: actor.tenantId,
        appType: actor.appType,
        agentId: actor.userId,
        instalment: targetInstalment as never,
        amount: amountToRecord,
        paymentMode,
        idempotencyKey,
        collectionDate,
        remarks: input.remarks ?? null,
        creditFloat: false,
        forceConfirmation,
        upiManualVerification,
        skipReallocate: true,
        skipRollup: true,
        gps: input.gps ?? null,
        allowOverpayment: true,
        maxAppliedAmount: amountToRecord,
      });
      posted.push({
        instalmentId: targetInstalment.id,
        instalmentNo: targetInstalment.instalmentNo,
        applied: rec.applied,
      });
      if (rec.created) {
        firstEntryId = rec.entryId;
        cashApplied = rec.applied;
      }

      // Run the deferred work exactly once.
      await reallocateLoanRepayments(tx, input.loanId);

      const daily = await tx.dailyCollection.findUnique({
        where: {
          tenantId_appType_agentId_date: {
            tenantId: actor.tenantId,
            appType: actor.appType,
            agentId: actor.userId,
            date: collectionDate,
          },
        },
        select: { id: true },
      });
      dailyId = daily?.id ?? null;
      if (dailyId) {
        const all = await tx.collectionEntry.findMany({
          where: { collectionId: dailyId },
          select: { receivedAmount: true, dueAmount: true },
        });
        await tx.dailyCollection.update({
          where: { id: dailyId },
          data: {
            totalCollected: all.reduce((s, e) => s + Number(e.receivedAmount), 0),
            totalExpected: all.reduce((s, e) => s + Number(e.dueAmount), 0),
            entriesCount: all.length,
          },
        });
      }

      // Credit the collecting agent's float once with the whole cash amount.
      if (cashApplied > 0 && firstEntryId) {
        try {
          await creditCollection(tx, {
            tenantId: actor.tenantId,
            appType: actor.appType,
            agentId: actor.userId,
            amount: cashApplied,
            entryId: firstEntryId,
          });
        } catch (err) {
          console.error('[wallet] actual collection credit failed:', err);
        }
      }

      return {
        posted,
        applied: rec.applied,
        leftover: Math.max(0, amount - rec.applied),
        entryId: firstEntryId,
        customerId: loan.customerId,
        branchId: loan.branchId,
      };
    },
    { timeout: 30000, maxWait: 15000 },
  );

  // Notify admins of the actual collection via push notification (fire-and-forget per NOTIF-1)
  if (result.applied > 0) {
    const targetCustomerId = loan.customerId;
    const targetBranchId = loan.branchId;
    void (async () => {
      try {
        const { notifyApprovers } = await import('@/lib/notify/approvers');
        const [customer, collector] = await Promise.all([
          prisma.customer.findUnique({
            where: { id: targetCustomerId },
            select: { name: true, customerCode: true, profilePhoto: true },
          }),
          prisma.user.findUnique({
            where: { id: actor.userId },
            select: { name: true },
          }),
        ]);
        const custName = customer?.name || 'Customer';
        const agentName = collector?.name || 'Agent';
        const formattedAmt = `₹${Number(result.applied).toLocaleString('en-IN')}`;
        await notifyApprovers({
          tenantId: actor.tenantId,
          branchId: targetBranchId,
          requesterBranchId: actor.branchId,
          requesterRole: actor.role,
          appType: actor.appType,
          type: 'collection_received',
          icon: customer?.profilePhoto || null,
          title: `Payment Collected: ${formattedAmt}`,
          message: `Collected ${formattedAmt} from ${custName} by ${agentName}`,
          link: '/route-tracker',
          data: {
            amount: String(result.applied),
            customerName: custName,
            agentName,
            customerId: targetCustomerId,
            loanId: input.loanId,
            collectionEntryId: result.entryId ?? '',
          },
        });
        // The customer's agent, when someone else took the money.
        const { notifyPaymentReceived } = await import('@/lib/notify/staffAlerts');
        await notifyPaymentReceived({
          tenantId: actor.tenantId,
          appType: actor.appType,
          loanId: input.loanId,
          amount: result.applied,
          collectedByUserId: actor.userId,
          dedupeId: result.entryId ?? `${input.loanId}:${Date.now()}`,
        });
      } catch (err) {
        console.error('[recordActualLoanCollection] notify collection failed:', err);
      }
    })();
  }

  return result;
}

export type CorrectInstalmentPaymentInput = {
  instalmentId: string;
  correctedAmount: number;
  paymentMode?: string | null;
  remarks?: string | null;
};

export type CorrectInstalmentPaymentResult = {
  instalmentId: string;
  loanId: string;
  loanCode?: string;
  previousAmount: number;
  correctedAmount: number;
  delta: number;
  status: string;
};

/**
 * Corrects / updates the collected payment amount on an instalment.
 * Runs inside caller's transaction.
 *
 * Distinct from submitCollectionEntry:
 * - submitCollectionEntry records NEW incoming collections and blocks if an instalment
 *   is already fully collected (getCollectionSubmissionBlockReason).
 * - correctInstalmentPayment is a Payment Correction / Adjustment for admins or approved
 *   agent requests. It adjusts the target instalment's receivedAmount directly,
 *   updates collection entries, writes Payment ledger adjustments, and invokes
 *   reallocateLoanRepayments to recompute the loan's financial status.
 */
export async function correctInstalmentPaymentInTx(
  tx: Tx,
  actor: CollectionActor,
  input: CorrectInstalmentPaymentInput,
): Promise<CorrectInstalmentPaymentResult> {
  const instalmentId = String(input.instalmentId || '');
  const correctedAmount = Math.round(Number(input.correctedAmount) * 100) / 100;

  if (!instalmentId || !Number.isFinite(correctedAmount) || correctedAmount < 0) {
    throw new Error('invalid_amount');
  }

  const instalment = await tx.instalment.findUnique({
    where: { id: instalmentId },
    include: {
      loan: {
        include: {
          customer: true,
        },
      },
      collectionEntry: true,
    },
  });

  if (
    !instalment ||
    instalment.loan.tenantId !== actor.tenantId ||
    instalment.loan.appType !== actor.appType
  ) {
    throw new Error('not_found');
  }

  if (actor.branchId && instalment.loan.branchId && instalment.loan.branchId !== actor.branchId) {
    throw new Error('forbidden');
  }

  const previousAmount = Math.round(Number(instalment.receivedAmount || 0) * 100) / 100;
  const delta = Math.round((correctedAmount - previousAmount) * 100) / 100;
  const paymentMode = input.paymentMode || instalment.paymentMode || 'cash';
  const remarks = input.remarks ?? instalment.remarks;

  // 1. Update the instalment row
  const updatedInstalment = await tx.instalment.update({
    where: { id: instalment.id },
    data: {
      receivedAmount: correctedAmount,
      paymentMode: correctedAmount > 0 ? paymentMode : null,
      remarks,
      receivedAt: correctedAmount > 0 ? (instalment.receivedAt || new Date()) : null,
      // MONEY-34: the schedule shows when the payment was last edited; the
      // original receipt time above is what reports and today's lists read.
      correctedAt: correctedAmount > 0 ? new Date() : null,
    },
  });

  // 2. Synchronize or create CollectionEntry
  let collectionEntryId = instalment.collectionEntryId;
  if (collectionEntryId) {
    const existingEntry = await tx.collectionEntry.findUnique({
      where: { id: collectionEntryId },
    });
    if (existingEntry) {
      await tx.collectionEntry.update({
        where: { id: existingEntry.id },
        data: {
          receivedAmount: correctedAmount,
          paymentMode,
          remarks: remarks ?? existingEntry.remarks,
        },
      });

      if (existingEntry.collectionId) {
        const all = await tx.collectionEntry.findMany({
          where: { collectionId: existingEntry.collectionId },
          select: { receivedAmount: true, dueAmount: true },
        });
        await tx.dailyCollection.update({
          where: { id: existingEntry.collectionId },
          data: {
            totalCollected: all.reduce((s, e) => s + Number(e.receivedAmount), 0),
            totalExpected: all.reduce((s, e) => s + Number(e.dueAmount), 0),
            entriesCount: all.length,
          },
        });
      }
    }
  } else if (correctedAmount > 0) {
    // Check if there is an unlinked collection entry for this loan/customer
    const unlinked = await tx.collectionEntry.findFirst({
      where: {
        loanId: instalment.loanId,
        tenantId: actor.tenantId,
        instalment: null,
      },
      orderBy: { submittedAt: 'desc' },
    });

    if (unlinked) {
      await tx.collectionEntry.update({
        where: { id: unlinked.id },
        data: {
          receivedAmount: correctedAmount,
          paymentMode,
          remarks: remarks ?? unlinked.remarks,
        },
      });
      await tx.instalment.update({
        where: { id: instalment.id },
        data: { collectionEntryId: unlinked.id },
      });
      collectionEntryId = unlinked.id;
      if (unlinked.collectionId) {
        const all = await tx.collectionEntry.findMany({
          where: { collectionId: unlinked.collectionId },
          select: { receivedAmount: true, dueAmount: true },
        });
        await tx.dailyCollection.update({
          where: { id: unlinked.collectionId },
          data: {
            totalCollected: all.reduce((s, e) => s + Number(e.receivedAmount), 0),
            totalExpected: all.reduce((s, e) => s + Number(e.dueAmount), 0),
            entriesCount: all.length,
          },
        });
      }
    } else {
      const today = startOfDay(new Date());
      const daily = await tx.dailyCollection.upsert({
        where: {
          tenantId_appType_agentId_date: {
            tenantId: actor.tenantId,
            appType: actor.appType,
            agentId: actor.userId,
            date: today,
          },
        },
        update: {},
        create: {
          tenantId: actor.tenantId,
          appType: actor.appType,
          agentId: actor.userId,
          branchId: instalment.loan.branchId,
          routeId: instalment.loan.customer.routeId,
          date: today,
          totalExpected: 0,
          totalCollected: 0,
          entriesCount: 0,
          status: 'open',
        },
      });
      const newEntry = await tx.collectionEntry.create({
        data: {
          tenantId: actor.tenantId,
          collectionId: daily.id,
          customerId: instalment.loan.customerId,
          loanId: instalment.loanId,
          dueAmount: Number(instalment.dueAmount),
          receivedAmount: correctedAmount,
          paymentMode,
          remarks: remarks ?? 'Payment correction',
          agentId: actor.userId,
          verificationStatus: 'verified',
          source: 'correction',
        },
      });
      await tx.instalment.update({
        where: { id: instalment.id },
        data: { collectionEntryId: newEntry.id },
      });
      collectionEntryId = newEntry.id;
    }
  }

  // 3. Ledger adjustment: if delta != 0, write Payment & PaymentAllocation
  if (delta !== 0) {
    await recordPaymentLedger(tx, {
      tenantId: actor.tenantId,
      loanId: instalment.loanId,
      instalmentId: instalment.id,
      amount: delta,
      paymentMode,
    });
  }

  // 4. Audit trail
  await tx.auditLog.create({
    data: {
      tenantId: actor.tenantId,
      userId: actor.userId,
      action: 'update',
      entityType: 'payment_correction',
      entityId: instalment.id,
      newValue: JSON.stringify({
        instalmentId: instalment.id,
        instalmentNo: instalment.instalmentNo,
        loanId: instalment.loanId,
        previousAmount,
        correctedAmount,
        delta,
        paymentMode,
        remarks,
      }),
    },
  });

  // 5. Reallocate loan repayments (updates statuses, totalCollected, paidCount, overdueAmount, loanStatus)
  const reallocation = await reallocateLoanRepayments(tx, instalment.loanId);

  const updatedRow = reallocation.allocations.find((a) => a.id === instalment.id);

  return {
    instalmentId: instalment.id,
    loanId: instalment.loanId,
    loanCode: instalment.loan.loanCode,
    previousAmount,
    correctedAmount,
    delta,
    status: updatedRow?.status ?? updatedInstalment.status,
  };
}

export async function correctInstalmentPayment(
  actor: CollectionActor,
  input: CorrectInstalmentPaymentInput,
): Promise<CorrectInstalmentPaymentResult> {
  // Only admin, superadmin, developer can directly perform payment correction
  if (!['admin', 'superadmin', 'developer'].includes(actor.role)) {
    throw new Error('forbidden');
  }

  return prisma.$transaction(
    async (tx) => {
      return correctInstalmentPaymentInTx(tx, actor, input);
    },
    { timeout: 30000, maxWait: 15000 },
  );
}
