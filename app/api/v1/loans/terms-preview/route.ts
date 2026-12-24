import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/db';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import { ok, fail } from '@/lib/api/v1-envelope';
import { canCreateLoanForRole } from '@/lib/loanPolicy';
import { buildHpOriginationTerms } from '@/lib/autofinance/origination';
import { ornamentTotals, resolveOrnamentLine } from '@/lib/gold/ornaments';

const n = z.number().nonnegative().optional();
const hp = z.object({
  vehicleValue: z.number().positive(), downPayment: n, interestRate: n,
  interestMethod: z.enum(['flat','diminishing']), roundOffEmi: z.boolean(),
  startDate: z.iso.date(), firstDueDate: z.iso.date().optional(),
  tenureMonths: z.int().positive().max(1200), dueDay: z.int().min(1).max(31).optional(),
  handLoanAmount: n, insuranceCharge: n, documentCharge: n, brokerCommission: n,
  payoutAmount1: n, payoutAmount2: n, payoutMode1: z.string().optional(), payoutMode2: z.string().optional(),
});
const items = z.array(z.object({ quantity: n, grossWeightGrams: n, wastageGrams: n, netWeightGrams: n, ratePerGram: n }));

export async function GET(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (ctx.appType !== 'autofinance' || !canCreateLoanForRole(ctx.role)) return fail('Forbidden',403);
  return ok(await prisma.financePartner.findMany({
    where: { tenantId: ctx.tenantId, appType: ctx.appType, ...scopedBranchWhere(ctx), deletedAt: null, status: 'active' },
    select: { id: true, type: true, name: true, commissionRate: true }, orderBy: { name: 'asc' },
  }));
}

export async function POST(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!canCreateLoanForRole(ctx.role)) return fail('Forbidden',403);
  const body = await req.json().catch(() => null);
  if (ctx.appType === 'goldloan') {
    const input = items.safeParse(body?.items);
    if (!input.success) return fail('Invalid ornaments',400);
    return ok({ ...ornamentTotals(input.data), lines: input.data.map(resolveOrnamentLine) });
  }
  if (ctx.appType !== 'autofinance') return fail('Forbidden',403);
  const parsed = hp.safeParse(body);
  if (!parsed.success) return fail('Invalid hire purchase terms',400);
  try {
    return ok(buildHpOriginationTerms(parsed.data));
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Invalid hire purchase terms',400);
  }
}
