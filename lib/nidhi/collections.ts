import { createHash } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '@/lib/nidhi/edition';
import { type NidhiPolicyActor } from '@/lib/nidhi/policyStore';
import { nidhiPostingIntentRef, postNidhiSandboxEventInTx, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import { planNidhiPosting, type NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import { buildDedupKey, NIDHI_JOURNAL_SOURCE } from '@/lib/accounting/postingKeys';
import { postNidhiRecurringReceiptInTx } from '@/lib/nidhi/deposits/recurring';
import { requireNidhiMember } from '@/lib/nidhi/membership/members';
import { recordNidhiTellerMovementInTx, requireOpenTellerSessionInTx } from '@/lib/nidhi/teller';

export type NidhiPaymentMode = 'cash' | 'verified_upi' | 'cheque' | 'bank_transfer';
export type NidhiCollectionTargetType = 'loan' | 'rd_installment' | 'fd_installment' | 'fee';

export interface NidhiCollectionAllocationInput {
  targetType: NidhiCollectionTargetType;
  targetId: string;
  targetCode: string;
  amount: string;
  principalAmt?: string;
  interestAmt?: string;
  penaltyAmt?: string;
}

export interface NidhiCollectionQuoteInput {
  tenantId: string;
  branchId: string;
  customerId: string;
  collectorId: string;
  requestId: string;
  collectionDate: string; // YYYY-MM-DD
  paymentMode: NidhiPaymentMode;
  upiReference?: string;
  /** Server-derived only; never accepted from HTTP callers. */
  serverVerifiedDigitalSettlement?: boolean;
  /** Server-derived only from approved NidhiPolicyVersion; never accepted from HTTP callers. */
  serverAllowFieldDepositCollection?: boolean;
  isOfflineQueue?: boolean;
  offlineException?: string;
  allocations: NidhiCollectionAllocationInput[];
}

export interface NidhiConsolidatedReceipt {
  tenantId: string;
  appType: string;
  branchId: string;
  customerId: string;
  collectorId: string;
  requestId: string;
  collectionDate: string;
  paymentMode: NidhiPaymentMode;
  upiReference: string | null;
  totalAmount: string;
  cashHandoverEligibleAmount: string;
  verifiedDigitalAmount: string;
  pendingClearingAmount: string;
  idempotencyKey: string;
  intentHash: string;
  status: 'quoted' | 'offline_exception';
  offlineException: string | null;
  executionAllowed: false;
  allocations: Array<{
    targetType: NidhiCollectionTargetType;
    targetId: string;
    targetCode: string;
    amount: string;
    principalAmt: string;
    interestAmt: string;
    penaltyAmt: string;
  }>;
}

function parsePaise(value: string, field: string): bigint {
  const trimmed = value.trim();
  if (!/^(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,2})?$/.test(trimmed)) {
    throw new Error(`NIDHI_INVALID_AMOUNT:${field}`);
  }
  const [whole, frac = ''] = trimmed.split('.');
  return BigInt(whole) * BigInt(100) + BigInt(frac.padEnd(2, '0'));
}

function formatPaise(paise: bigint): string {
  const zero = BigInt(0);
  const hundred = BigInt(100);
  const sign = paise < zero ? '-' : '';
  const abs = paise < zero ? -paise : paise;
  const whole = abs / hundred;
  const frac = (abs % hundred).toString().padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function quoteCollection(input: NidhiCollectionQuoteInput): NidhiConsolidatedReceipt {
  if (
    !input.tenantId.trim() ||
    !input.branchId.trim() ||
    !input.customerId.trim() ||
    !input.collectorId.trim() ||
    !input.requestId.trim()
  ) {
    throw new Error('NIDHI_COLLECTION_SCOPE_REQUIRED');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.collectionDate) ||
    Number.isNaN(Date.parse(input.collectionDate)) ||
    new Date(input.collectionDate).toISOString().slice(0, 10) !== input.collectionDate) {
    throw new Error('NIDHI_INVALID_COLLECTION_DATE');
  }
  if (!Array.isArray(input.allocations) || input.allocations.length === 0) {
    throw new Error('NIDHI_COLLECTION_ALLOCATIONS_REQUIRED');
  }

  if (
    input.paymentMode === 'verified_upi' &&
    (!input.upiReference?.trim() || input.serverVerifiedDigitalSettlement !== true)
  ) {
    throw new Error('NIDHI_UNVERIFIED_UPI_PROHIBITED');
  }

  const zero = BigInt(0);
  let totalPaise = zero;
  const targets = new Set<string>();
  const normalizedAllocations = input.allocations.map((item, idx) => {
    if (
      (item.targetType === 'rd_installment' || item.targetType === 'fd_installment') &&
      input.serverAllowFieldDepositCollection !== true
    ) {
      throw new Error('NIDHI_FIELD_DEPOSIT_COLLECTION_DISABLED');
    }

    const targetKey = `${item.targetType}:${item.targetId}`;
    if (targets.has(targetKey)) throw new Error('NIDHI_DUPLICATE_COLLECTION_TARGET');
    targets.add(targetKey);
    const amountPaise = parsePaise(item.amount, `allocations[${idx}].amount`);
    if (amountPaise <= zero) {
      throw new Error('NIDHI_COLLECTION_AMOUNT_MUST_BE_POSITIVE');
    }

    const hasBreakdown =
      item.principalAmt !== undefined || item.interestAmt !== undefined || item.penaltyAmt !== undefined;
    const pPaise = parsePaise(item.principalAmt ?? '0.00', `allocations[${idx}].principalAmt`);
    const iPaise = parsePaise(item.interestAmt ?? '0.00', `allocations[${idx}].interestAmt`);
    const penPaise = parsePaise(item.penaltyAmt ?? '0.00', `allocations[${idx}].penaltyAmt`);

    if (hasBreakdown && pPaise + iPaise + penPaise !== amountPaise) {
      throw new Error('NIDHI_ALLOCATION_BREAKDOWN_MISMATCH');
    }

    totalPaise += amountPaise;
    return {
      targetType: item.targetType,
      targetId: item.targetId,
      targetCode: item.targetCode,
      amount: formatPaise(amountPaise),
      principalAmt: formatPaise(pPaise),
      interestAmt: formatPaise(iPaise),
      penaltyAmt: formatPaise(penPaise),
    };
  }).sort((a, b) => `${a.targetType}:${a.targetId}`.localeCompare(`${b.targetType}:${b.targetId}`));

  const totalAmount = formatPaise(totalPaise);

  // Requirement #10: cheque & unverified bank_transfer are NEVER confirmed digital collections.
  const isConfirmedDigital =
    input.paymentMode === 'verified_upi' ||
    (input.paymentMode === 'bank_transfer' && input.serverVerifiedDigitalSettlement === true);

  const cashHandoverEligibleAmount = input.paymentMode === 'cash' ? totalAmount : '0.00';
  const verifiedDigitalAmount = isConfirmedDigital ? totalAmount : '0.00';
  const pendingClearingAmount =
    input.paymentMode === 'cash' || isConfirmedDigital ? '0.00' : totalAmount;

  const canonicalIntent = {
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    customerId: input.customerId,
    collectorId: input.collectorId,
    requestId: input.requestId.trim(),
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    settlementReference: input.upiReference?.trim() || null,
    totalAmount,
    allocations: normalizedAllocations,
  };
  const intentHash = createHash('sha256').update(JSON.stringify(canonicalIntent)).digest('hex');
  const idempotencyKey =
    buildDedupKey(NIDHI_JOURNAL_SOURCE, input.tenantId, `${NIDHI_APP_TYPE}:collection:${input.requestId.trim()}`) ??
    intentHash;

  const hasOfflineException = Boolean(input.isOfflineQueue && input.offlineException?.trim());

  return {
    tenantId: input.tenantId,
    appType: NIDHI_APP_TYPE,
    branchId: input.branchId,
    customerId: input.customerId,
    collectorId: input.collectorId,
    requestId: input.requestId.trim(),
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    upiReference:
      input.paymentMode === 'verified_upi' || input.paymentMode === 'bank_transfer'
        ? input.upiReference?.trim() ?? null
        : null,
    totalAmount,
    cashHandoverEligibleAmount,
    verifiedDigitalAmount,
    pendingClearingAmount,
    idempotencyKey,
    intentHash,
    status: hasOfflineException ? 'offline_exception' : 'quoted',
    offlineException: hasOfflineException ? input.offlineException!.trim() : null,
    executionAllowed: false,
    allocations: normalizedAllocations,
  };
}

/**
 * Authoritative server-side collection quote:
 * - Verifies scoped Customer and Loan records in DB
 * - Checks BankStatementLine for UPI/bank_transfer verification (never trusts client boolean)
 * - Rejects unsupported account targets until authoritative product records exist
 */
export async function quoteNidhiCollectionFromServer(
  scope: { tenantId: string; appType: string; branchId: string; userId: string },
  input: {
    customerId: string;
    requestId: string;
    collectionDate: string;
    paymentMode: NidhiPaymentMode;
    upiReference?: string;
    isOfflineQueue?: boolean;
    offlineException?: string;
    allocations: Array<{
      targetType: NidhiCollectionTargetType;
      targetId: string;
      amount: string;
      principalAmt?: string;
      interestAmt?: string;
      penaltyAmt?: string;
    }>;
  },
): Promise<NidhiConsolidatedReceipt> {
  if (scope.appType !== NIDHI_APP_TYPE) {
    throw new Error('NIDHI_INVALID_APP_SCOPE');
  }
  const customer = await prisma.customer.findFirst({
    where: {
      id: input.customerId,
      tenantId: scope.tenantId,
      appType: scope.appType,
      branchId: scope.branchId,
      status: 'active',
      deletedAt: null,
    },
    select: { id: true },
  });
  if (!customer) throw new Error('NIDHI_CUSTOMER_NOT_FOUND_IN_SCOPE');

  // No persisted deposit/fee accounts or approved operating parameters exist yet.
  // A regulatory citation register cannot authorize an unlinked account target.
  if (input.allocations.some(item => item.targetType !== 'loan')) {
    throw new Error('NIDHI_COLLECTION_TARGET_NOT_IMPLEMENTED');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.collectionDate) ||
      Number.isNaN(Date.parse(input.collectionDate)) ||
      new Date(input.collectionDate).toISOString().slice(0, 10) !== input.collectionDate) {
    throw new Error('NIDHI_INVALID_COLLECTION_DATE');
  }
  const requestedPaise = input.allocations.reduce(
    (total, item, idx) => total + parsePaise(item.amount, `allocations[${idx}].amount`), BigInt(0),
  );
  let serverVerifiedDigitalSettlement = false;
  if ((input.paymentMode === 'verified_upi' || input.paymentMode === 'bank_transfer') &&
      input.upiReference?.trim() && requestedPaise > BigInt(0)) {
    // Unique exact unused credit in the selected scope. Preview only; no reservation.
    const bankLines = await prisma.bankStatementLine.findMany({
      where: {
        reference: input.upiReference.trim(),
        postingDate: new Date(input.collectionDate + 'T00:00:00.000Z'),
        status: 'unmatched', matchedJournalLineId: null, nidhiEvent: { is: null },
        debit: new Prisma.Decimal('0.00'), credit: new Prisma.Decimal(formatPaise(requestedPaise)),
        statement: { bankAccount: {
          tenantId: scope.tenantId, appType: scope.appType, branchId: scope.branchId, isActive: true,
        } },
      }, select: { id: true }, take: 2,
    });
    serverVerifiedDigitalSettlement = bankLines.length === 1;
  }

  const resolvedAllocations: NidhiCollectionAllocationInput[] = [];
  for (const item of input.allocations) {
    if (item.targetType === 'loan') {
      const loan = await prisma.loan.findFirst({
        where: {
          id: item.targetId,
          tenantId: scope.tenantId,
          appType: scope.appType,
          branchId: scope.branchId,
          customerId: customer.id,
          status: { in: ['active', 'overdue'] },
          deletedAt: null,
        },
        select: { id: true, loanCode: true },
      });
      if (!loan) throw new Error(`NIDHI_LOAN_NOT_COLLECTIBLE_IN_SCOPE:${item.targetId}`);
      resolvedAllocations.push({
        ...item,
        targetCode: loan.loanCode,
      });
    } else {
      resolvedAllocations.push({
        ...item,
        targetCode: item.targetId,
      });
    }
  }

  return quoteCollection({
    tenantId: scope.tenantId,
    branchId: scope.branchId,
    customerId: customer.id,
    collectorId: scope.userId,
    requestId: input.requestId,
    collectionDate: input.collectionDate,
    paymentMode: input.paymentMode,
    upiReference: input.upiReference,
    serverVerifiedDigitalSettlement,
    serverAllowFieldDepositCollection: false,
    isOfflineQueue: input.isOfflineQueue,
    offlineException: input.offlineException,
    allocations: resolvedAllocations,
  });
}

export function buildNidhiLoanRepaymentLedgerDraft(
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    loanId: string;
    principal: string;
    interest?: string;
  },
) {
  const components: Record<string, string> = { principal: input.principal };
  if (input.interest && input.interest !== '0.00') components.interest = input.interest;
  const plan = planNidhiPosting('loan_repaid', components);
  const intentReference = nidhiPostingIntentRef(actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    kind: 'loan_repaid',
    subjectRef: input.loanId,
    components,
  });
  return { plan, intentReference };
}

function computeLoanRepaymentAllocationFromInstalments(
  loan: {
    principal: Prisma.Decimal;
    outstandingPrincipal: Prisma.Decimal | null;
    instalments: Array<{
      dueAmount: Prisma.Decimal;
      receivedAmount: Prisma.Decimal;
      interestComponent: Prisma.Decimal | null;
      status: string;
    }>;
  },
  paymentPaise: bigint,
): { principalPaise: bigint; interestPaise: bigint } {
  const outstandingPaise = parsePaise((loan.outstandingPrincipal ?? loan.principal).toFixed(2), 'outstandingPrincipal');
  if (loan.instalments.length === 0) {
    if (paymentPaise > outstandingPaise) {
      throw new Error('NIDHI_LOAN_OVERPAYMENT_PROHIBITED');
    }
    return { principalPaise: paymentPaise, interestPaise: BigInt(0) };
  }

  let remaining = paymentPaise;
  let interestApplied = BigInt(0);
  let principalApplied = BigInt(0);
  let totalUnpaidPaise = BigInt(0);

  for (const inst of loan.instalments) {
    if (inst.status === 'paid' || inst.status === 'waived') continue;
    const duePaise = parsePaise(inst.dueAmount.toFixed(2), 'dueAmount');
    const recPaise = parsePaise(inst.receivedAmount.toFixed(2), 'receivedAmount');
    const unpaid = duePaise - recPaise;
    if (unpaid <= BigInt(0)) continue;
    totalUnpaidPaise += unpaid;

    if (remaining <= BigInt(0)) continue;
    const instInt = parsePaise(inst.interestComponent?.toFixed(2) ?? '0.00', 'interestComponent');
    const alreadyPaidInt = recPaise < instInt ? recPaise : instInt;
    const unpaidInt = instInt - alreadyPaidInt;
    const clampedUnpaidInt = unpaid < unpaidInt ? unpaid : unpaidInt;
    const applyToInst = remaining < unpaid ? remaining : unpaid;
    const intPortion = applyToInst < clampedUnpaidInt ? applyToInst : clampedUnpaidInt;
    interestApplied += intPortion;
    principalApplied += applyToInst - intPortion;
    remaining -= applyToInst;
  }

  if (paymentPaise > totalUnpaidPaise || remaining > BigInt(0) || principalApplied > outstandingPaise) {
    throw new Error('NIDHI_LOAN_OVERPAYMENT_PROHIBITED');
  }

  return { principalPaise: principalApplied, interestPaise: interestApplied };
}

export async function deriveLoanRepaymentAllocationInTx(
  tx: Prisma.TransactionClient,
  scope: { tenantId: string; appType: string; branchId: string },
  loanId: string,
  paymentAmount: string,
): Promise<{ principalAmt: string; interestAmt: string }> {
  const loan = await tx.loan.findFirst({
    where: { id: loanId, ...scope, deletedAt: null },
    include: { instalments: { orderBy: { instalmentNo: 'asc' } } },
  });
  if (!loan || !['active', 'overdue'].includes(loan.status)) {
    throw new Error('NIDHI_LOAN_NOT_COLLECTIBLE');
  }
  const paymentPaise = parsePaise(paymentAmount, 'paymentAmount');
  if (paymentPaise <= BigInt(0)) throw new Error('NIDHI_COLLECTION_AMOUNT_MUST_BE_POSITIVE');

  const { principalPaise, interestPaise } = computeLoanRepaymentAllocationFromInstalments(loan, paymentPaise);
  return {
    principalAmt: formatPaise(principalPaise),
    interestAmt: formatPaise(interestPaise),
  };
}

export async function postNidhiLoanRepaymentInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    sourceRef: string;
    sequence: number;
    businessDate: string;
    decisionId: string;
    loanId: string;
    principal: string;
    interest?: string;
    paymentMode?: string;
  },
) {
  const components: Record<string, string> = { principal: input.principal };
  if (input.interest && input.interest !== '0.00') components.interest = input.interest;
  const result = await postNidhiSandboxEventInTx(tx, actor, matrix, {
    sourceRef: input.sourceRef,
    sequence: input.sequence,
    businessDate: input.businessDate,
    decisionId: input.decisionId,
    kind: 'loan_repaid',
    subjectRef: input.loanId,
    components,
  });

  if (!result.replayed) {
    const loan = await tx.loan.findFirst({
      where: {
        id: input.loanId,
        tenantId: actor.tenantId,
        appType: actor.appType,
        branchId: actor.branchId,
        deletedAt: null,
      },
      include: { instalments: { orderBy: { instalmentNo: 'asc' } } },
    });
    if (!loan) {
      throw new Error('NIDHI_LOAN_NOT_FOUND');
    }
    if (!['active', 'overdue'].includes(loan.status)) {
      throw new Error('NIDHI_LOAN_NOT_COLLECTIBLE');
    }
    await tx.$queryRaw`SELECT id FROM loans WHERE id = ${loan.id} FOR UPDATE`;
    const pPaise = parsePaise(input.principal, 'principal');
    const iPaise = parsePaise(input.interest ?? '0.00', 'interest');
    const totalPaidPaise = pPaise + iPaise;
    if (pPaise < BigInt(0) || iPaise < BigInt(0) || totalPaidPaise <= BigInt(0)) {
      throw new Error('NIDHI_COLLECTION_AMOUNT_MUST_BE_POSITIVE');
    }

    const outstandingPaise = parsePaise(
      (loan.outstandingPrincipal ?? loan.principal).toFixed(2),
      'outstandingPrincipal',
    );
    if (pPaise > outstandingPaise) throw new Error('NIDHI_LOAN_OVERPAYMENT_PROHIBITED');

    const reconciled = computeLoanRepaymentAllocationFromInstalments(loan, totalPaidPaise);
    if (reconciled.principalPaise !== pPaise || reconciled.interestPaise !== iPaise) {
      throw new Error('NIDHI_ALLOCATION_BREAKDOWN_MISMATCH');
    }

    const nextOutstanding = outstandingPaise - pPaise;
    const nextCollected = parsePaise(loan.totalCollected.toFixed(2), 'totalCollected') + totalPaidPaise;

    let remainingToApply = totalPaidPaise;
    let paidCountDelta = 0;
    let allInstalmentsSettled = true;
    let sumPrincipalApplied = BigInt(0);
    let sumInterestApplied = BigInt(0);
    const instalmentAllocations: Array<{
      instalmentId: string;
      instalmentNo: number;
      appliedAmount: string;
      principalApplied: string;
      interestApplied: string;
    }> = [];
    for (const inst of loan.instalments) {
      if (inst.status === 'paid' || inst.status === 'waived') continue;
      const duePaise = parsePaise(inst.dueAmount.toFixed(2), 'dueAmount');
      const recPaise = parsePaise(inst.receivedAmount.toFixed(2), 'receivedAmount');
      const unpaid = duePaise - recPaise;
      if (unpaid <= BigInt(0)) continue;
      if (remainingToApply <= BigInt(0)) {
        allInstalmentsSettled = false;
        continue;
      }
      const apply = remainingToApply < unpaid ? remainingToApply : unpaid;
      const instInt = parsePaise(inst.interestComponent?.toFixed(2) ?? '0.00', 'interestComponent');
      const alreadyPaidInt = recPaise < instInt ? recPaise : instInt;
      const unpaidInt = instInt - alreadyPaidInt;
      const clampedUnpaidInt = unpaid < unpaidInt ? unpaid : unpaidInt;
      const intPortion = apply < clampedUnpaidInt ? apply : clampedUnpaidInt;
      const prinPortion = apply - intPortion;
      sumInterestApplied += intPortion;
      sumPrincipalApplied += prinPortion;

      const newRec = recPaise + apply;
      const fullyPaid = newRec >= duePaise;
      if (fullyPaid) paidCountDelta += 1;
      else allInstalmentsSettled = false;
      await tx.instalment.update({
        where: { id: inst.id },
        data: {
          receivedAmount: formatPaise(newRec),
          status: fullyPaid ? 'paid' : 'partial',
          receivedAt: new Date(`${input.businessDate}T00:00:00.000Z`),
          paymentMode: input.paymentMode ?? 'cash',
        },
      });
      instalmentAllocations.push({
        instalmentId: inst.id,
        instalmentNo: inst.instalmentNo,
        appliedAmount: formatPaise(apply),
        principalApplied: formatPaise(prinPortion),
        interestApplied: formatPaise(intPortion),
      });
      remainingToApply -= apply;
    }
    if (
      loan.instalments.length > 0 &&
      (remainingToApply !== BigInt(0) || sumPrincipalApplied !== pPaise || sumInterestApplied !== iPaise)
    ) {
      throw new Error('NIDHI_ALLOCATION_RECONCILIATION_ERROR');
    }
    if (nextOutstanding < BigInt(0)) {
      throw new Error('NIDHI_ALLOCATION_RECONCILIATION_ERROR');
    }

    const securedLoan = loan.isSecured
      ? await tx.nidhiSecuredLoan.findFirst({
          where: {
            loanId: loan.id,
            tenantId: actor.tenantId,
            appType: actor.appType,
            branchId: actor.branchId,
          },
          select: { id: true },
        })
      : null;
    const canCloseOnRepayment =
      nextOutstanding === BigInt(0) &&
      allInstalmentsSettled &&
      !loan.isSecured &&
      !securedLoan;

    await tx.loan.update({
      where: { id: loan.id },
      data: {
        outstandingPrincipal: formatPaise(nextOutstanding),
        totalCollected: formatPaise(nextCollected),
        paidCount: { increment: paidCountDelta },
        status: canCloseOnRepayment ? 'closed' : loan.status,
        closedAt: canCloseOnRepayment ? new Date() : loan.closedAt,
      },
    });

    await tx.auditLog.create({
      data: {
        tenantId: actor.tenantId,
        userId: actor.userId,
        action: 'nidhi_loan_repayment_allocated',
        entityType: 'loan',
        entityId: loan.id,
        newValue: JSON.stringify({
          eventId: result.event.id,
          journalEntryId: result.event.journalEntryId,
          principal: input.principal,
          interest: input.interest ?? '0.00',
          paymentMode: input.paymentMode ?? 'cash',
          businessDate: input.businessDate,
          instalmentAllocations,
        }),
      },
    });
  }

  return result;
}

export interface NidhiUnifiedBranchCashChildInput {
  targetType: 'rd_installment' | 'loan';
  targetId: string;
  requestKey: string;
  amount: string;
  principalAmt?: string;
  interestAmt?: string;
  decisionId: string;
}

export async function postNidhiUnifiedBranchCashCollectionInTx(
  tx: Prisma.TransactionClient,
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    memberProfileId: string;
    requestId: string;
    collectionDate: string;
    children: NidhiUnifiedBranchCashChildInput[];
  },
) {
  if (!Array.isArray(input.children) || input.children.length === 0) {
    throw new Error('NIDHI_COLLECTION_ALLOCATIONS_REQUIRED');
  }
  const { session } = await requireOpenTellerSessionInTx(tx, actor, input.collectionDate);
  await tx.$queryRaw`SELECT id FROM nidhi_member_profiles WHERE id = ${input.memberProfileId} FOR UPDATE`;
  const member = await requireNidhiMember(tx, actor, input.memberProfileId);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };

  const seen = new Set<string>();
  const sorted = [...input.children].sort((a, b) =>
    `${a.targetType}:${a.targetId}`.localeCompare(`${b.targetType}:${b.targetId}`),
  );
  const intentHash = createHash('sha256')
    .update(JSON.stringify({
      ...scope,
      memberProfileId: member.id,
      requestId: input.requestId.trim(),
      collectionDate: input.collectionDate,
      children: sorted.map((c) => ({
        targetType: c.targetType,
        targetId: c.targetId,
        requestKey: c.requestKey,
        amount: c.amount,
        principalAmt: c.principalAmt ?? null,
        interestAmt: c.interestAmt ?? null,
        decisionId: c.decisionId,
      })),
    }))
    .digest('hex');

  const existingReceipt = await tx.nidhiCollectionReceipt.findUnique({
    where: {
      tenantId_appType_branchId_requestId: {
        ...scope,
        requestId: input.requestId.trim(),
      },
    },
    include: { items: true },
  });
  if (existingReceipt) {
    if (existingReceipt.intentHash !== intentHash || existingReceipt.memberProfileId !== member.id) {
      throw new Error('NIDHI_COLLECTION_REPLAY_CONFLICT');
    }
    return {
      receiptRef: existingReceipt.receiptRef,
      memberNumber: member.memberNumber,
      collectionDate: input.collectionDate,
      totalAmount: existingReceipt.totalAmount.toFixed(2),
      eventIds: existingReceipt.items.map((i) => i.eventId),
      replayed: true as const,
      executionAllowed: false as const,
    };
  }

  let totalPaise = BigInt(0);
  const eventIds: string[] = [];
  const receiptItems: Array<{
    targetType: string;
    targetId: string;
    requestKey: string;
    amount: string;
    principalAmt: string;
    interestAmt: string;
    penaltyAmt: string;
    eventId: string;
    decisionId: string;
  }> = [];

  for (let idx = 0; idx < sorted.length; idx++) {
    const child = sorted[idx];
    const key = `${child.targetType}:${child.targetId}`;
    if (seen.has(key)) throw new Error('NIDHI_DUPLICATE_COLLECTION_TARGET');
    seen.add(key);

    const amtPaise = parsePaise(child.amount, `children[${idx}].amount`);
    if (amtPaise <= BigInt(0)) throw new Error('NIDHI_COLLECTION_AMOUNT_MUST_BE_POSITIVE');
    const amtStr = formatPaise(amtPaise);
    totalPaise += amtPaise;

    if (child.targetType === 'rd_installment') {
      const rdAccount = await tx.nidhiDepositAccount.findFirst({
        where: { ...scope, id: child.targetId, memberProfileId: member.id, kind: 'RD', status: 'active' },
        select: { id: true },
      });
      if (!rdAccount) throw new Error('NIDHI_COLLECTION_TARGET_OWNERSHIP_MISMATCH');

      const contribution = await postNidhiRecurringReceiptInTx(
        tx,
        actor,
        matrix,
        {
          accountId: child.targetId,
          requestKey: child.requestKey,
          valueDate: input.collectionDate,
          amount: amtStr,
          mode: 'BRANCH_CASH',
        },
        child.decisionId,
      );
      eventIds.push(contribution.eventId);
      await recordNidhiTellerMovementInTx(tx, actor, {
        businessDate: input.collectionDate,
        eventId: contribution.eventId,
        direction: 'IN',
        amount: amtStr,
      });
      receiptItems.push({
        targetType: child.targetType,
        targetId: child.targetId,
        requestKey: child.requestKey,
        amount: amtStr,
        principalAmt: amtStr,
        interestAmt: '0.00',
        penaltyAmt: '0.00',
        eventId: contribution.eventId,
        decisionId: child.decisionId,
      });
    } else {
      const ownedLoan = await tx.loan.findFirst({
        where: {
          ...scope,
          id: child.targetId,
          customerId: member.customerId,
          status: { in: ['active', 'overdue'] },
          deletedAt: null,
        },
        select: { id: true },
      });
      if (!ownedLoan) throw new Error('NIDHI_COLLECTION_TARGET_OWNERSHIP_MISMATCH');

      const derived =
        child.principalAmt === undefined && child.interestAmt === undefined
          ? await deriveLoanRepaymentAllocationInTx(tx, scope, child.targetId, amtStr)
          : {
              principalAmt: child.principalAmt ?? amtStr,
              interestAmt: child.interestAmt ?? '0.00',
            };
      if (parsePaise(derived.principalAmt, 'principalAmt') + parsePaise(derived.interestAmt, 'interestAmt') !== amtPaise) {
        throw new Error('NIDHI_ALLOCATION_BREAKDOWN_MISMATCH');
      }

      const { event, replayed } = await postNidhiLoanRepaymentInTx(tx, actor, matrix, {
        sourceRef: child.requestKey,
        sequence: idx + 1,
        businessDate: input.collectionDate,
        decisionId: child.decisionId,
        loanId: child.targetId,
        principal: derived.principalAmt,
        interest: derived.interestAmt,
        paymentMode: 'cash',
      });
      eventIds.push(event.id);
      if (!replayed) {
        await recordNidhiTellerMovementInTx(tx, actor, {
          businessDate: input.collectionDate,
          eventId: event.id,
          direction: 'IN',
          amount: amtStr,
        });
      }
      receiptItems.push({
        targetType: child.targetType,
        targetId: child.targetId,
        requestKey: child.requestKey,
        amount: amtStr,
        principalAmt: derived.principalAmt,
        interestAmt: derived.interestAmt,
        penaltyAmt: '0.00',
        eventId: event.id,
        decisionId: child.decisionId,
      });
    }
  }

  const receiptHash = createHash('sha256')
    .update(JSON.stringify([actor.tenantId, actor.branchId, member.id, input.requestId, input.collectionDate, eventIds]))
    .digest('hex')
    .slice(0, 16)
    .toUpperCase();
  const receiptRef = `NUC-${receiptHash}`;

  await tx.nidhiCollectionReceipt.create({
    data: {
      ...scope,
      memberProfileId: member.id,
      customerId: member.customerId,
      collectorId: actor.userId,
      tellerSessionId: session.id,
      requestId: input.requestId.trim(),
      receiptRef,
      collectionDate: sandboxLedgerBusinessDay(input.collectionDate),
      paymentMode: 'cash',
      totalAmount: formatPaise(totalPaise),
      intentHash,
      status: 'POSTED',
      items: { create: receiptItems },
    },
  });

  return {
    receiptRef,
    memberNumber: member.memberNumber,
    collectionDate: input.collectionDate,
    totalAmount: formatPaise(totalPaise),
    eventIds,
    replayed: false as const,
    executionAllowed: false as const,
  };
}

export function recordCollection(
  input: NidhiCollectionQuoteInput & { allowLiveExecution?: boolean },
): {
  quote: NidhiConsolidatedReceipt;
  recorded: false;
  reason: string;
} {
  const quote = quoteCollection(input);
  if (quote.status === 'offline_exception') {
    return {
      quote,
      recorded: false,
      reason: 'NIDHI_OFFLINE_COLLECTION_EXCEPTION_QUEUED_FOR_SUPERVISOR',
    };
  }
  if (input.allowLiveExecution !== true) {
    throw new Error('NIDHI_COLLECTION_EXECUTION_DISABLED');
  }
  throw new Error('NIDHI_COLLECTION_LIVE_PERSISTENCE_PENDING_SIGN_OFF');
}
