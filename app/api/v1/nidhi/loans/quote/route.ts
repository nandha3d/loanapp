import { NextRequest } from 'next/server';
import { z } from 'zod';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { getNidhiEdition, isNidhiStaffScope } from '@/lib/nidhi/edition';
import {
  buildNidhiReducingBalanceSchedule,
  validateNidhiSecuredLoanPolicy,
} from '@/lib/nidhi/lending';

const quoteSchema = z.object({
  memberStatus: z.string().min(1),
  isFirstNamedJointHolder: z.boolean().default(true),
  collateralClass: z.string().min(1),
  assessedValue: z.union([z.string(), z.number()]),
  requestedPrincipal: z.union([z.string(), z.number()]),
  tenureMonths: z.number().int().positive(),
  annualRatePct: z.number().nonnegative(),
  highestDepositRatePct: z.number().nonnegative(),
  existingMemberExposure: z.union([z.string(), z.number()]).default('0.00'),
  memberExposureCap: z.union([z.string(), z.number()]),
  fundingSource: z.string().optional(),
  valuationAgeDays: z.number().int().nonnegative().optional(),
  fdMaturityDate: z.string().optional().nullable(),
  loanMaturityDate: z.string().optional().nullable(),
  fdAlreadyLiened: z.boolean().optional(),
  allowUnapprovedRateStep: z.boolean().optional(),
  startDate: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const edition = getNidhiEdition();
  if (!edition) return fail('Not found', 404);
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!isNidhiStaffScope(edition, ctx) || !ctx.branchId) return fail('Forbidden', 403);

  const parsed = quoteSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid loan quote request', 400);

  const startDate = parsed.data.startDate ? new Date(parsed.data.startDate) : new Date();
  if (Number.isNaN(startDate.getTime())) return fail('Invalid start date', 400);

  try {
    const policyCheck = validateNidhiSecuredLoanPolicy({
      ...parsed.data,
      tenantId: ctx.tenantId,
      appType: ctx.appType,
      branchId: ctx.branchId,
      fdMaturityDate: parsed.data.fdMaturityDate ? new Date(parsed.data.fdMaturityDate) : null,
      loanMaturityDate: parsed.data.loanMaturityDate ? new Date(parsed.data.loanMaturityDate) : null,
    });
    const schedule = buildNidhiReducingBalanceSchedule({
      principal: parsed.data.requestedPrincipal,
      annualRatePct: parsed.data.annualRatePct,
      tenureMonths: parsed.data.tenureMonths,
      startDate,
    });
    return ok({
      currency: 'INR',
      policyCheck,
      schedule,
      executionAllowed: false,
    });
  } catch (e: any) {
    return fail(e?.message ?? 'Loan quote rejected', 400);
  }
}
