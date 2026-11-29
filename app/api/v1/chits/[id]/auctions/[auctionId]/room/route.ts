import { NextRequest } from 'next/server';
import prisma from '@/lib/db';
import { ok, fail } from '@/lib/api/v1-envelope';
import { requireMobileContext, scopedBranchWhere } from '@/lib/api/v1-auth';
import {
  closeAuctionRoom,
  openAuctionRoom,
  pauseAuctionRoom,
  resumeAuctionRoom,
} from '@/lib/chits/liveAuction';
import { syncRoom, ringBellManually, buildBellState } from '@/lib/chits/bell';
import { createChitAudit } from '@/lib/chits/audit';

// Manage the live bidding room for an open_live auction (open, close, ring,
// pause, resume, bell_interval). Closing (manual or lazy) never selects/pays
// a winner — that stays with the confirm flow.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; auctionId: string }> },
) {
  const auth = await requireMobileContext(req);
  if (auth.response) return auth.response;
  const ctx = auth.context;
  if (!['admin', 'superadmin', 'developer'].includes(ctx.role)) return fail('Forbidden', 403);
  const { id, auctionId } = await params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action ? String(body.action) : '';
  if (!['open', 'close', 'ring', 'pause', 'resume', 'bell_interval'].includes(action)) {
    return fail('action must be open, close, ring, pause, resume, or bell_interval', 400);
  }

  try {
    const auction = await prisma.chitAuction.findFirst({
      where: {
        id: auctionId,
        chitGroupId: id,
        chitGroup: { tenantId: ctx.tenantId, appType: 'chitfunds', ...scopedBranchWhere(ctx), deletedAt: null },
      },
      include: { chitGroup: true },
    });
    if (!auction) return fail('Auction not found', 404);
    if (auction.chitGroup.auctionType !== 'open_live') return fail('Live room is only available for open_live chits', 400);
    if (['confirmed', 'paid', 'cancelled'].includes(auction.status)) return fail('Auction is locked', 409);

    const readBellSnapshot = async () => {
      const fresh = await prisma.chitAuction.findUnique({
        where: { id: auctionId },
        select: {
          roomStatus: true,
          bellsRung: true,
          bellAnchorAt: true,
          biddingOpensAt: true,
          biddingClosesAt: true,
          autoExtendSeconds: true,
          chitGroup: {
            select: {
              bellEnabled: true,
              bellIntervalSeconds: true,
              bellCount: true,
              bellAutoClose: true,
            },
          },
        },
      });
      if (!fresh) return null;
      return { fresh, bell: await buildBellState(fresh) };
    };

    if (action === 'ring') {
      await prisma.$transaction(async (tx) => {
        await syncRoom(tx, auctionId);
        await ringBellManually(tx, auctionId, ctx.userId);
      });
      const snap = await readBellSnapshot();
      return ok({
        roomStatus: snap?.fresh.roomStatus,
        bellsRung: snap?.fresh.bellsRung,
        bellAnchorAt: snap?.fresh.bellAnchorAt,
        bell: snap?.bell,
      });
    }

    if (action === 'pause') {
      const paused = await prisma.$transaction(async (tx) => {
        await syncRoom(tx, auctionId);
        const res = await pauseAuctionRoom(tx, auctionId, { byUserId: ctx.userId });
        await createChitAudit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'pause_live_room',
          entityType: 'chit_auction',
          entityId: auctionId,
          newValue: {
            roomStatus: 'paused',
            remainingRoomSec: res.remainingRoomSec,
            bellRemainingSec: res.bellRemainingSec,
          },
        });
        return res;
      });
      const snap = await readBellSnapshot();
      return ok({
        roomStatus: paused.auction.roomStatus,
        remainingRoomSec: paused.remainingRoomSec,
        bellRemainingSec: paused.bellRemainingSec,
        bell: snap?.bell,
      });
    }

    if (action === 'resume') {
      const resumed = await prisma.$transaction(async (tx) => {
        const res = await resumeAuctionRoom(tx, auctionId, { byUserId: ctx.userId });
        await createChitAudit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'resume_live_room',
          entityType: 'chit_auction',
          entityId: auctionId,
          newValue: { roomStatus: 'open' },
        });
        return res;
      });
      const snap = await readBellSnapshot();
      return ok({
        roomStatus: resumed.roomStatus,
        biddingOpensAt: resumed.biddingOpensAt,
        biddingClosesAt: resumed.biddingClosesAt,
        autoExtendSeconds: resumed.autoExtendSeconds,
        bell: snap?.bell,
      });
    }

    if (action === 'bell_interval') {
      const rawSeconds = Number(body?.bellIntervalSeconds ?? body?.intervalSeconds);
      if (!Number.isInteger(rawSeconds) || rawSeconds < 5 || rawSeconds > 300) {
        return fail('bellIntervalSeconds must be an integer between 5 and 300', 400);
      }
      const now = new Date();
      await prisma.$transaction(async (tx) => {
        await syncRoom(tx, auctionId, now);
        const fresh = await tx.chitAuction.findUnique({
          where: { id: auctionId },
          select: { id: true, roomStatus: true, bellsRung: true },
        });
        await tx.chitGroup.update({
          where: { id: auction.chitGroupId },
          data: { bellIntervalSeconds: rawSeconds },
        });
        if (fresh && ['open', 'extended'].includes(fresh.roomStatus)) {
          const reAnchoredAt = new Date(now.getTime() - fresh.bellsRung * rawSeconds * 1000);
          await tx.chitAuction.update({
            where: { id: auctionId },
            data: { bellAnchorAt: reAnchoredAt },
          });
        } else if (fresh?.roomStatus === 'paused') {
          const latestPause = await tx.chitAuctionEvent.findFirst({
            where: { auctionId, type: 'pause' },
            orderBy: { createdAt: 'desc' },
            select: { id: true, amount: true },
          });
          if (latestPause) {
            await tx.chitAuctionEvent.update({
              where: { id: latestPause.id },
              data: {
                amount:
                  latestPause.amount != null
                    ? Math.min(rawSeconds, Math.max(1, Number(latestPause.amount)))
                    : rawSeconds,
              },
            });
          }
        }
        await tx.chitAuctionEvent.create({
          data: {
            auctionId,
            type: 'bell_config',
            message: `Bell interval updated to ${rawSeconds}s`,
            createdById: ctx.userId,
            createdAt: now,
          },
        });
        await createChitAudit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'update_bell_interval',
          entityType: 'chit_group',
          entityId: auction.chitGroupId,
          newValue: { intervalSeconds: rawSeconds },
        });
      });
      const snap = await readBellSnapshot();
      return ok({
        bellIntervalSeconds: rawSeconds,
        roomStatus: snap?.fresh.roomStatus,
        bell: snap?.bell,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      await syncRoom(tx, auctionId);
      if (action === 'open') {
        const fresh = await tx.chitAuction.findUnique({ where: { id: auctionId }, select: { roomStatus: true } });
        if (fresh && ['open', 'extended'].includes(fresh.roomStatus)) throw new Error('Room is already open');
        const durationMinutes = Number(body?.durationMinutes) || 30;
        const result = await openAuctionRoom(tx, {
          auctionId,
          durationMinutes,
          autoExtendSeconds: Number(body?.autoExtendSeconds) || 0,
          openedById: ctx.userId,
        });
        await createChitAudit(tx, {
          tenantId: ctx.tenantId,
          userId: ctx.userId,
          action: 'open_live_room',
          entityType: 'chit_auction',
          entityId: auctionId,
          newValue: { durationMinutes, autoExtendSeconds: Number(body?.autoExtendSeconds) || 0 },
        });
        return result;
      }
      const result = await closeAuctionRoom(tx, auctionId, { closedById: ctx.userId });
      await createChitAudit(tx, {
        tenantId: ctx.tenantId,
        userId: ctx.userId,
        action: 'close_live_room',
        entityType: 'chit_auction',
        entityId: auctionId,
        newValue: { roomStatus: 'closed' },
      });
      return result;
    });
    return ok({
      roomStatus: updated.roomStatus,
      biddingOpensAt: updated.biddingOpensAt,
      biddingClosesAt: updated.biddingClosesAt,
      autoExtendSeconds: updated.autoExtendSeconds,
    });
  } catch (e: any) {
    return fail(e?.message ?? 'Room action failed', 500);
  }
}
