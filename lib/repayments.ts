import type { Prisma, PrismaClient } from '@prisma/client';
import { isInterestOnly } from './loanCalculator';

export type AllocationInputInstalment = {
  id: string;
  instalmentNo: number;
  dueDate: Date | string;
  dueAmount: number | Prisma.Decimal | string;
  status?: string;
};

export type AllocatedInstalment = AllocationInputInstalment & {
  dueAmount: number;
  receivedAmount: number;
  outstandingAmount: number;
  overdueAmount: number;
  daysOverdue: number;
  status: 'paid' | 'partial' | 'missed' | 'upcoming' | 'waived';
};

export type ReallocationSummary = {
  paidCount: number;
  totalCollected: number;
  totalDue: number;
  outstandingAmount: number;
  overdueAmount: number;
  overdueCount: number;
  loanStatus: 'active' | 'overdue' | 'closed';
  allocations: AllocatedInstalment[];
};

type PrismaTransaction = Parameters<Parameters<PrismaClient['$transaction']>[0]>[0];

function startOfDay(value: Date): Date {
  const d = new Date(value);
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0 && d.getUTCMilliseconds() === 0) {
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
  } else {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return new Date(`${yyyy}-${mm}-${dd}T00:00:00.000Z`);
  }
}

function asNumber(value: number | Prisma.Decimal | string): number {
  return Number(value);
}

/**
 * Checks if a loan has any associated financial activity (e.g. CollectionEntry records).
 * This acts as a guard to prevent modification of schedules that have already been paid against.
 */
export async function hasFinancialActivity(loanId: string): Promise<boolean> {
  // Use dynamic import to avoid circular dependency issues at the module level
  const { default: prismaDb } = await import('@/lib/db');
  const count = await prismaDb.collectionEntry.count({
    where: { loanId },
  });
  return count > 0;
}

function compareInstalments(a: AllocationInputInstalment, b: AllocationInputInstalment): number {
  const dueDelta = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  if (dueDelta !== 0) return dueDelta;
  return a.instalmentNo - b.instalmentNo;
}

export function getInstalmentOutstanding(instalment: Pick<AllocatedInstalment, 'dueAmount' | 'receivedAmount'>): number {
  return Math.max(0, Number(instalment.dueAmount) - Number(instalment.receivedAmount));
}

/**
 * Fill order for a loan-level collection: TODAY'S DUE FIRST, then overdue
 * (oldest first), then future (soonest first). A payment always settles the
 * current day's instalment before any excess starts reducing the arrears —
 * so paying today's amount keeps today clean even when a backlog exists.
 * `now` is the collection's business day.
 */
export function orderInstalmentsForCollectionFill<
  T extends { dueDate: Date | string; instalmentNo: number },
>(instalments: T[], now = new Date()): T[] {
  const today = startOfDay(now).getTime();
  const bucket = (item: T): number => {
    const day = startOfDay(new Date(item.dueDate)).getTime();
    if (day === today) return 0; // today's due
    if (day < today) return 1;   // overdue backlog
    return 2;                    // future (advance payment)
  };
  return [...instalments].sort((a, b) => {
    const delta = bucket(a) - bucket(b);
    if (delta !== 0) return delta;
    const dueDelta = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    if (dueDelta !== 0) return dueDelta;
    return a.instalmentNo - b.instalmentNo;
  });
}

export function allocatePaymentsAcrossInstalments(
  instalments: AllocationInputInstalment[],
  totalCollected: number,
  now = new Date(),
): AllocatedInstalment[] {
  let remaining = Math.max(0, totalCollected);
  const today = startOfDay(now);
  const sorted = [...instalments].sort(compareInstalments);

  return sorted.map((instalment) => {
    const dueAmount = asNumber(instalment.dueAmount);
    const receivedAmount = Math.min(dueAmount, remaining);
    remaining = Math.max(0, remaining - receivedAmount);

    const outstandingAmount = Math.max(0, dueAmount - receivedAmount);
    const dueDate = startOfDay(new Date(instalment.dueDate));
    const daysOverdue = Math.max(
      0,
      Math.floor((today.getTime() - dueDate.getTime()) / (24 * 60 * 60 * 1000)),
    );
    const isPastDue = dueDate.getTime() < today.getTime();
    const status = instalment.status === 'waived'
      ? 'waived'
      : receivedAmount >= dueAmount
        ? 'paid'
        : receivedAmount > 0
          ? 'partial'
          : isPastDue
            ? 'missed'
            : 'upcoming';

    return {
      ...instalment,
      dueAmount,
      receivedAmount,
      outstandingAmount,
      overdueAmount: isPastDue ? outstandingAmount : 0,
      daysOverdue,
      status,
    };
  });
}

/**
 * Dynamic overdue amount: calculates the true current arrears as of `now`.
 *
 * Rather than summing unpaid amounts across historical rows in isolation (which
 * falsely flags cleared loans or catch-up lump-sum payments as overdue), this
 * cascades cumulative collections dynamically:
 * - Prior collections fill past-due instalments chronologically.
 * - Today's collections satisfy today's due first (MONEY-10), then excess clears past arrears.
 * - If total collections satisfy all due amounts to date (or loan is closed / outstanding <= 0),
 *   the overdue amount dynamically recalculates to 0.
 */
export function calculateDynamicOverdueAmount(
  instalments: Array<{
    dueDate: Date | string;
    dueAmount: number | Prisma.Decimal | string;
    receivedAmount?: number | Prisma.Decimal | string | null;
    status?: string | null;
  }>,
  totalCollected: number,
  outstanding: number,
  now = new Date(),
): number {
  if (outstanding <= 0) return 0;

  const today = startOfDay(now);
  const todayTime = today.getTime();

  // Waived rows are excluded
  const payable = instalments.filter((i) => i.status !== 'waived');
  if (payable.length === 0) return 0;

  // Payments recorded on or for today's date
  let cToday = 0;
  for (const inst of payable) {
    const instDate = startOfDay(new Date(inst.dueDate)).getTime();
    if (instDate === todayTime) {
      cToday += Math.max(0, asNumber(inst.receivedAmount ?? 0));
    }
  }
  cToday = Math.min(cToday, totalCollected);
  const cPrior = Math.max(0, totalCollected - cToday);

  // Past due instalments (strictly before today) sorted chronologically
  const pastDueInsts = payable
    .filter((inst) => startOfDay(new Date(inst.dueDate)).getTime() < todayTime)
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());

  // Today's instalment (if any)
  const todayInsts = payable.filter((inst) => startOfDay(new Date(inst.dueDate)).getTime() === todayTime);
  const todayDue = todayInsts.reduce((sum, inst) => sum + asNumber(inst.dueAmount), 0);

  // Collections prior to today fill past-due chronologically
  let remPrior = cPrior;
  let pastDueRemaining = 0;
  for (const inst of pastDueInsts) {
    const due = asNumber(inst.dueAmount);
    const covered = Math.min(due, remPrior);
    remPrior = Math.max(0, remPrior - covered);
    pastDueRemaining += (due - covered);
  }

  // Today's collections: today's due first, then excess clears past-due arrears
  const appliedToToday = Math.min(todayDue, cToday);
  const excessToday = Math.max(0, cToday - appliedToToday);

  const finalOverdue = Math.max(0, pastDueRemaining - excessToday);
  return Math.min(outstanding, Math.round(finalOverdue * 100) / 100);
}

/**
 * Loan status implied by its schedule.
 *
 * `principalOutstanding` is only supplied for Interest-Only loans, where the
 * instalments carry interest alone and the principal is a bullet settled at closure.
 * Clearing every interest due therefore must NOT close the loan — without this guard
 * an Interest-Only borrower who pays 12 months of interest would have their ₹10L
 * principal marked repaid.
 */
export function resolveLoanStatus(input: {
  paidCount: number;
  waivedCount: number;
  totalInstalments: number;
  overdueAmount: number;
  principalOutstanding?: number;
}): 'active' | 'overdue' | 'closed' {
  const scheduleSettled =
    input.totalInstalments > 0 &&
    input.paidCount + input.waivedCount === input.totalInstalments;

  if (scheduleSettled && !(input.principalOutstanding && input.principalOutstanding > 0)) {
    return 'closed';
  }
  return input.overdueAmount > 0 ? 'overdue' : 'active';
}

export function summarizeAllocations(allocations: AllocatedInstalment[]): ReallocationSummary {
  const paidCount = allocations.filter((item) => item.status === 'paid').length;
  const totalCollected = allocations.reduce((sum, item) => sum + item.receivedAmount, 0);
  const totalDue = allocations.reduce((sum, item) => sum + item.dueAmount, 0);
  const outstandingAmount = allocations.reduce((sum, item) => sum + item.outstandingAmount, 0);
  const overdueAmount = allocations.reduce((sum, item) => sum + item.overdueAmount, 0);
  const overdueCount = allocations.filter((item) => item.overdueAmount > 0).length;
  const loanStatus = paidCount === allocations.length && allocations.length > 0
    ? 'closed'
    : overdueAmount > 0
      ? 'overdue'
      : 'active';

  return {
    paidCount,
    totalCollected,
    totalDue,
    outstandingAmount,
    overdueAmount,
    overdueCount,
    loanStatus,
    allocations,
  };
}

export async function reallocateLoanRepayments(
  tx: PrismaTransaction,
  loanId: string,
  now = new Date(),
): Promise<ReallocationSummary> {
  const [instalments, loan] = await Promise.all([
    tx.instalment.findMany({
      where: { loanId },
      orderBy: [{ dueDate: 'asc' }, { instalmentNo: 'asc' }],
      select: { id: true, instalmentNo: true, dueDate: true, dueAmount: true, receivedAmount: true, receivedAt: true, status: true },
    }),
    tx.loan.findUnique({
      where: { id: loanId },
      select: { deductionType: true, principal: true, outstandingPrincipal: true },
    }),
  ]);

  // Preserve ACTUAL per-instalment payments — money stays on the row it was
  // recorded against (the loan page's "Actual" view and the DB agree; the
  // "Distributed" toggle remains a display-only projection). Loan-level
  // collection writes now preserve that actual row amount; this function only
  // recomputes statuses,
  // overdue figures and the loan status from what each row actually holds.
  const today = startOfDay(now);
  const waived = instalments.filter((i) => i.status === 'waived');
  const payable = instalments.filter((i) => i.status !== 'waived');
  const allocations: AllocatedInstalment[] = payable.map((inst) => {
    const dueAmount = asNumber(inst.dueAmount);
    const receivedAmount = asNumber(inst.receivedAmount);
    const outstandingAmount = Math.max(0, dueAmount - receivedAmount);
    const dueDate = startOfDay(new Date(inst.dueDate));
    const daysOverdue = Math.max(
      0,
      Math.floor((today.getTime() - dueDate.getTime()) / (24 * 60 * 60 * 1000)),
    );
    const isPastDue = dueDate.getTime() < today.getTime();
    const status = receivedAmount >= dueAmount
      ? 'paid'
      : receivedAmount > 0
        ? 'partial'
        : isPastDue
          ? 'missed'
          : 'upcoming';

    return {
      ...inst,
      dueAmount,
      receivedAmount,
      outstandingAmount,
      overdueAmount: isPastDue ? outstandingAmount : 0,
      daysOverdue,
      status,
    };
  });

  const summary = {
    paidCount: 0,
    totalCollected: 0,
    totalDue: instalments.reduce((sum, i) => sum + Number(i.dueAmount), 0),
    outstandingAmount: 0,
    overdueAmount: 0,
    overdueCount: 0,
    loanStatus: 'active' as 'active' | 'overdue' | 'closed',
    allocations: [] as AllocatedInstalment[],
  };

  for (const alloc of allocations) {
    const originalInst = instalments.find((i) => i.id === alloc.id)!;
    const receivedAt = alloc.receivedAmount > 0 ? (originalInst.receivedAt || now) : null;

    await tx.instalment.update({
      where: { id: alloc.id },
      data: {
        receivedAmount: alloc.receivedAmount,
        status: alloc.status,
        receivedAt,
      },
    });

    if (alloc.status === 'paid') summary.paidCount++;
    summary.totalCollected += alloc.receivedAmount;
    summary.outstandingAmount += alloc.outstandingAmount;

    summary.allocations.push({
      ...originalInst,
      dueAmount: alloc.dueAmount,
      receivedAmount: alloc.receivedAmount,
      outstandingAmount: alloc.outstandingAmount,
      overdueAmount: alloc.overdueAmount,
      daysOverdue: alloc.daysOverdue,
      status: alloc.status as "upcoming" | "missed" | "partial" | "paid" | "waived",
    });
  }

  // Dynamic overdue: recalculate arrears based on total collections vs schedule to date.
  // Catch-up payments (e.g. paying 3000 after 2 missed days of 1000) or closed loans
  // dynamically resolve overdue amount to 0.
  summary.overdueAmount = calculateDynamicOverdueAmount(
    payable,
    summary.totalCollected,
    summary.outstandingAmount,
    today,
  );
  summary.overdueCount = summary.overdueAmount > 0
    ? payable.filter((i) => {
        const dueDate = startOfDay(new Date(i.dueDate));
        return dueDate.getTime() < today.getTime() && Number(i.receivedAmount || 0) < Number(i.dueAmount);
      }).length
    : 0;

  // Interest-Only loans keep the principal outside the schedule, so settling every
  // interest due is not enough to close them — see resolveLoanStatus.
  const principalOutstanding = isInterestOnly(loan?.deductionType)
    ? asNumber(loan?.outstandingPrincipal ?? loan?.principal ?? 0)
    : undefined;

  summary.loanStatus = resolveLoanStatus({
    paidCount: summary.paidCount,
    waivedCount: waived.length,
    totalInstalments: instalments.length,
    overdueAmount: summary.overdueAmount,
    principalOutstanding,
  });

  await tx.loan.update({
    where: { id: loanId, status: { not: 'written_off' } },
    data: {
      paidCount: summary.paidCount,
      totalCollected: summary.totalCollected,
      status: summary.loanStatus,
      closedAt: summary.loanStatus === 'closed' ? now : null,
    },
  });

  return summary;
}

export function describeAllocationForPayment(
  before: AllocatedInstalment[],
  after: AllocatedInstalment[],
): string {
  // Find which instalment got the payment
  const beforeMap = new Map(before.map((item) => [item.id, item.receivedAmount]));
  const changed = after
    .filter((item) => item.receivedAmount > (beforeMap.get(item.id) || 0))
    .map((item) => {
      const added = item.receivedAmount - (beforeMap.get(item.id) || 0);
      return `#${item.instalmentNo} +₹${added} (Total: ₹${item.receivedAmount}/${item.dueAmount})`;
    });

  return changed.length > 0
    ? `Direct payment applied: ${changed.join(', ')}`
    : 'Payment recorded.';
}

function getBusinessDateStr(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) {
    return d.toISOString().slice(0, 10);
  }
  const ist = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getDistributedInstalmentsAndMetrics<
  T extends {
    id: string;
    dueDate: Date | string;
    dueAmount: number | Prisma.Decimal | string;
    receivedAmount: number | Prisma.Decimal | string | null;
    status?: string | null;
    instalmentNo: number;
    loanId: string;
  },
>(
  instalments: T[],
  today: Date,
  paymentsToday: { loanId: string; amount: number | Prisma.Decimal | string }[],
): {
  distributedInstalments: (T & {
    outstandingAmount: number;
    overdueAmount: number;
  })[];
  metricsByLoan: Map<
    string,
    { overdueOutstanding: number; overdueCollectedToday: number; overdueTotalTillToday: number }
  >;
} {
  const waived = instalments.filter((i) => i.status === 'waived');
  const payable = instalments.filter((i) => i.status !== 'waived');

  // Group by loan
  const loanInsts = new Map<string, T[]>();
  for (const inst of payable) {
    if (!loanInsts.has(inst.loanId)) {
      loanInsts.set(inst.loanId, []);
    }
    loanInsts.get(inst.loanId)!.push(inst);
  }

  // Today's business date boundary in YYYY-MM-DD
  const todayISO = getBusinessDateStr(today);

  const paymentsTodayMap = new Map<string, number>();
  for (const p of paymentsToday) {
    paymentsTodayMap.set(p.loanId, (paymentsTodayMap.get(p.loanId) ?? 0) + asNumber(p.amount));
  }

  const metricsByLoan = new Map<
    string,
    { overdueOutstanding: number; overdueCollectedToday: number; overdueTotalTillToday: number }
  >();

  const updatedInstalmentsMap = new Map<string, { receivedAmount: number; status: string }>();

  for (const [loanId, insts] of loanInsts.entries()) {
    const cTotal = insts.reduce((sum, i) => sum + asNumber(i.receivedAmount ?? 0), 0);
    const cToday = Math.min(cTotal, paymentsTodayMap.get(loanId) ?? 0);
    const cYesterday = Math.max(0, cTotal - cToday);

    // 1. Allocate C_yesterday using strict chronological sorting.
    // Historical collections belong to their historical periods and MUST NOT
    // jump forward to cover today's due date when no collection occurred today (MONEY-22).
    const chronologicalInsts = [...insts].sort((a, b) => {
      const aDate = getBusinessDateStr(a.dueDate);
      const bDate = getBusinessDateStr(b.dueDate);
      if (aDate !== bDate) return aDate.localeCompare(bDate);
      return a.instalmentNo - b.instalmentNo;
    });

    let remainingYesterday = cYesterday;
    const beforeAmounts = new Map<string, number>();
    for (const inst of chronologicalInsts) {
      const itemDate = getBusinessDateStr(inst.dueDate);
      // Historical collections belong strictly to past-due historical periods (itemDate < todayISO).
      // They MUST NOT spill forward into today's due date or future instalments (MONEY-22).
      if (itemDate >= todayISO) {
        beforeAmounts.set(inst.id, 0);
        continue;
      }
      const due = asNumber(inst.dueAmount);
      const rec = Math.min(due, remainingYesterday);
      remainingYesterday = Math.max(0, remainingYesterday - rec);
      beforeAmounts.set(inst.id, rec);
    }

    // 2. Allocate C_today starting from beforeAmounts.
    // Fill order per MONEY-10: Today's due first, then overdue backlog oldest-first, then future advance.
    const afterAmounts = new Map<string, number>(beforeAmounts);
    let remainingToday = cToday;

    if (remainingToday > 0) {
      const fillOrderInsts = [...insts].sort((a, b) => {
        const bucket = (item: T): number => {
          const itemDate = getBusinessDateStr(item.dueDate);
          if (itemDate === todayISO) return 0; // Today's due first
          if (itemDate < todayISO) return 1;   // Overdue backlog second
          return 2;                            // Future advance third
        };
        const delta = bucket(a) - bucket(b);
        if (delta !== 0) return delta;
        const aDate = getBusinessDateStr(a.dueDate);
        const bDate = getBusinessDateStr(b.dueDate);
        if (aDate !== bDate) return aDate.localeCompare(bDate);
        return a.instalmentNo - b.instalmentNo;
      });

      for (const inst of fillOrderInsts) {
        if (remainingToday <= 0) break;
        const due = asNumber(inst.dueAmount);
        const current = afterAmounts.get(inst.id) ?? 0;
        const room = Math.max(0, due - current);
        if (room > 0) {
          const add = Math.min(room, remainingToday);
          afterAmounts.set(inst.id, current + add);
          remainingToday = Math.max(0, remainingToday - add);
        }
      }
    }

    let overdueOutstanding = 0;
    let overdueCollectedToday = 0;

    for (const inst of insts) {
      const due = asNumber(inst.dueAmount);
      const before = beforeAmounts.get(inst.id) ?? 0;
      const after = afterAmounts.get(inst.id) ?? 0;

      const itemDateStr = getBusinessDateStr(inst.dueDate);
      const isPastDue = itemDateStr < todayISO;

      if (isPastDue) {
        overdueOutstanding += Math.max(0, due - after);
        overdueCollectedToday += Math.max(0, after - before);
      }

      // Determine in-memory distributed status
      const status = after >= due
        ? 'paid'
        : after > 0
          ? 'partial'
          : isPastDue
            ? 'missed'
            : 'upcoming';

      updatedInstalmentsMap.set(inst.id, { receivedAmount: after, status });
    }

    metricsByLoan.set(loanId, {
      overdueOutstanding,
      overdueCollectedToday,
      overdueTotalTillToday: overdueOutstanding + overdueCollectedToday,
    });
  }

  // Update in-memory instances of all instalments (including waived ones)
  const distributedInstalments = instalments.map((inst) => {
    if (inst.status === 'waived') {
      return {
        ...inst,
        receivedAmount: 0,
        outstandingAmount: 0,
        overdueAmount: 0,
      };
    }
    const update = updatedInstalmentsMap.get(inst.id);
    const itemDateStr = getBusinessDateStr(inst.dueDate);
    const isPastDue = itemDateStr < todayISO;
    if (update) {
      const due = asNumber(inst.dueAmount);
      const outstandingAmount = Math.max(0, due - update.receivedAmount);
      return {
        ...inst,
        receivedAmount: update.receivedAmount,
        outstandingAmount,
        overdueAmount: isPastDue ? outstandingAmount : 0,
        status: update.status,
      };
    }
    const due = asNumber(inst.dueAmount);
    const rec = asNumber(inst.receivedAmount ?? 0);
    const outstandingAmount = Math.max(0, due - rec);
    return {
      ...inst,
      outstandingAmount,
      overdueAmount: isPastDue ? outstandingAmount : 0,
    };
  });

  return {
    distributedInstalments,
    metricsByLoan,
  };
}

/**
 * DEC-03 (B): the loan page "Distributed" schedule view — total collected laid
 * over the schedule in order (display only; the stored rows are untouched).
 * Statuses use the IST business day passed in. Both clients render this.
 */
export function distributeScheduleView<T extends { dueDate: Date | string; dueAmount: unknown; status?: string | null }>(
  instalments: T[],
  totalCollected: number,
  todayStr: string,
  receipts?: DistributionReceipt[],
): Array<T & { receivedAmount: number; status: string }> {
  let remaining = Math.round(Number(totalCollected) * 100) / 100;
  // Running total laid so far — with `receipts`, each filled row is stamped
  // with the receipt that brought the money up to its share.
  let laid = 0;
  const stamp = <R extends object>(row: R, upTo: number) =>
    receipts ? { ...row, receivedAt: receiptTimeAt(receipts, upTo) } : row;
  return instalments.map((inst) => {
    const due = Number(inst.dueAmount);
    if (remaining >= due) {
      remaining = Math.round((remaining - due) * 100) / 100;
      laid = Math.round((laid + due) * 100) / 100;
      return stamp({ ...inst, receivedAmount: due, status: 'paid' }, laid);
    }
    if (remaining > 0) {
      const part = remaining;
      remaining = 0;
      laid = Math.round((laid + part) * 100) / 100;
      return stamp({ ...inst, receivedAmount: part, status: 'partial' }, laid);
    }
    const d = getBusinessDateStr(inst.dueDate);
    const status = inst.status === 'waived' ? 'waived' : d < todayStr ? 'missed' : d === todayStr ? 'due today' : 'upcoming';
    return receipts
      ? { ...inst, receivedAmount: 0, status, receivedAt: null }
      : { ...inst, receivedAmount: 0, status };
  });
}

/** One collection, oldest first, for the "Distributed" view's received times. */
export type DistributionReceipt = { amount: number; at: Date | string | null };

/** The receipt whose running total first reaches `upTo` (null when they never do). */
function receiptTimeAt(receipts: DistributionReceipt[], upTo: number): Date | string | null {
  let sum = 0;
  for (const r of receipts) {
    sum = Math.round((sum + Number(r.amount || 0)) * 100) / 100;
    if (sum >= upTo - 0.005) return r.at;
  }
  return null;
}

/**
 * DEC-03 (B): the extended days (EXT-1) in the "Distributed" view. Total
 * collected is laid over the original rows first (`distributeScheduleView`),
 * so cash taken on an extended day is already counted there — only what is
 * left after the whole schedule reaches the extended days, in order. A day it
 * does not reach shows nothing received and takes its status from its date
 * (missed / due today / projected). Display only: no entry, mode or Edit.
 */
export function distributeExtendedRowsView<R extends { date: Date | string; amount: number }>(
  rows: R[],
  instalments: Array<{ dueAmount: unknown }>,
  totalCollected: number,
  todayStr: string,
  receipts?: DistributionReceipt[],
): Array<R & {
  receivedAmount: number;
  status: 'paid' | 'partial' | 'missed' | 'due today' | 'projected';
  receivedAt: Date | string | null;
  collectionEntryId: null;
  paymentMode: null;
  editInstalmentId: null;
}> {
  // Same waterfall as distributeScheduleView: what the original rows leave.
  let remaining = Math.round(Number(totalCollected) * 100) / 100;
  let laid = 0;
  for (const inst of instalments) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(inst.dueAmount));
    remaining = Math.round((remaining - take) * 100) / 100;
    laid = Math.round((laid + take) * 100) / 100;
  }
  return rows.map((row) => {
    const blank = { collectionEntryId: null, paymentMode: null, editInstalmentId: null } as const;
    const take = Math.min(remaining, Number(row.amount));
    if (take > 0) {
      remaining = Math.round((remaining - take) * 100) / 100;
      laid = Math.round((laid + take) * 100) / 100;
      return {
        ...row,
        ...blank,
        receivedAmount: take,
        status: take >= Number(row.amount) ? 'paid' as const : 'partial' as const,
        receivedAt: receipts ? receiptTimeAt(receipts, laid) : null,
      };
    }
    const d = getBusinessDateStr(row.date);
    const status = d < todayStr ? 'missed' as const : d === todayStr ? 'due today' as const : 'projected' as const;
    return { ...row, ...blank, receivedAmount: 0, status, receivedAt: null };
  });
}
