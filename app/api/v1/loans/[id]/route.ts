import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { computeRestructure, restructuredAmountFor, computeExtendedSchedule, pairEntriesWithInstalments, pastTermMissedDays } from '@/lib/restructure';
import { calculateEndDate } from '@/lib/utils';
import { calculateLoanPreview, isInterestOnly } from '@/lib/loanCalculator';
import { isInterestOnlyEnabled } from '@/lib/features';
import { validateGuarantorPhone } from '@/lib/guarantorPolicy';
import {
  encryptAadharNumber,
  decryptAadharNumber,
  maskAadharNumber,
  maskPan,
} from '@/lib/pii';
import { writeAudit } from '@/lib/audit';
import { validateLoanNumericInputs, buildAgentCustomerAccessWhere } from '@/lib/loanPolicy';
import { hasFinancialActivity, calculateDynamicOverdueAmount, distributeScheduleView, distributeExtendedRowsView } from '@/lib/repayments';
import { calculateCreditScore } from '@/lib/creditScore';
import { modulePath } from '@/types/modules';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (ctx.appType === 'chitfunds') {
    return fail('Not available in Chit Funds module', 403);
  }
  const { id } = await params;

  const loanWhere: any = {
    OR: [
      { id },
      { loanCode: id }
    ],
    tenantId: ctx.tenantId,
    appType: ctx.appType,
    deletedAt: null,
  };
  if (ctx.role === 'agent') {
    // Agents see only their own customers' loans (linkage), regardless of branch.
    loanWhere.customer = buildAgentCustomerAccessWhere({ userId: ctx.userId });
  } else {
    // AND, not Object.assign: keeps the scope from colliding with the
    // id/loanCode OR above, and keeps detail identical to the list scope.
    loanWhere.AND = [scopedBranchWhere(ctx)];
  }

  const loan = await prisma.loan.findFirst({
    where: loanWhere,
    include: {
      customer: {
        include: {
          securityCheques: true,
          guarantors: true,
          loans: {
            include: { instalments: true, penalties: true }
          }
        }
      },
      instalments: {
        include: {
          collectionEntry: { select: { id: true } }
        },
        orderBy: { instalmentNo: 'asc' }
      },
      penalties: { orderBy: { createdAt: 'desc' } },
      collaterals: true,
      guarantor: true,
      goldCollateral: true,
      propertyCollateral: true,
      productFinanceItem: true,
      payments: {
        orderBy: { paymentDate: 'asc' },
        // The row each payment was posted on — pairs collection entries to
        // their instalment for the tenure-end view (EXT-1).
        include: { allocations: { select: { instalmentId: true } } },
      },
      collectionEntries: {
        orderBy: { submittedAt: 'asc' },
        select: {
          id: true,
          dueAmount: true,
          receivedAmount: true,
          paymentMode: true,
          submittedAt: true,
          verificationStatus: true,
          agentId: true,
          remarks: true,
          // Business collection date (EXT-1 matches extended days on it).
          collection: { select: { date: true } },
        },
      },
    },
  });
  if (!loan) return fail('Loan not found', 404);

  // Date string YYYY-MM-DD in UTC — instalment dueDates are stored at UTC
  // midnight, so UTC getters keep the calendar date stable on any server TZ.
  const toDateStr = (dateInput: Date | string) => {
    const d = new Date(dateInput);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Anchor "today" to the IST business day (matches /api/v1/collection/today
  // and the web client running in the user's browser) so statuses and the
  // restructured rate don't drift when the server runs in UTC.
  const IST_OFFSET_MS = 330 * 60 * 1000;
  const istNow = new Date(Date.now() + IST_OFFSET_MS);
  const today = new Date(
    Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate()),
  );

  // Per-instalment receivedAmount comes straight from the DB — it is the
  // actual money recorded on each row (no redistribution, no payment-to-row
  // guessing), so web, mobile and reports all read identical figures.
  const preMappedInstalments = loan.instalments.map((inst) => {
    const actualAmount = Number(inst.receivedAmount ?? 0);
    const isPaid = actualAmount >= Number(inst.dueAmount);
    const isPartial = actualAmount > 0 && actualAmount < Number(inst.dueAmount);

    let computedStatus = inst.status;
    if (inst.status !== 'waived') {
      if (isPaid) {
        computedStatus = 'paid';
      } else if (isPartial) {
        computedStatus = 'partial';
      } else if (new Date(inst.dueDate) < today) {
        computedStatus = 'missed';
      } else if (toDateStr(inst.dueDate) === toDateStr(today)) {
        computedStatus = 'due today';
      } else {
        computedStatus = 'upcoming';
      }
    }

    return {
      ...inst,
      receivedAmount: actualAmount,
      status: computedStatus,
    };
  });

  // Restructured rate — computed server-side (single source of truth). Each
  // instalment gets a `restructuredAmount`; the loan carries the loan-level
  // figures. Clients render these directly and never recompute.
  const restructure = computeRestructure(preMappedInstalments, loan.frequency, loan.endDate, today);
  const instalments = preMappedInstalments.map((inst) => ({
    ...inst,
    restructuredAmount: restructuredAmountFor(inst, restructure.restructuredRate, today),
  }));

  // Each entry with the instalment it was posted on (EXT-1 tenure-end view).
  const collectionEntries = pairEntriesWithInstalments(
    (loan as any).collectionEntries || [],
    (loan as any).payments || [],
  );

  // Default "extend term" projection — same server-side source of truth the
  // web page uses for its heatmap tail cells, so mobile can render the
  // identical projected extra days without re-deriving the math.
  const extendedSchedule = computeExtendedSchedule(
    preMappedInstalments,
    Number(loan.perInstalment),
    loan.frequency,
    today,
    collectionEntries.map((c: any) => ({
      ...c,
      collectionDate: c.collection?.date ?? c.submittedAt,
    })),
  );

  // Past the term the original rows show what they held when the term ended
  // (EXT-1): each instalment carries those figures beside the posted ones, and
  // the counts below read the same rows plus the extended days, so the cards
  // match the calendar.
  const ledger = extendedSchedule.ledger;
  const instalmentsOut = ledger
    ? instalments.map((inst, idx) => ({
        ...inst,
        ledgerReceivedAmount: ledger[idx].receivedAmount,
        ledgerStatus: ledger[idx].status,
      }))
    : instalments;
  const countedInsts = ledger
    ? preMappedInstalments.map((inst, idx) => ({ ...inst, receivedAmount: ledger[idx].receivedAmount, status: ledger[idx].status as string }))
    : preMappedInstalments;

  const payableInsts = countedInsts.filter((i) => i.status !== 'waived');
  const pastDueInsts = payableInsts.filter((i) => new Date(i.dueDate) < today);
  const extendedMissed = extendedSchedule.extendedRows
    .filter((r) => r.status === 'missed').length;
  const rawMissedCount = pastDueInsts.filter((i) => i.status === 'missed').length
    + extendedMissed;
  const totalOutstanding = Math.max(0, Number(loan.totalPayable) - Number(loan.totalCollected));
  const missedCount = (loan.status === 'closed' || totalOutstanding <= 0) ? 0 : rawMissedCount;
  // LD-01: the loan-detail figures both clients render (MONEY-1, PRECLOSE-7).
  const settledOrClosed = loan.status === 'closed' || totalOutstanding <= 0;
  const perInstalment = Number(loan.perInstalment) || 0;
  const remainingExtended = settledOrClosed || perInstalment <= 0 ? 0 : Math.ceil(totalOutstanding / perInstalment);
  const remainingActual = settledOrClosed ? 0 : restructure.actualRemainingCount;
  const waivedNos = loan.instalments.filter((i) => i.status === 'waived').map((i) => Number(i.instalmentNo));
  const firstWaivedNo = waivedNos.length ? Math.min(...waivedNos) : null;
  const paidPeriod = firstWaivedNo !== null
    ? (firstWaivedNo > 1 ? firstWaivedNo - 1 : Math.max(0, loan.totalInstalments - waivedNos.length))
    : settledOrClosed
      ? loan.totalInstalments
      : Math.max(0, loan.totalInstalments - remainingExtended);
  // Distributed schedule view: distributes totalCollected chronologically across instalments.
  const distributedInstalments = distributeScheduleView(instalments, Number(loan.totalCollected), toDateStr(today));

  // Same arrears calculation the web page uses (calculateDynamicOverdueAmount).
  const overdueAmount = settledOrClosed
    ? 0
    : calculateDynamicOverdueAmount(loan.instalments as any, Number(loan.totalCollected), totalOutstanding, today);

  // Today's instalment due from distributed schedule (if an instalment is due today)
  const todayDue = distributedInstalments
    .filter((i) => i.status !== 'waived' && toDateStr(i.dueDate) === toDateStr(today))
    .reduce((sum, i) => sum + Math.max(0, Number(i.dueAmount) - Number(i.receivedAmount)), 0);

  // Due now: overdue arrears + today's due, clamped to totalOutstanding so it never exceeds outstanding balance
  const dueTillToday = overdueAmount + todayDue;
  const dueNow = settledOrClosed ? 0 : Math.min(totalOutstanding, dueTillToday > 0 ? dueTillToday : Math.min(perInstalment, totalOutstanding));
  const totalInstalments = Number(loan.totalInstalments) || 0;
  const progress = settledOrClosed
    ? 1.0
    : totalInstalments > 0
      ? Math.min(1.0, Math.max(0, paidPeriod / totalInstalments))
      : 0.0;
  const metrics = {
    totalOutstanding,
    dueNow,
    overdueAmount,
    missedCount,
    paidCount: countedInsts.filter((i) => i.status === 'paid').length,
    paidPeriod,
    progress,
    remainingActual,
    remainingExtended,
  };

  // Server-supplied penalty summary — canonical source of truth shared across
  // web, mobile and reports to eliminate client-side calculation drift.
  // Past the term a penalty day is a row missed at the end of the term or an
  // extended day missed since (EXT-1) — same count the pending accrual writes.
  const missedInstsCount = pastTermMissedDays(extendedSchedule)
    ?? preMappedInstalments
      .filter((i) => i.status !== 'waived' && new Date(i.dueDate) < today && i.status === 'missed').length;
  const recordedPenalty = (loan.penalties || []).reduce((sum, p) => sum + Number(p.grossPenalty || 0), 0);
  const potentialPenalty = (loan.status === 'closed' || totalOutstanding <= 0) ? 0 : missedInstsCount * Number(loan.penaltyRate || 0);
  const grossPenalty = Math.max(recordedPenalty, potentialPenalty);
  const settledPenalty = (loan.penalties || []).reduce((sum, p) => sum + Number(p.settledAmount || 0), 0);
  const waivedPenalty = (loan.penalties || []).reduce((sum, p) => sum + Number(p.waivedAmount || 0), 0);
  const netDuePenalty = Math.max(0, grossPenalty - settledPenalty - waivedPenalty);

  const penaltySummary = {
    gross: grossPenalty,
    settled: settledPenalty,
    waived: waivedPenalty,
    netDue: netDuePenalty,
    recorded: recordedPenalty,
    potential: potentialPenalty,
  };

  const customerOut = loan.customer
    ? {
        ...loan.customer,
        creditScore: calculateCreditScore(loan.customer.loans || []),
        pan: maskPan(loan.customer.pan),
        aadharNumber: maskAadharNumber(decryptAadharNumber(loan.customer.aadharNumber)),
        guarantors: loan.customer.guarantors?.map((g) => ({
          ...g,
          aadharNumber: maskAadharNumber(decryptAadharNumber(g.aadharNumber)),
        })),
      }
    : loan.customer;
  if (customerOut) {
    delete (customerOut as any).passwordHash;
  }

  // LD-06: the agent "Request preclose" gate and status, same rules as the
  // web loan page (canRequestLoanPreclose + isPrecloseRequestLoan).
  let agentPreclose: { enabled: boolean; amount: number; status: string | null; reviewNotes: string | null } | null = null;
  if (ctx.role === 'agent') {
    const { getSetting } = await import('@/lib/tenant');
    const { AGENT_PRECLOSE_FLAG, LOAN_PRECLOSE_REQUEST, canRequestLoanPreclose, isPrecloseRequestLoan, precloseOutstanding } =
      await import('@/lib/loanPreclosePolicy');
    const enabled = canRequestLoanPreclose(ctx.role, loan.appType, (await getSetting(ctx.tenantId, AGENT_PRECLOSE_FLAG, '0')) === '1')
      && isPrecloseRequestLoan(loan);
    const last = enabled
      ? await prisma.approvalRequest.findFirst({
          where: { tenantId: ctx.tenantId, appType: loan.appType, entityType: 'loan', entityId: loan.id,
            requestType: LOAN_PRECLOSE_REQUEST, requestedById: ctx.userId },
          orderBy: { createdAt: 'desc' },
          select: { status: true, reviewNotes: true },
        })
      : null;
    agentPreclose = { enabled, amount: precloseOutstanding(loan), status: last?.status ?? null, reviewNotes: last?.reviewNotes ?? null };
  }

  // When the loan started: its disbursement is written in the activation
  // transaction (lib/wallet.ts disburseFrom*); a loan with no wallet payout
  // falls back to when it was created.
  const disbursal = await prisma.walletTransaction.findFirst({
    where: { tenantId: ctx.tenantId, appType: ctx.appType, type: 'disburse', refType: 'loan', refId: loan.id },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true },
  });
  const startedAt = loan.status === 'pending_review' ? null : (disbursal?.createdAt ?? loan.createdAt);

  // DEC-03 (B): the "Distributed" view stamps each filled row with the
  // collection that brought the money up to it (entries arrive oldest first).
  const receipts = collectionEntries.map((c: any) => ({
    amount: Number(c.receivedAmount || 0),
    at: c.submittedAt ?? null,
  }));

  return ok({
    ...loan,
    customer: customerOut,
    collectionEntries,
    instalments: instalmentsOut,
    startedAt,
    // DEC-03 (B): the "Distributed" schedule view, computed here for both clients.
    // A spread row is not the row that was edited, so it carries no correction time.
    distributedInstalments: distributeScheduleView(
      instalments.map((i) => ({ ...i, correctedAt: null })), Number(loan.totalCollected), toDateStr(today), receipts,
    ),
    // …and its extended days: the original rows already hold that cash, so an
    // extended day keeps only what is left after the whole schedule (EXT-1).
    distributedExtendedRows: distributeExtendedRowsView(
      extendedSchedule.extendedRows, instalments, Number(loan.totalCollected), toDateStr(today), receipts,
    ),
    restructure,
    extendedSchedule,
    metrics,
    penaltySummary,
    agentPreclose,
  });
}

/**
 * PATCH /api/v1/loans/[id] — request a loan edit.
 * Mirrors the web's approval-gated `requestLoanEdit`: computes a diff of the
 * submitted editable fields vs the current loan and files an ApprovalRequest
 * (requestType 'loan_edit'). Schedule-affecting core fields are rejected if the
 * loan already has repayments (same guard as web). No schedule math runs here.
 */
const LOAN_EDIT_SCALAR_FIELDS = [
  'penaltyRate',
  'voucherRef',
  'loanType',
  'collateralDetails',
  'dueDay',
  'guarantorName',
  'guarantorPhone',
  'guarantorAadhar',
  'guarantorAddress',
  'guarantorRelation',
  'guarantorId',
] as const;
const LOAN_EDIT_CORE_FIELDS = [
  'principal',
  'tenure',
  'frequency',
  'startDate',
  'deductionType',
  'deduction',
] as const;

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (ctx.appType === 'chitfunds') {
    return fail('Not available in Chit Funds module', 403);
  }
  const { id } = await params;

  const patchWhere: any = {
    id,
    tenantId: ctx.tenantId,
    appType: ctx.appType,
    deletedAt: null,
  };
  if (ctx.role === 'agent') {
    patchWhere.customer = buildAgentCustomerAccessWhere({ userId: ctx.userId });
  } else {
    Object.assign(patchWhere, scopedBranchWhere(ctx));
  }

  const loan = await prisma.loan.findFirst({
    where: patchWhere,
    include: { guarantor: true, customer: { select: { phone: true } } },
  });
  if (!loan) return fail('Loan not found', 404);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail('Invalid body', 400);
  }
  const reason = typeof body.reason === 'string' ? body.reason : '';

  const proposed: Record<string, unknown> = {};
  // Scalar (non-schedule) fields — safe to change without regenerating instalments.
  for (const f of LOAN_EDIT_SCALAR_FIELDS) {
    if (body[f] === undefined) continue;
    let current: any;
    if (f === 'guarantorName') current = loan.guarantor?.name;
    else if (f === 'guarantorPhone') current = loan.guarantor?.phone;
    else if (f === 'guarantorAadhar') current = loan.guarantor?.aadharNumber;
    else if (f === 'guarantorAddress') current = loan.guarantor?.address;
    else if (f === 'guarantorRelation') current = loan.guarantor?.relation;
    else if (f === 'guarantorId') current = loan.guarantorId;
    else current = (loan as any)[f];

    const next = body[f];
    const changed =
      f === 'penaltyRate' || f === 'dueDay'
        ? Number(current ?? 0) !== Number(next ?? 0)
        : String(current ?? '') !== String(next ?? '');
    if (changed) proposed[f] = f === 'penaltyRate' || f === 'dueDay' ? (next === null ? null : Number(next)) : next;
  }

  // Core schedule fields — guard against loans with recorded activity.
  let coreChanged = false;
  for (const f of LOAN_EDIT_CORE_FIELDS) {
    if (body[f] === undefined) continue;
    const current = f === 'startDate' ? new Date(loan.startDate).toISOString().slice(0, 10) : (loan as any)[f];
    const next = f === 'startDate' ? String(body[f]).slice(0, 10) : body[f];
    const changed =
      f === 'frequency' || f === 'startDate' || f === 'deductionType'
        ? String(current ?? '') !== String(next ?? '')
        : Number(current ?? 0) !== Number(next ?? 0);
    if (changed) {
      proposed[f] = f === 'principal' || f === 'tenure' || f === 'deduction' ? Number(next) : next;
      coreChanged = true;
    }
  }

  if (proposed.dueDay !== undefined && Number(loan.dueDay ?? 0) !== Number(proposed.dueDay)) {
    coreChanged = true;
  }

  if (coreChanged) {
    const { hasFinancialActivity } = await import('@/lib/repayments');
    if (await hasFinancialActivity(id)) {
      return fail(
        'Schedule cannot be regenerated: loan has recorded repayments. Close & renew instead.',
        409,
      );
    }
  }

  const principal = proposed.principal !== undefined ? Number(proposed.principal) : Number(loan.principal);
  const rate = proposed.deduction !== undefined ? Number(proposed.deduction) : Number(loan.deduction);
  const tenure = proposed.tenure !== undefined ? Number(proposed.tenure) : Number(loan.tenure);
  const penaltyRate = proposed.penaltyRate !== undefined ? Number(proposed.penaltyRate) : Number(loan.penaltyRate);

  const numericValidation = validateLoanNumericInputs({ principal, rate, tenure, penaltyRate });
  if (!numericValidation.valid) {
    return fail(numericValidation.error, 400);
  }

  const effectiveDeductionType = String(proposed.deductionType ?? loan.deductionType);
  if (isInterestOnly(effectiveDeductionType) && !(await isInterestOnlyEnabled(ctx.tenantId))) {
    return fail('Interest-Only is not enabled for this account', 403);
  }

  if (proposed.guarantorPhone) {
    const guarantorPhoneValidation = validateGuarantorPhone({
      customerPhone: loan.customer?.phone,
      guarantorPhone: String(proposed.guarantorPhone),
    });
    if (!guarantorPhoneValidation.valid) {
      return fail(guarantorPhoneValidation.error, 400);
    }
  }

  const effectiveFrequency = String(proposed.frequency ?? loan.frequency);
  const effectiveDueDay = proposed.dueDay !== undefined ? proposed.dueDay : (body.dueDay !== undefined ? body.dueDay : undefined);
  if (effectiveDueDay !== undefined && effectiveDueDay !== null) {
    const dueDayNum = Number(effectiveDueDay);
    if (effectiveFrequency === 'weekly' || effectiveFrequency === 'biweekly') {
      if (!Number.isInteger(dueDayNum) || dueDayNum < 0 || dueDayNum > 6) {
        return fail('dueDay must be an integer between 0 and 6 for weekly/biweekly loans', 400);
      }
    } else if (effectiveFrequency === 'monthly') {
      if (!Number.isInteger(dueDayNum) || dueDayNum < 1 || dueDayNum > 28) {
        return fail('dueDay must be an integer between 1 and 28 for monthly loans', 400);
      }
    }
  } else if ((effectiveFrequency === 'weekly' || effectiveFrequency === 'biweekly' || effectiveFrequency === 'monthly') && proposed.frequency !== undefined && effectiveDueDay === null) {
    return fail(`dueDay is required for ${effectiveFrequency} loans`, 400);
  }

  if (Object.keys(proposed).length === 0) return fail('No changes detected', 400);

  await prisma.approvalRequest.create({
    data: {
      tenantId: ctx.tenantId,
      appType: ctx.appType,
      requestType: 'loan_edit',
      entityType: 'loan',
      entityId: id,
      requestedById: ctx.userId,
      requestedChanges: JSON.stringify(proposed),
      reason,
      status: 'pending',
    },
  });

  // Branch admins + tenant superadmins, one per-user row each (own read state)
  // plus a push — not a single shared admin row.
  const { notifyApprovers } = await import('@/lib/notify/approvers');
  await notifyApprovers({
    tenantId: ctx.tenantId,
    branchId: loan.branchId,
    requesterBranchId: ctx.branchId,
    requesterRole: ctx.role,
    appType: ctx.appType,
    type: 'loan_edit_review',
    icon: 'rate_review',
    title: 'Loan edit pending review',
    message: `Edit requested for loan ${loan.loanCode}.`,
    link: modulePath(ctx.appType, '/approvals'),
  });

  return ok({ requested: true, changes: proposed });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (ctx.appType === 'chitfunds') {
    return fail('Not available in Chit Funds module', 403);
  }

  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) {
    return fail('Forbidden', 403);
  }

  const { id: loanId } = await params;
  const loan = await prisma.loan.findFirst({
    where: { id: loanId, tenantId: ctx.tenantId, appType: ctx.appType, ...scopedBranchWhere(ctx) },
    include: { guarantor: true, customer: { select: { phone: true } }, goldCollateral: true }
  });

  if (!loan) return fail('Loan not found', 404);
  if (loan.status === 'written_off') return fail('Conflict', 409);

  try {
    const body = await req.json();
    const principal = Number(body.principal) || 0;
    const interestType = String(body.deductionType || 'upfront_fixed');
    const rate = Number(body.deduction) || 0;
    const frequency = String(body.frequency);
    const tenure = Number(body.tenure) || 1;
    const startDateStr = String(body.startDate);
    const penaltyRate = Number(body.penaltyRate) || 0;
    const voucherRef = String(body.voucherRef || '');
    const loanType = String(body.loanType || '');
    const collateralDetails = body.collateralDetails ? String(body.collateralDetails) : null;
    const guarantorName = body.guarantorName ? String(body.guarantorName) : '';
    const guarantorPhone = body.guarantorPhone ? String(body.guarantorPhone) : '';
    const guarantorAadhar = body.guarantorAadhar ? String(body.guarantorAadhar) : '';
    const guarantorAddress = body.guarantorAddress ? String(body.guarantorAddress) : '';
    const guarantorRelation = body.guarantorRelation ? String(body.guarantorRelation) : '';
    const guarantorIdFromForm = body.guarantorId ? String(body.guarantorId) : null;
    const guarantorPhotoUrl = body.guarantorPhotoUrl ? String(body.guarantorPhotoUrl) : null;
    const dueDay = body.dueDay != null ? Number(body.dueDay) : null;

    const startDate = new Date(startDateStr);
    const numericValidation = validateLoanNumericInputs({ principal, rate, tenure, penaltyRate });
    if (!numericValidation.valid) {
      return fail(numericValidation.error, 400);
    }

    // Same opt-in gate as origination, so an edit can't switch a loan onto a model
    // the tenant isn't entitled to.
    if (isInterestOnly(interestType) && !(await isInterestOnlyEnabled(ctx.tenantId))) {
      return fail('Interest-Only is not enabled for this account', 403);
    }

    const guarantorPhoneValidation = validateGuarantorPhone({
      customerPhone: loan.customer?.phone,
      guarantorPhone,
    });
    if (!guarantorPhoneValidation.valid) {
      return fail(guarantorPhoneValidation.error, 400);
    }

    const coreChanged = 
      Number(loan.principal) !== principal ||
      Number(loan.tenure) !== tenure ||
      loan.frequency !== frequency ||
      loan.dueDay !== dueDay ||
      new Date(loan.startDate).toISOString().slice(0, 10) !== startDate.toISOString().slice(0, 10);

    if (coreChanged) {
      if (await hasFinancialActivity(loanId)) {
        return fail('Cannot reschedule a loan that already has payment history. Please close and renew this loan instead.', 409);
      }
    }

    const endDate = calculateEndDate(startDate, frequency, tenure);
    const calculation = calculateLoanPreview({
      principal,
      interestType,
      interestRate: rate,
      tenure,
      frequency,
      startDate,
      dueDay,
    });

    const disbursed = calculation.disbursedAmount;
    const totalPayable = calculation.totalPayable;
    const perInstalment = calculation.perInstalment;
    const deduction = calculation.deduction;

    await prisma.$transaction(async (tx) => {
      let currentGuarantorId = guarantorIdFromForm || loan.guarantorId;
      if (guarantorName && guarantorPhone) {
        let gPhoto = guarantorPhotoUrl || loan.guarantor?.photo || null;

        const gData = {
          customerId: loan.customerId,
          name: guarantorName,
          phone: guarantorPhone,
          aadharNumber: guarantorAadhar ? encryptAadharNumber(guarantorAadhar) : undefined,
          address: guarantorAddress || undefined,
          relation: guarantorRelation || undefined,
          photo: gPhoto || undefined
        };

        if (currentGuarantorId) {
          await tx.guarantor.update({
            where: { id: currentGuarantorId },
            data: gData
          });
        } else {
          const g = await tx.guarantor.create({
            data: gData
          });
          currentGuarantorId = g.id;
        }
      }

      await tx.loan.update({
        where: { id: loanId },
        data: {
          principal,
          deduction,
          deductionType: interestType,
          disbursed,
          frequency,
          dueDay,
          tenure,
          startDate,
          endDate,
          perInstalment,
          penaltyRate,
          voucherRef,
          loanType: ctx.appType === 'goldloan' ? 'gold' : loanType,
          collateralDetails,
          totalPayable,
          guarantorId: currentGuarantorId,
          totalInstalments: calculation.schedule.length,
          // Keep servicing state in step with the edited terms. Switching a loan
          // away from Interest-Only clears both so the columns never hold stale
          // figures for a model that doesn't use them. An edit can only reach here
          // before any money has moved (hasFinancialActivity guard above), so
          // resetting outstanding principal to the new principal is safe.
          interestRate: isInterestOnly(interestType) ? rate : null,
          outstandingPrincipal: isInterestOnly(interestType) ? principal : null,
        }
      });

      if (ctx.appType === 'goldloan') {
        const goldBody = body.goldCollateral || {};
        await tx.goldLoanCollateral.upsert({
          where: { loanId },
          update: {
            packetNo: goldBody.packetNo || null,
            ornamentDescription: goldBody.ornamentDescription || null,
            grossWeightGrams: Number(goldBody.grossWeightGrams) || 0,
            netWeightGrams: Number(goldBody.netWeightGrams) || 0,
            purityKarat: goldBody.purityKarat || '22K',
            marketRatePerGram: goldBody.marketRatePerGram ? Number(goldBody.marketRatePerGram) : null,
            assessedValue: goldBody.assessedValue ? Number(goldBody.assessedValue) : null,
            eligibleLtvPercent: goldBody.eligibleLtvPercent ? Number(goldBody.eligibleLtvPercent) : null,
            storageLocation: goldBody.storageLocation || null,
            valuerName: goldBody.valuerName || null,
            valuationDate: goldBody.valuationDate ? new Date(goldBody.valuationDate) : null,
            photoPath: goldBody.photoPath || null,
            documentPath: goldBody.documentPath || null
          },
          create: {
            tenantId: ctx.tenantId,
            branchId: loan.branchId,
            loanId,
            customerId: loan.customerId,
            packetNo: goldBody.packetNo || null,
            ornamentDescription: goldBody.ornamentDescription || null,
            grossWeightGrams: Number(goldBody.grossWeightGrams) || 0,
            netWeightGrams: Number(goldBody.netWeightGrams) || 0,
            purityKarat: goldBody.purityKarat || '22K',
            marketRatePerGram: goldBody.marketRatePerGram ? Number(goldBody.marketRatePerGram) : null,
            assessedValue: goldBody.assessedValue ? Number(goldBody.assessedValue) : null,
            eligibleLtvPercent: goldBody.eligibleLtvPercent ? Number(goldBody.eligibleLtvPercent) : null,
            storageLocation: goldBody.storageLocation || null,
            valuerName: goldBody.valuerName || null,
            valuationDate: goldBody.valuationDate ? new Date(goldBody.valuationDate) : null,
            photoPath: goldBody.photoPath || null,
            documentPath: goldBody.documentPath || null,
            releaseStatus: 'pledged'
          }
        });

        await tx.loan.update({
          where: { id: loanId },
          data: {
            collateralDetails: JSON.stringify(goldBody)
          }
        });
      }

      if (coreChanged) {
        await tx.instalment.deleteMany({ where: { loanId } });

        const instalments = calculation.schedule.map((item) => ({
          loanId,
          instalmentNo: item.instalmentNo,
          dueDate: new Date(item.dueDate),
          dueAmount: item.dueAmount,
          status: 'upcoming' as const,
        }));

        await tx.instalment.createMany({ data: instalments });

        await tx.loan.update({
          where: { id: loanId },
          data: { paidCount: 0 },
        });
      }
    });

    await writeAudit({
      tenantId: ctx.tenantId,
      userId: ctx.userId,
      action: 'update',
      entityType: 'loan',
      entityId: loanId,
      newValue: { principal, tenure, coreChanged }
    });

    return ok({ success: true });
  } catch (e: any) {
    console.error('[/api/v1/loans/[id] PUT]', e);
    return fail(e?.message ?? 'Loan update failed', 500);
  }
}
