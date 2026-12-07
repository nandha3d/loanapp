import prisma from '@/lib/db';
import { sendWhatsApp } from '@/lib/notify/channels/whatsapp';
import { canSendChitWhatsAppDocuments } from '@/lib/plans';
import { createChitReportToken } from '@/lib/chits/reportToken';
import { createChitAudit } from '@/lib/chits/audit';
import { getSetting } from '@/lib/tenant';

export interface BroadcastChitReportResult {
  sent: number;
  skipped: number;
  failed: number;
  totalMembers: number;
  templateName: string;
  reportUrl: string;
}

function resolvePublicAppUrl(originOverride?: string): string {
  const raw =
    originOverride ||
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.WEB_APP_URL ||
    process.env.NEXTAUTH_URL ||
    'https://zolofunds.com';
  return raw.replace(/\/+$/, '');
}

export async function broadcastChitPeriodReportWhatsApp(params: {
  tenantId: string;
  auctionId: string;
  userId?: string;
  lang?: string;
  originOverride?: string;
}): Promise<BroadcastChitReportResult> {
  const [tenant, subscription, symbolSetting] = await Promise.all([
    prisma.tenant.findUnique({
      where: { id: params.tenantId },
      select: { id: true, name: true },
    }),
    prisma.tenantSubscription.findUnique({
      where: { tenantId: params.tenantId },
      select: { plan: true },
    }),
    getSetting(params.tenantId, 'currency_symbol', '₹'),
  ]);
  if (!tenant) {
    throw new Error('Tenant not found');
  }
  if (!canSendChitWhatsAppDocuments(subscription?.plan)) {
    throw new Error(
      'WhatsApp PDF document broadcasting is available on Business, Enterprise, and Lifetime plans only.',
    );
  }

  const auction = await prisma.chitAuction.findFirst({
    where: {
      id: params.auctionId,
      chitGroup: { tenantId: params.tenantId, deletedAt: null },
    },
    include: {
      chitGroup: {
        include: {
          members: {
            include: {
              customer: { select: { id: true, name: true, phone: true } },
            },
            orderBy: { memberNumber: 'asc' },
          },
        },
      },
      winnerMember: {
        include: { customer: { select: { name: true } } },
      },
    },
  });
  if (!auction) {
    throw new Error('Chit auction not found');
  }

  const lang = params.lang || 'en';
  const token = createChitReportToken({
    tenantId: params.tenantId,
    groupId: auction.chitGroupId,
    auctionId: auction.id,
    lang,
    ttlHours: 48,
  });
  const baseUrl = resolvePublicAppUrl(params.originOverride);
  const reportUrl = `${baseUrl}/api/chits/${auction.chitGroupId}/auctions/${auction.id}/report?lang=${encodeURIComponent(lang)}&token=${encodeURIComponent(token)}`;
  const safeName = auction.chitGroup.name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'chit';
  const headerFilename = `${safeName}-period-${auction.periodNumber}-report.pdf`;

  const configuredTemplate = await getSetting(params.tenantId, 'whatsapp_chit_report_template');
  const templateName = configuredTemplate?.trim() || 'chit_period_report_pdf';

  const symbol = symbolSetting || '₹';
  const prizeAmount = auction.prizeAmount != null ? Number(auction.prizeAmount) : Number(auction.chitGroup.chitValue);
  const prizeSummary = `${symbol}${prizeAmount.toLocaleString('en-IN')}`;

  const seenPhones = new Set<string>();
  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const member of auction.chitGroup.members) {
    const phone = member.customer?.phone?.trim() ?? '';
    if (!phone || seenPhones.has(phone)) {
      skipped++;
      continue;
    }
    seenPhones.add(phone);

    const res = await sendWhatsApp(
      params.tenantId,
      phone,
      templateName,
      [
        member.customer?.name || `Ticket ${member.ticketNo}`,
        auction.chitGroup.name,
        `Period #${auction.periodNumber}`,
        prizeSummary,
      ],
      {
        entityType: 'chit_auction',
        entityId: auction.id,
        event: 'chit_period_report_pdf',
        appType: 'chitfunds',
        branchId: auction.chitGroup.branchId,
        headerDocumentUrl: reportUrl,
        headerFilename,
      },
    );

    if (res.success) {
      sent++;
    } else {
      failed++;
    }
  }

  await prisma.$transaction(async (tx) => {
    await createChitAudit(tx, {
      tenantId: params.tenantId,
      userId: params.userId,
      action: 'broadcast_chit_report_whatsapp',
      entityType: 'chit_auction',
      entityId: auction.id,
      newValue: {
        sent,
        skipped,
        failed,
        totalMembers: auction.chitGroup.members.length,
        templateName,
      },
    });
  });

  return {
    sent,
    skipped,
    failed,
    totalMembers: auction.chitGroup.members.length,
    templateName,
    reportUrl,
  };
}
