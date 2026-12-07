import { roundMoney } from './calculations';
import { calculateReserveFloor } from './engineCalculator';
import {
  isBiddingEnabledForPeriod,
  parseChitEngineConfig,
  resolveEngineTypeFromGroup,
} from './engineTypes';
import { isRoomOpen } from './liveAuction';
import { syncRoom } from './bell';
import { computeAutomatedBidBounds } from './validation';
import { placeChitBid } from './bidService';

export type AutoBidMode = 'MAX_CAP' | 'COMPULSORY_WIN';

export interface ChitAutoBidRule {
  memberId: string;
  customerId?: string | null;
  ticketNo: number;
  enabled: boolean;
  mode: AutoBidMode;
  maxDiscount: number | null;
  updatedAt: number;
}

export interface AutoBidBoundsInput {
  minDiscount: number;
  maxDiscount: number;
  nextValidDiscount: number;
  canBidFurther: boolean;
  step: number;
}

export interface AutoBidDecision {
  memberId: string;
  targetDiscount: number;
  prizeAmount: number;
  mode: AutoBidMode;
  effectiveCap: number;
}

export function autoBidSettingKey(auctionId: string, memberId: string): string {
  return `chit_autobid:${auctionId}:${memberId}`;
}

export function parseStoredAutoBidRule(
  rawValue: string | null | undefined,
  member: { id: string; customerId?: string | null; ticketNo: number | string | null },
): ChitAutoBidRule | null {
  if (!rawValue) return null;
  try {
    const parsed = JSON.parse(rawValue) as Partial<ChitAutoBidRule>;
    const mode: AutoBidMode = parsed.mode === 'COMPULSORY_WIN' ? 'COMPULSORY_WIN' : 'MAX_CAP';
    const maxDiscount =
      mode === 'COMPULSORY_WIN'
        ? null
        : parsed.maxDiscount != null && Number.isFinite(Number(parsed.maxDiscount))
          ? Math.max(0, Number(parsed.maxDiscount))
          : null;
    return {
      memberId: member.id,
      customerId: member.customerId ?? null,
      ticketNo: Number(member.ticketNo) || 0,
      enabled: Boolean(parsed.enabled),
      mode,
      maxDiscount,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
  } catch {
    return null;
  }
}

function alignDownToStep(value: number, minDiscount: number, step: number): number {
  if (step <= 0) return roundMoney(value);
  if (value <= minDiscount) return roundMoney(minDiscount);
  const steps = Math.floor((value - minDiscount + 1e-6) / step);
  return roundMoney(minDiscount + steps * step);
}

/**
 * Pure proxy-bidding decision function (server-authoritative, STABLE-8).
 * - Never self-bids against the current leader.
 * - Bids only the minimum winning step (`nextValidDiscount`) when uncontested.
 * - Jumps directly past the runner-up's effective ceiling when 2+ auto-bidders compete.
 */
export function computeNextAutoBidStep(params: {
  chitValue: number;
  currentLeaderMemberId: string | null;
  currentLeaderCustomerId: string | null;
  bounds: AutoBidBoundsInput;
  rules: ChitAutoBidRule[];
  eligibleMemberIds: Set<string>;
  blockConsecutiveSelfBid?: boolean;
}): AutoBidDecision | null {
  const {
    chitValue,
    currentLeaderMemberId,
    currentLeaderCustomerId,
    bounds,
    rules,
    eligibleMemberIds,
    blockConsecutiveSelfBid = false,
  } = params;

  if (!bounds.canBidFurther) return null;

  const candidates = rules
    .filter((r) => {
      if (!r.enabled) return false;
      if (!eligibleMemberIds.has(r.memberId)) return false;
      if (r.memberId === currentLeaderMemberId) return false;
      if (
        blockConsecutiveSelfBid &&
        r.customerId &&
        currentLeaderCustomerId &&
        r.customerId === currentLeaderCustomerId
      ) {
        return false;
      }
      const cap =
        r.mode === 'COMPULSORY_WIN'
          ? bounds.maxDiscount
          : Math.min(bounds.maxDiscount, Math.max(0, r.maxDiscount ?? 0));
      return cap >= bounds.nextValidDiscount;
    })
    .map((r) => ({
      rule: r,
      effectiveCap:
        r.mode === 'COMPULSORY_WIN'
          ? bounds.maxDiscount
          : Math.min(bounds.maxDiscount, Math.max(0, r.maxDiscount ?? 0)),
    }));

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    if (b.effectiveCap !== a.effectiveCap) return b.effectiveCap - a.effectiveCap;
    if (a.rule.mode !== b.rule.mode) {
      return a.rule.mode === 'COMPULSORY_WIN' ? -1 : 1;
    }
    if (a.rule.updatedAt !== b.rule.updatedAt) return a.rule.updatedAt - b.rule.updatedAt;
    return a.rule.ticketNo - b.rule.ticketNo;
  });

  const top = candidates[0];
  let targetDiscount = bounds.nextValidDiscount;

  // Consider both other eligible auto-bidders AND the current leader's own auto-bid rule
  // (if enabled), so we jump cleanly past a competing leader's proxy cap in 1 bid instead of 20.
  const leaderRule = currentLeaderMemberId
    ? rules.find((r) => r.enabled && r.memberId === currentLeaderMemberId && eligibleMemberIds.has(r.memberId))
    : null;
  const leaderEffectiveCap = leaderRule
    ? leaderRule.mode === 'COMPULSORY_WIN'
      ? bounds.maxDiscount
      : Math.min(bounds.maxDiscount, Math.max(0, leaderRule.maxDiscount ?? 0))
    : 0;

  const runnerUpCap = Math.max(
    candidates.length > 1 ? candidates[1].effectiveCap : 0,
    leaderEffectiveCap >= bounds.nextValidDiscount ? leaderEffectiveCap : 0,
  );

  if (runnerUpCap >= bounds.nextValidDiscount) {
    const step = bounds.step > 0 ? bounds.step : 1;
    const runnerAligned = Math.min(
      bounds.maxDiscount,
      Math.max(bounds.nextValidDiscount, alignDownToStep(runnerUpCap, bounds.minDiscount, step)),
    );
    if (top.effectiveCap > runnerAligned) {
      const oneStepAbove = roundMoney(runnerAligned + step);
      targetDiscount =
        oneStepAbove <= top.effectiveCap && oneStepAbove <= bounds.maxDiscount
          ? oneStepAbove
          : Math.min(top.effectiveCap, bounds.maxDiscount);
    } else {
      targetDiscount = Math.min(runnerAligned, top.effectiveCap, bounds.maxDiscount);
    }
  }

  targetDiscount = roundMoney(Math.max(bounds.nextValidDiscount, Math.min(targetDiscount, top.effectiveCap, bounds.maxDiscount)));
  const prizeAmount = roundMoney(chitValue - targetDiscount);
  if (prizeAmount <= 0) return null;

  return {
    memberId: top.rule.memberId,
    targetDiscount,
    prizeAmount,
    mode: top.rule.mode,
    effectiveCap: top.effectiveCap,
  };
}

export async function saveMemberAutoBidRule(
  tx: any,
  params: {
    tenantId: string;
    auctionId: string;
    memberId: string;
    enabled: boolean;
    mode: AutoBidMode;
    maxDiscount: number | null;
  },
) {
  const key = autoBidSettingKey(params.auctionId, params.memberId);
  const payload = JSON.stringify({
    enabled: Boolean(params.enabled),
    mode: params.mode === 'COMPULSORY_WIN' ? 'COMPULSORY_WIN' : 'MAX_CAP',
    maxDiscount:
      params.mode === 'COMPULSORY_WIN'
        ? null
        : params.maxDiscount != null
          ? roundMoney(Math.max(0, params.maxDiscount))
          : null,
    updatedAt: Date.now(),
  });
  return tx.appSetting.upsert({
    where: { tenantId_key: { tenantId: params.tenantId, key } },
    update: { value: payload, group: 'chits_autobid' },
    create: { tenantId: params.tenantId, key, value: payload, group: 'chits_autobid' },
  });
}

export async function loadAuctionAutoBidRules(
  tx: any,
  tenantId: string,
  auctionId: string,
  members: Array<{ id: string; customerId?: string | null; ticketNo: number | string | null }>,
): Promise<ChitAutoBidRule[]> {
  const prefix = `chit_autobid:${auctionId}:`;
  const rows = await tx.appSetting.findMany({
    where: { tenantId, key: { startsWith: prefix } },
  });
  const byMember = new Map<string, string>();
  for (const row of rows) {
    const memberId = String(row.key).slice(prefix.length);
    byMember.set(memberId, row.value);
  }
  const rules: ChitAutoBidRule[] = [];
  for (const m of members) {
    const parsed = parseStoredAutoBidRule(byMember.get(m.id), m);
    if (parsed) rules.push(parsed);
  }
  return rules;
}

export async function evaluateAndRunAutoBidsInTx(
  tx: any,
  params: {
    tenantId: string;
    auctionId: string;
    createdById?: string | null;
  },
): Promise<{ placedBids: Array<{ id: string; memberId: string; bidAmount: number; bidDiscount: number }> }> {
  const auction = await tx.chitAuction.findUnique({
    where: { id: params.auctionId },
    include: {
      chitGroup: {
        include: {
          members: {
            select: {
              id: true,
              customerId: true,
              ticketNo: true,
              hasWon: true,
              subscriberStatus: true,
            },
          },
        },
      },
    },
  });
  if (!auction || auction.chitGroup.tenantId !== params.tenantId) {
    return { placedBids: [] };
  }
  if (['confirmed', 'paid', 'cancelled'].includes(auction.status)) {
    return { placedBids: [] };
  }
  if (!isBiddingEnabledForPeriod(auction.chitGroup, auction.periodNumber)) {
    return { placedBids: [] };
  }

  const engineType = resolveEngineTypeFromGroup(auction.chitGroup);
  const config = parseChitEngineConfig(auction.chitGroup.engineConfig, engineType);
  if (!config.autoBidding?.enabled) {
    return { placedBids: [] };
  }

  if (auction.chitGroup.auctionType === 'open_live') {
    await syncRoom(tx, auction.id);
    const freshRoom = await tx.chitAuction.findUnique({
      where: { id: auction.id },
      select: { roomStatus: true, biddingClosesAt: true },
    });
    if (!freshRoom || !isRoomOpen(freshRoom, new Date())) {
      return { placedBids: [] };
    }
  }

  const rules = await loadAuctionAutoBidRules(tx, params.tenantId, auction.id, auction.chitGroup.members);
  if (!rules.some((r) => r.enabled)) {
    return { placedBids: [] };
  }

  const eligibleMemberIds = new Set<string>(
    auction.chitGroup.members
      .filter((m: any) => !m.hasWon && m.subscriberStatus === 'active')
      .map((m: any) => String(m.id)),
  );
  const memberById = new Map<string, any>(auction.chitGroup.members.map((m: any) => [m.id, m]));

  const chitValueNum = Number(auction.chitGroup.chitValue);
  const uncapped = engineType === 'AUCTION_UNCAPPED_ENTERPRISE' || config.discountRules.uncapped;
  let reserveFloorPct: number | null = null;
  if (engineType === 'AUCTION_RESERVE_PRICE' && config.discountRules.reservePriceStepPct > 0) {
    reserveFloorPct = calculateReserveFloor({
      chitValue: chitValueNum,
      totalPeriods: auction.chitGroup.totalMembers ?? 20,
      periodNumber: auction.periodNumber,
      reservePriceStepPct: config.discountRules.reservePriceStepPct,
      maxDiscountPct: uncapped
        ? null
        : auction.chitGroup.maxDiscountPct != null
          ? Number(auction.chitGroup.maxDiscountPct)
          : null,
    }).reserveFloorPct;
  }

  const groupIncrement = auction.chitGroup.bidIncrement ? Number(auction.chitGroup.bidIncrement) : 0;
  const engineIncrement =
    config.discountRules.bidIncrementMultiple > 0 ? config.discountRules.bidIncrementMultiple : 0;
  const increment = groupIncrement > 0 ? groupIncrement : engineIncrement;
  const blockConsecutiveSelfBid = config.discountRules.allowConsecutiveSelfBid === false;

  const placedBids: Array<{ id: string; memberId: string; bidAmount: number; bidDiscount: number }> = [];
  const MAX_ROUNDS = 5;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const topBid = await tx.chitBid.findFirst({
      where: { auctionId: auction.id, status: { in: ['valid', 'winning'] } },
      orderBy: [{ bidDiscount: 'desc' }, { bidTime: 'asc' }],
      include: { member: { select: { id: true, customerId: true } } },
    });

    const currentHighestDiscount = topBid ? Number(topBid.bidDiscount) : 0;
    const bidBounds = computeAutomatedBidBounds({
      chitValue: chitValueNum,
      maxDiscountPct: auction.chitGroup.maxDiscountPct != null ? Number(auction.chitGroup.maxDiscountPct) : null,
      minDiscountPct: auction.chitGroup.minDiscountPct != null ? Number(auction.chitGroup.minDiscountPct) : null,
      commissionPct: auction.chitGroup.commissionPct != null ? Number(auction.chitGroup.commissionPct) : null,
      bidStartAtCommission: auction.chitGroup.bidStartAtCommission,
      reserveFloorPct,
      uncapped,
      bidIncrement: increment,
      strictBidMultiple: Boolean(config.discountRules.strictBidMultiple),
      bidInputMode: config.discountRules.bidInputMode,
      currentHighestDiscount,
      auctionType: auction.chitGroup.auctionType,
    });

    const decision = computeNextAutoBidStep({
      chitValue: chitValueNum,
      currentLeaderMemberId: topBid?.memberId ?? null,
      currentLeaderCustomerId: topBid?.member?.customerId ?? null,
      bounds: {
        minDiscount: bidBounds.minDiscount,
        maxDiscount: bidBounds.maxDiscount ?? chitValueNum,
        nextValidDiscount: bidBounds.nextValidDiscount,
        canBidFurther: bidBounds.canBidFurther,
        step: bidBounds.step,
      },
      rules,
      eligibleMemberIds,
      blockConsecutiveSelfBid,
    });
    if (!decision) break;

    const chosenMember = memberById.get(decision.memberId);
    if (!chosenMember) break;

    const placed = await placeChitBid(tx, {
      auction,
      member: chosenMember,
      prizeAmount: decision.prizeAmount,
      remarks:
        decision.mode === 'COMPULSORY_WIN'
          ? 'Auto-Bid (Compulsory Win)'
          : `Auto-Bid (Max Cap ₹${decision.effectiveCap.toLocaleString('en-IN')})`,
      source: 'remote',
      createdById: params.createdById ?? undefined,
      tenantId: params.tenantId,
      blockConsecutiveSelfBid,
    });

    placedBids.push({
      id: placed.id,
      memberId: placed.memberId,
      bidAmount: Number(placed.bidAmount),
      bidDiscount: Number(placed.bidDiscount),
    });
  }

  return { placedBids };
}
