import { canUseModule } from '@/lib/api/moduleAccess';
import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, resolveWriteBranchId, scopedBranchWhere } from '@/lib/api/v1-auth';
import { validateChitConfig, validateChitEngineConfig } from '@/lib/chits/validation';
import {
  mapBiddingModeToAuctionType,
  parseChitEngineConfig,
  serializeChitEngineConfig,
} from '@/lib/chits/engineTypes';
import { assertChitEngineTypeEnabled } from '@/lib/chits/settings';
import { generateCode } from '@/lib/utils';

function dateOrNow(value?: string) {
  if (!value) return new Date();
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error('startDate is invalid');
  return date;
}

export async function GET(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!await canUseModule(ctx, 'chitfunds')) return fail('Forbidden', 403);

  try {
    const groups = await prisma.chitGroup.findMany({
      where: {
        tenantId: ctx.tenantId,
        appType: 'chitfunds',
        ...scopedBranchWhere(ctx),
        deletedAt: null,
      },
      include: {
        _count: { select: { members: true, auctions: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return ok(groups);
  } catch (e: any) {
    return fail(e?.message ?? 'Failed to load chit groups', 500);
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!await canUseModule(ctx, 'chitfunds')) return fail('Forbidden', 403);
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);

  const body = await req.json().catch(() => null) as any;
  const name = body?.name?.trim();
  const chitValue = Number(body?.chitValue);
  const monthlyContrib = Number(body?.monthlyContrib ?? body?.installmentAmount);
  const totalMembers = Number(body?.totalMembers);
  const durationMonths = Number(body?.durationMonths ?? totalMembers);
  const commissionPct = Number(body?.commissionPct ?? 5);
  const memberIds = ((body?.memberIds ?? []) as string[]).map(String).filter(Boolean);
  const rawForemen = Array.isArray(body?.foremen) ? (body.foremen as Array<{ userId?: string; roleLabel?: string; isPrimary?: boolean }>) : [];

  if (!name) return fail('name is required', 400);
  if (!Number.isFinite(chitValue) || chitValue <= 0) return fail('chitValue must be greater than zero', 400);
  if (!Number.isFinite(monthlyContrib) || monthlyContrib <= 0) return fail('monthlyContrib must be greater than zero', 400);
  if (!Number.isInteger(totalMembers) || totalMembers <= 0) return fail('totalMembers must be a positive integer', 400);
  if (!Number.isFinite(commissionPct) || commissionPct < 0) return fail('commissionPct must be zero or greater', 400);
  if (memberIds.length > totalMembers) return fail('memberIds cannot exceed totalMembers', 400);

  try {
    const rawEngineType =
      body?.chitEngineType ??
      (body?.auctionType === 'lottery'
        ? 'PURE_LOTTERY'
        : body?.auctionType === 'fixed_rotation'
          ? 'FIXED_ROTATION'
          : 'AUCTION_STANDARD');
    const chitEngineType = await assertChitEngineTypeEnabled(ctx.tenantId, String(rawEngineType));
    const parsedEngineConfig = parseChitEngineConfig(body?.engineConfig ?? null, chitEngineType);
    parsedEngineConfig.foremanCompensation.commissionPct = commissionPct;
    if (body?.minDiscountPct != null) parsedEngineConfig.discountRules.minDiscountPct = Number(body.minDiscountPct);
    if (body?.maxDiscountPct !== undefined) {
      parsedEngineConfig.discountRules.maxDiscountPct = body.maxDiscountPct == null ? null : Number(body.maxDiscountPct);
    }

    const auctionType =
      body?.auctionType ?? mapBiddingModeToAuctionType(chitEngineType, parsedEngineConfig.biddingMode);
    const dividendPolicy = body?.dividendPolicy ?? 'ALL_MEMBERS';
    const dividendDistribution =
      body?.dividendDistribution ??
      (parsedEngineConfig.dividendDistributionMode === 'DEFERRED_BONUS_POOL'
        ? 'DEFERRED_BONUS_POOL'
        : parsedEngineConfig.dividendDistributionMode === 'NONE'
          ? 'NONE'
          : 'ADJUST_NEXT_DUE');

    validateChitEngineConfig(chitEngineType, parsedEngineConfig, {
      totalMembers,
      requireScheduleRows: false,
    });
    validateChitConfig({
      auctionType,
      commissionBasis: body?.commissionBasis ?? 'BID_DISCOUNT',
      dividendPolicy,
      dividendDistribution,
      tieBreakRule: body?.tieBreakRule ?? 'EARLIEST_BID',
      minDiscountPct: body?.minDiscountPct == null ? null : Number(body.minDiscountPct),
      maxDiscountPct: body?.maxDiscountPct == null ? null : Number(body.maxDiscountPct),
      fixedDiscountPct: body?.fixedDiscountPct == null ? null : Number(body.fixedDiscountPct),
    });

    // SCOPE-7: stamp the branch the caller is actually working, resolved and
    // tenant-validated.
    const branchId = await resolveWriteBranchId(ctx);
    const validForemenUsers = rawForemen.length
      ? await prisma.user.findMany({
          where: {
            id: { in: rawForemen.map((f) => String(f.userId || '')).filter(Boolean) },
            tenantId: ctx.tenantId,
            status: 'active',
            deletedAt: null,
          },
          select: { id: true, name: true },
        })
      : [];
    const foremanNameById = new Map(validForemenUsers.map((u) => [u.id, u.name]));
    const foremanEntries = rawForemen
      .filter((f) => f?.userId && foremanNameById.has(String(f.userId)))
      .reduce<Array<{ userId: string; roleLabel: string; isPrimary: boolean }>>((acc, f) => {
        const uid = String(f.userId);
        if (acc.some((x) => x.userId === uid)) return acc;
        acc.push({
          userId: uid,
          roleLabel: (f.roleLabel || 'Foreman').trim().slice(0, 60) || 'Foreman',
          isPrimary: Boolean(f.isPrimary) || acc.length === 0,
        });
        return acc;
      }, []);
    // Auto-assign the logged-in creator as Organizer / Foreman if no foremen were passed
    if (foremanEntries.length === 0 && ctx.userId) {
      const creatorUser = await prisma.user.findFirst({
        where: {
          id: ctx.userId,
          tenantId: ctx.tenantId,
          status: 'active',
          deletedAt: null,
        },
        select: { id: true, name: true },
      });
      if (creatorUser) {
        foremanNameById.set(creatorUser.id, creatorUser.name);
        foremanEntries.push({
          userId: creatorUser.id,
          roleLabel: 'Organizer / Foreman',
          isPrimary: true,
        });
      }
    }
    const computedForemanName =
      body?.foremanName ??
      (foremanEntries.length ? foremanEntries.map((f) => foremanNameById.get(f.userId)).filter(Boolean).join(', ') : null);

    const group = await prisma.$transaction(async (tx) => {
      const existingCount = await tx.chitGroup.count({ where: { tenantId: ctx.tenantId } });
      const groupCode = generateCode('CF', existingCount + 1, 5);
      const created = await tx.chitGroup.create({
        data: {
          tenantId: ctx.tenantId,
          appType: 'chitfunds',
          branchId: branchId || null,
          groupCode,
          name,
          chitValue,
          monthlyContrib,
          totalMembers,
          durationMonths,
          commissionPct,
          startDate: dateOrNow(body?.startDate),
          status: 'draft',
          complianceStatus: 'draft',
          chitType: body?.chitType ?? 'unregistered',
          chitEngineType,
          engineConfig: serializeChitEngineConfig(parsedEngineConfig),
          auctionType,
          auctionFrequency: body?.auctionFrequency ?? 'monthly',
          frequencyUnit: body?.frequencyUnit ?? null,
          frequencyInterval: body?.frequencyInterval == null ? null : Number(body.frequencyInterval),
          frequencyWeekdays: body?.frequencyWeekdays ?? null,
          auctionMode: body?.auctionMode ?? 'offline',
          auctionDay: body?.auctionDay == null ? null : Number(body.auctionDay),
          registrationNo: body?.registrationNo ?? null,
          registrationDate: body?.registrationDate ? new Date(body.registrationDate) : null,
          registrarOffice: body?.registrarOffice ?? null,
          bylawNo: body?.bylawNo ?? null,
          commencementCertificate: body?.commencementCertificate ?? null,
          approvedBankName: body?.approvedBankName ?? null,
          approvedBankAccountNo: body?.approvedBankAccountNo ?? null,
          foremanName: computedForemanName,
          foremanCommissionCapPct: body?.foremanCommissionCapPct == null ? null : Number(body.foremanCommissionCapPct),
          maxDiscountPct: body?.maxDiscountPct == null ? null : Number(body.maxDiscountPct),
          minDiscountPct: body?.minDiscountPct == null ? null : Number(body.minDiscountPct),
          bidStartAtCommission: body?.bidStartAtCommission == null ? true : Boolean(body.bidStartAtCommission),
          fixedDiscountPct: body?.fixedDiscountPct == null ? null : Number(body.fixedDiscountPct),
          commissionBasis: body?.commissionBasis ?? 'BID_DISCOUNT',
          gstPct: body?.gstPct == null ? null : Number(body.gstPct),
          dividendPolicy,
          dividendDistribution,
          dividendRounding: body?.dividendRounding == null ? 0 : Number(body.dividendRounding),
          bidIncrement: body?.bidIncrement == null ? null : Number(body.bidIncrement),
          tieBreakRule: body?.tieBreakRule ?? 'EARLIEST_BID',
          hasForemanTicket: Boolean(body?.hasForemanTicket),
          roomAdmission: body?.roomAdmission === 'approval' ? 'approval' : 'auto',
          bellEnabled: body?.bellEnabled == null ? true : Boolean(body.bellEnabled),
          bellIntervalSeconds: body?.bellIntervalSeconds == null ? 60 : Number(body.bellIntervalSeconds),
          bellCount: body?.bellCount == null ? 3 : Number(body.bellCount),
          bellAutoClose: body?.bellAutoClose == null ? true : Boolean(body.bellAutoClose),
          remarks: body?.remarks ?? null,
        },
      });

      for (const [idx, customerId] of memberIds.entries()) {
        const customer = await tx.customer.findFirst({
          where: {
            id: customerId,
            tenantId: ctx.tenantId,
            appType: 'chitfunds',
            deletedAt: null,
            ...(branchId ? { branchId } : {}),
          },
          select: { id: true },
        });
        if (!customer) throw new Error(`Invalid member customer: ${customerId}`);
        await tx.chitMember.create({
          data: {
            chitGroupId: created.id,
            customerId,
            memberNumber: idx + 1,
            ticketNo: String(idx + 1),
            ticketShare: 1,
          },
        });
      }
      if (foremanEntries.length > 0) {
        await tx.chitGroupForeman.createMany({
          data: foremanEntries.map((f) => ({
            chitGroupId: created.id,
            userId: f.userId,
            roleLabel: f.roleLabel,
            isPrimary: f.isPrimary,
            assignedById: ctx.userId,
          })),
        });
      }
      return created;
    });
    return ok(group);
  } catch (e: any) {
    const msg = e?.message ?? 'Failed to create chit group';
    const isClientErr = /disabled|invalid|cannot|must be|required/i.test(msg);
    return fail(msg, isClientErr ? 400 : 500);
  }
}
