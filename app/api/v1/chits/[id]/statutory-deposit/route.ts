import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext } from '@/lib/api/v1-auth';
import { canAdminChits, canReleaseChitPayout, canViewChits, getChitApprovalPolicy } from '@/lib/chits/access';
import {
  listChitStatutoryDeposits,
  recordChitStatutoryDeposit,
  releaseChitStatutoryDeposit,
  STATUTORY_DEPOSIT_TYPES,
  STATUTORY_RELEASE_RULES,
} from '@/lib/chits/statutoryDeposit';

const recordSchema = z.object({
  auctionId: z.string().min(1).optional().nullable(),
  periodNumber: z.number().int().min(1).optional(),
  depositName: z.string().trim().min(1).max(191).optional(),
  depositType: z.enum(STATUTORY_DEPOSIT_TYPES).optional(),
  bankName: z.string().trim().min(1).max(191),
  bankBranch: z.string().trim().max(191).optional().nullable(),
  receiptOrFdrNo: z.string().trim().min(1).max(100),
  registrarOffice: z.string().trim().max(191).optional().nullable(),
  depositAmount: z.number().positive(),
  depositDate: z.string().min(4),
  releaseRule: z.enum(STATUTORY_RELEASE_RULES).optional(),
  customReleaseDate: z.string().optional().nullable(),
  notes: z.string().max(2000).optional().nullable(),
});

const releaseSchema = z.object({
  depositId: z.string().min(1),
  releaseOrderNo: z.string().trim().min(1).max(100),
  releasedAt: z.string().optional(),
  releasedAmount: z.number().positive().optional(),
  creditToCompanyLedger: z.boolean().optional(),
  forceEarlyRelease: z.boolean().optional(),
  notes: z.string().max(2000).optional().nullable(),
});

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!canViewChits(ctx.role)) return fail('Forbidden', 403);
  const { id } = await params;

  try {
    const items = await listChitStatutoryDeposits(
      {
        tenantId: ctx.tenantId,
        appType: 'chitfunds',
        branchId: ctx.branchId,
        role: ctx.role,
        userId: ctx.userId,
      },
      id,
    );
    return ok({ deposits: items });
  } catch (e: any) {
    return fail(e?.message ?? 'Failed to list statutory deposits', 500);
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!canAdminChits(ctx.role)) return fail('Forbidden', 403);
  const { id } = await params;

  const parsed = recordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid statutory deposit payload', 400);

  const depositDate = new Date(parsed.data.depositDate);
  if (Number.isNaN(depositDate.getTime())) return fail('Invalid deposit date', 400);
  const customReleaseDate = parsed.data.customReleaseDate ? new Date(parsed.data.customReleaseDate) : null;
  if (customReleaseDate && Number.isNaN(customReleaseDate.getTime())) return fail('Invalid custom release date', 400);

  try {
    const row = await prisma.$transaction((tx) =>
      recordChitStatutoryDeposit(
        tx,
        {
          tenantId: ctx.tenantId,
          appType: 'chitfunds',
          branchId: ctx.branchId,
          role: ctx.role,
          userId: ctx.userId,
        },
        {
          chitGroupId: id,
          ...parsed.data,
          depositDate,
          customReleaseDate,
        },
      ),
    );
    return ok({
      deposit: {
        ...row,
        depositAmount: Number(row.depositAmount),
      },
    });
  } catch (e: any) {
    return fail(e?.message ?? 'Failed to record statutory deposit', 400);
  }
}

export async function PATCH(
  req: NextRequest,
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  const approvalPolicy = await getChitApprovalPolicy(ctx.tenantId);
  if (!canReleaseChitPayout(ctx.role, null, approvalPolicy)) {
    return fail('Forbidden', 403);
  }

  const parsed = releaseSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail('Invalid release payload', 400);

  const releasedAt = parsed.data.releasedAt ? new Date(parsed.data.releasedAt) : new Date();
  if (Number.isNaN(releasedAt.getTime())) return fail('Invalid release date', 400);

  try {
    const updated = await prisma.$transaction((tx) =>
      releaseChitStatutoryDeposit(
        tx,
        {
          tenantId: ctx.tenantId,
          appType: 'chitfunds',
          branchId: ctx.branchId,
          role: ctx.role,
          userId: ctx.userId,
        },
        {
          ...parsed.data,
          releasedAt,
        },
      ),
    );
    return ok({
      deposit: {
        ...updated,
        depositAmount: Number(updated.depositAmount),
        releasedAmount: updated.releasedAmount != null ? Number(updated.releasedAmount) : null,
      },
    });
  } catch (e: any) {
    return fail(e?.message ?? 'Failed to release statutory deposit', 400);
  }
}
