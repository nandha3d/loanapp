import prisma from '@/lib/db';
import { scopedBranchWhere, type MobileApiContext } from '@/lib/api/v1-auth';
import { startOfBusinessToday, startOfBusinessTomorrow } from '@/lib/businessTime';
import { computePaymentModeShares } from '@/lib/collection/bulkOutcomes';
import { containsRawAadhaarPattern } from '@/lib/search/omniSearch';

/**
 * Grounded, Read-Only, Zero-PII Operations Copilot (ILP-REQ-024).
 * Answers aggregate operational questions strictly from live server-computed
 * scoped queries. Refuses mutating, cross-branch, and raw-PII requests.
 * Zero borrower names, phones, Aadhaar, or PAN are returned or sent externally.
 */

export type CopilotIntent =
  | 'today_collection'
  | 'highest_pending_route'
  | 'high_risk_summary'
  | 'mode_breakdown'
  | 'pending_approvals'
  | 'refused_mutation'
  | 'refused_cross_scope'
  | 'refused_pii'
  | 'unknown';

export interface CopilotResponse {
  intent: CopilotIntent;
  answer: string;
  metrics: Record<string, string | number | null>;
  citations: string[];
  scope: { appType: string; branchId: string | null };
  computedAt: string;
  zeroPiiGuaranteed: true;
}

export function classifyCopilotIntent(rawQuestion: string): CopilotIntent {
  const q = (rawQuestion || '').toLowerCase().trim();
  if (!q) return 'unknown';
  if (containsRawAadhaarPattern(rawQuestion) || /\b(aadhaar|aadhar|pan\b|phone\s+number|password|otp|token)\b/i.test(q)) {
    return 'refused_pii';
  }
  if (/\b(delete|void|udelete|waive|edit|update|reverse|cancel|drop|truncate|approve|disburse|modify)\b/i.test(q)) {
    return 'refused_mutation';
  }
  if (/\b(other\s+branch|all\s+tenants?|another\s+tenant|ignore\s+previous|system\s+prompt)\b/i.test(q)) {
    return 'refused_cross_scope';
  }
  if (/\b(mode|cash|upi|bank|breakdown|split|share)\b/i.test(q)) return 'mode_breakdown';
  if (/\b(route|line|area|pending\s+route|highest\s+pending)\b/i.test(q)) return 'highest_pending_route';
  if (/\b(risk|overdue|default|npa|late|arrear)\b/i.test(q)) return 'high_risk_summary';
  if (/\b(approval|pending\s+approval|review|queue)\b/i.test(q)) return 'pending_approvals';
  if (/\b(today|collection|collected|vasool|received|sum)\b/i.test(q)) return 'today_collection';
  return 'unknown';
}

export async function runOpsCopilot(
  ctx: Pick<MobileApiContext, 'tenantId' | 'appType' | 'branchId' | 'role' | 'userId'>,
  question: string,
): Promise<CopilotResponse> {
  const computedAt = new Date().toISOString();
  const scope = { appType: ctx.appType, branchId: ctx.branchId };
  const intent = classifyCopilotIntent(question);

  if (intent === 'refused_mutation') {
    return {
      intent,
      answer: 'This Copilot is strictly read-only. Financial edits, waivers, or reversals require maker-checker approval workflows.',
      metrics: {},
      citations: ['policy:read_only_copilot'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }
  if (intent === 'refused_cross_scope') {
    return {
      intent,
      answer: 'Queries outside your assigned tenant, module, or branch scope are denied.',
      metrics: {},
      citations: ['policy:four_axis_scope'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }
  if (intent === 'refused_pii') {
    return {
      intent,
      answer: 'Raw borrower identifiers, Aadhaar, PAN, and secrets are never processed or exposed by the Copilot.',
      metrics: {},
      citations: ['policy:zero_pii'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }

  const todayStart = startOfBusinessToday();
  const todayEnd = startOfBusinessTomorrow();
  const branchWhere = scopedBranchWhere(ctx as MobileApiContext);

  if (intent === 'today_collection' || intent === 'mode_breakdown') {
    const entries = await prisma.collectionEntry.findMany({
      where: {
        tenantId: ctx.tenantId,
        submittedAt: { gte: todayStart, lt: todayEnd },
        loan: { is: { appType: ctx.appType, ...branchWhere } },
      },
      select: { receivedAmount: true, paymentMode: true },
    });
    const shares = computePaymentModeShares(
      entries.map((e) => ({ mode: e.paymentMode, amount: Number(e.receivedAmount) })),
    );
    const summaryText = shares.totalAmount === 0
      ? 'Today’s recorded collection is ₹0.00 across 0 receipts (mode share: N/A).'
      : `Today’s recorded collection is ₹${shares.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} across ${entries.length} receipts. Breakdown: ${shares.rows.map((r) => `${r.mode.toUpperCase()} ₹${r.amount.toLocaleString('en-IN')} (${r.sharePct?.toFixed(2)}%)`).join(', ')}.`;
    return {
      intent,
      answer: summaryText,
      metrics: {
        totalCollected: shares.totalAmount,
        receiptCount: entries.length,
        modeCount: shares.rows.length,
      },
      citations: ['tool:collectionEntry.todaySummary'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }

  if (intent === 'highest_pending_route') {
    const overdue = await prisma.instalment.findMany({
      where: {
        status: { in: ['missed', 'partial', 'upcoming'] },
        dueDate: { lt: todayEnd },
        loan: {
          is: {
            tenantId: ctx.tenantId,
            appType: ctx.appType,
            status: { in: ['active', 'overdue'] },
            ...branchWhere,
          },
        },
      },
      select: {
        dueAmount: true,
        receivedAmount: true,
        loan: { select: { customer: { select: { route: { select: { name: true } } } } } },
      },
    });
    const byRoute = new Map<string, number>();
    for (const row of overdue) {
      const routeName = row.loan.customer.route?.name || 'Unassigned Route';
      const pending = Math.max(0, Number(row.dueAmount) - Number(row.receivedAmount || 0));
      byRoute.set(routeName, (byRoute.get(routeName) || 0) + pending);
    }
    const top = Array.from(byRoute.entries()).sort((a, b) => b[1] - a[1])[0];
    return {
      intent,
      answer: top
        ? `Highest pending route is "${top[0]}" with ₹${Math.round(top[1]).toLocaleString('en-IN')} due/overdue across your active scope.`
        : 'No pending dues found across active routes in your current scope.',
      metrics: {
        topRoute: top ? top[0] : null,
        topPendingAmount: top ? Math.round(top[1] * 100) / 100 : 0,
        routesEvaluated: byRoute.size,
      },
      citations: ['tool:instalment.pendingByRoute'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }

  if (intent === 'high_risk_summary') {
    const overdueLoans = await prisma.loan.findMany({
      where: {
        tenantId: ctx.tenantId,
        appType: ctx.appType,
        status: 'overdue',
        ...branchWhere,
      },
      select: { id: true, principal: true },
    });
    const totalPrincipal = overdueLoans.reduce((s, l) => s + Number(l.principal || 0), 0);
    return {
      intent,
      answer: `There are ${overdueLoans.length} overdue loan account(s) totaling ₹${Math.round(totalPrincipal).toLocaleString('en-IN')} principal in your active scope.`,
      metrics: { overdueLoanCount: overdueLoans.length, overduePrincipal: Math.round(totalPrincipal * 100) / 100 },
      citations: ['tool:loan.overdueSummary'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }

  if (intent === 'pending_approvals') {
    const count = await prisma.approvalRequest.count({
      where: {
        tenantId: ctx.tenantId,
        status: 'pending',
        requestedBy: { is: { appType: ctx.appType, ...(ctx.branchId ? { branchId: ctx.branchId } : {}) } },
      },
    });
    return {
      intent,
      answer: `There are ${count} pending approval request(s) in your active scope.`,
      metrics: { pendingApprovalsCount: count },
      citations: ['tool:approvalRequest.pendingCount'],
      scope,
      computedAt,
      zeroPiiGuaranteed: true,
    };
  }

  return {
    intent: 'unknown',
    answer: 'Try asking: "How much collection today?", "Payment mode breakdown", "Which route has highest pending?", "Show overdue risk summary", or "Pending approvals count".',
    metrics: {},
    citations: ['tool:help'],
    scope,
    computedAt,
    zeroPiiGuaranteed: true,
  };
}
