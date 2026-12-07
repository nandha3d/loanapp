// Customer-facing live-auction helpers — the self-service counterpart of the
// staff routes under app/api/v1/chits/[id]/auctions/[auctionId]/. Every
// lookup here is scoped to the calling customer's own membership; never trust
// a memberId supplied by the request body (mirrors lib/chits/customerPortal.ts).
import prisma from '@/lib/db';
import { isRoomOpen, secondsRemaining } from './liveAuction';
import { syncRoom, buildBellState } from './bell';
import { roundMoney } from './calculations';
import { calculateReserveFloor } from './engineCalculator';
import { parseChitEngineConfig, resolveEngineTypeFromGroup } from './engineTypes';
import { startingDiscountAmount, computeAutomatedBidBounds } from './validation';
import { autoBidSettingKey, parseStoredAutoBidRule } from './autoBid';

export async function findOwnLiveAuction(
  customerId: string,
  tenantId: string,
  groupId: string,
  auctionId: string,
  memberId?: string,
) {
  const member = await prisma.chitMember.findFirst({
    where: {
      customerId,
      chitGroupId: groupId,
      ...(memberId ? { id: memberId } : {}),
      chitGroup: { tenantId, appType: 'chitfunds', deletedAt: null },
    },
    orderBy: [{ hasWon: 'asc' }, { memberNumber: 'asc' }],
  });
  if (!member) return null;

  const auction = await prisma.chitAuction.findFirst({
    where: { id: auctionId, chitGroupId: groupId },
    include: { chitGroup: true },
  });
  // Customer self-bidding only applies to the live-room auction type — other
  // types (manual/sealed/lottery/fixed_rotation) stay staff-run for now.
  if (!auction || auction.chitGroup.auctionType !== 'open_live') return null;

  return { member, auction };
}

export async function buildCustomerLiveState(groupId: string, auctionId: string, memberId: string) {
  await prisma.$transaction(async (tx) => {
    await syncRoom(tx, auctionId);
  });

  const auction = await prisma.chitAuction.findFirst({
    where: { id: auctionId, chitGroupId: groupId },
    include: {
      chitGroup: {
        include: {
          members: {
            select: { id: true, ticketNo: true, hasWon: true, customer: { select: { name: true, profilePhoto: true } } },
            orderBy: { memberNumber: 'asc' },
          },
        },
      },
      bids: { where: { status: { in: ['valid', 'winning'] } }, include: { member: true }, orderBy: { bidTime: 'desc' } },
      winnerMember: { include: { customer: { select: { name: true } } } },
    },
  });
  if (!auction) return null;

  const member = await prisma.chitMember.findUnique({
    where: { id: memberId },
    select: { id: true, customerId: true, ticketNo: true, hasWon: true, subscriberStatus: true },
  });
  const attendance = await prisma.chitAuctionAttendance.findUnique({
    where: { auctionId_memberId: { auctionId, memberId } },
    select: { admissionStatus: true },
  });
  const autoBidSetting = await prisma.appSetting.findUnique({
    where: {
      tenantId_key: {
        tenantId: auction.chitGroup.tenantId,
        key: autoBidSettingKey(auctionId, memberId),
      },
    },
  });
  const myAutoBid = member
    ? parseStoredAutoBidRule(autoBidSetting?.value, {
      id: member.id,
      customerId: member.customerId,
      ticketNo: member.ticketNo,
    })
    : null;

  const now = new Date();
  const sealed = auction.chitGroup.auctionType === 'sealed' && auction.roomStatus !== 'closed';
  const bids = sealed ? [] : auction.bids;

  const highestBid = bids.length
    ? bids.reduce((top, bid) => (Number(bid.bidDiscount) > Number(top.bidDiscount) ? bid : top), bids[0])
    : null;

  const chitValueNum = Number(auction.chitGroup.chitValue);
  const engineType = resolveEngineTypeFromGroup(auction.chitGroup);
  const engineCfg = parseChitEngineConfig(auction.chitGroup.engineConfig, engineType);
  const hideOtherMembers = Boolean(engineCfg.memberPrivacy?.hideOtherMembersInMobile);

  // Best bid per member this round, for the seat display — same "who's
  // leading" view every member sees sitting at a real chit auction table.
  // When hideOtherMembersInMobile is enabled by admin/foreman, only return
  // the viewer's own seat so other members & proxy names are never exposed.
  const bestDiscountByMember = new Map<string, number>();
  for (const bid of bids) {
    const current = bestDiscountByMember.get(bid.memberId) ?? -1;
    if (Number(bid.bidDiscount) > current) bestDiscountByMember.set(bid.memberId, Number(bid.bidDiscount));
  }
  const seats = auction.chitGroup.members
    .filter((m) => !hideOtherMembers || m.id === memberId)
    .map((m) => ({
      memberId: m.id,
      ticketNo: m.ticketNo,
      name: m.customer.name,
      profilePhoto: m.customer.profilePhoto,
      hasWon: m.hasWon,
      isMe: m.id === memberId,
      isLeader: highestBid != null && highestBid.memberId === m.id,
      latestDiscount: bestDiscountByMember.get(m.id) ?? null,
    }));
  const reserveFloorPct =
    engineType === 'AUCTION_RESERVE_PRICE' && engineCfg.discountRules.reservePriceStepPct > 0
      ? calculateReserveFloor({
        chitValue: chitValueNum,
        totalPeriods: auction.chitGroup.totalMembers,
        periodNumber: auction.periodNumber,
        reservePriceStepPct: engineCfg.discountRules.reservePriceStepPct,
        maxDiscountPct: engineCfg.discountRules.uncapped
          ? null
          : auction.chitGroup.maxDiscountPct != null
            ? Number(auction.chitGroup.maxDiscountPct)
            : null,
      }).reserveFloorPct
      : null;

  const floorDiscount = startingDiscountAmount(chitValueNum, {
    minDiscountPct: auction.chitGroup.minDiscountPct != null ? Number(auction.chitGroup.minDiscountPct) : null,
    bidStartAtCommission: auction.chitGroup.bidStartAtCommission,
    commissionPct: auction.chitGroup.commissionPct != null ? Number(auction.chitGroup.commissionPct) : null,
    reserveFloorPct,
  });
  const groupIncrement = auction.chitGroup.bidIncrement ? Number(auction.chitGroup.bidIncrement) : 0;
  const engineIncrement =
    engineCfg.discountRules.bidIncrementMultiple > 0 ? engineCfg.discountRules.bidIncrementMultiple : 0;
  const increment = groupIncrement > 0 ? groupIncrement : engineIncrement;
  const bidBounds = computeAutomatedBidBounds({
    chitValue: chitValueNum,
    maxDiscountPct: auction.chitGroup.maxDiscountPct != null ? Number(auction.chitGroup.maxDiscountPct) : null,
    minDiscountPct: auction.chitGroup.minDiscountPct != null ? Number(auction.chitGroup.minDiscountPct) : null,
    commissionPct: auction.chitGroup.commissionPct != null ? Number(auction.chitGroup.commissionPct) : null,
    bidStartAtCommission: auction.chitGroup.bidStartAtCommission,
    reserveFloorPct,
    uncapped: engineType === 'AUCTION_UNCAPPED_ENTERPRISE' || engineCfg.discountRules.uncapped,
    bidIncrement: increment,
    strictBidMultiple: Boolean(engineCfg.discountRules.strictBidMultiple),
    bidInputMode: engineCfg.discountRules.bidInputMode,
    currentHighestDiscount: highestBid ? Number(highestBid.bidDiscount) : 0,
    auctionType: auction.chitGroup.auctionType,
  });
  const minNextDiscount = bidBounds.canBidFurther ? bidBounds.nextValidDiscount : null;

  const myBids = bids
    .filter((bid) => bid.memberId === memberId)
    .map((bid) => ({
      id: bid.id,
      bidAmount: Number(bid.bidAmount),
      bidDiscount: Number(bid.bidDiscount),
      source: bid.source,
      createdAt: bid.bidTime,
    }));

  const messageRows = await prisma.chitRoomMessage.findMany({
    where: { auctionId, visibility: 'public' },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: {
      id: true,
      senderName: true,
      senderMemberId: true,
      senderUserId: true,
      visibility: true,
      messageType: true,
      body: true,
      audioUrl: true,
      audioDurationSec: true,
      createdAt: true,
    },
  });

  const bell = await buildBellState(auction);
  const voiceSettings = {
    language: engineCfg.voiceSettings?.language ?? 'en',
    allowMemberChange: Boolean(engineCfg.voiceSettings?.allowMemberChange),
  };

  const commissionPctNum = auction.chitGroup.commissionPct != null ? Number(auction.chitGroup.commissionPct) : 0;
  const currentDiscNum = highestBid ? Number(highestBid.bidDiscount) : 0;
  const totalMembersNum = Math.max(1, auction.chitGroup.totalMembers || auction.chitGroup.members.length || 1);
  const monthlyContribNum = Number(auction.chitGroup.monthlyContrib);
  const commissionAmt = roundMoney((chitValueNum * commissionPctNum) / 100);
  const distributablePool = Math.max(0, roundMoney(currentDiscNum - commissionAmt));
  const estimatedDividendPerMember = roundMoney(distributablePool / totalMembersNum);
  const estimatedNetPayable = Math.max(0, roundMoney(monthlyContribNum - estimatedDividendPerMember));

  return {
    roomStatus: auction.roomStatus,
    auctionStatus: auction.status,
    auctionType: auction.chitGroup.auctionType,
    roomAdmission: auction.chitGroup.roomAdmission,
    voiceSettings,
    autoBiddingEnabled: Boolean(engineCfg.autoBidding?.enabled),
    myAutoBid,
    dividendPreview: {
      monthlyContrib: monthlyContribNum,
      estimatedDividendPerMember,
      estimatedNetPayable,
    },
    serverTime: now,
    biddingClosesAt: auction.biddingClosesAt,
    secondsRemaining: secondsRemaining(auction, now),
    autoExtendSeconds: auction.autoExtendSeconds,
    bell,
    chitValue: chitValueNum,
    minDiscountPct: auction.chitGroup.minDiscountPct != null ? Number(auction.chitGroup.minDiscountPct) : null,
    maxDiscountPct: auction.chitGroup.maxDiscountPct != null ? Number(auction.chitGroup.maxDiscountPct) : null,
    bidIncrement: increment || null,
    minNextDiscount,
    bidBounds,
    currentHighestBid: highestBid
      ? {
        ticketNo: hideOtherMembers && highestBid.memberId !== memberId ? null : highestBid.member.ticketNo,
        bidAmount: Number(highestBid.bidAmount),
        bidDiscount: Number(highestBid.bidDiscount),
      }
      : null,
    hideOtherMembers,
    myMembership: {
      memberId,
      ticketNo: member?.ticketNo ?? null,
      hasWon: member?.hasWon ?? false,
      subscriberStatus: member?.subscriberStatus ?? 'active',
      admissionStatus: attendance?.admissionStatus ?? 'not_joined',
    },
    myBids,
    myLatestBid: myBids[0] ?? null,
    seats,
    isRoomOpen: isRoomOpen(auction, now),
    winner: auction.winnerMember
      ? {
        memberId: hideOtherMembers && auction.winnerMemberId !== memberId ? '' : auction.winnerMemberId,
        ticketNo: hideOtherMembers && auction.winnerMemberId !== memberId ? null : auction.winnerMember.ticketNo,
        isMe: auction.winnerMemberId === memberId,
      }
      : null,
    latestMessages: messageRows.reverse().map((msg) =>
      hideOtherMembers && !msg.senderUserId && msg.senderMemberId !== memberId
        ? { ...msg, senderName: 'Member' }
        : msg,
    ),
  };
}
