import prisma from '../../db';
import { ReportBuilderParams, ReportPayload } from '../types';

function dateRange(params: ReportBuilderParams) {
  const from = new Date(params.from);
  from.setHours(0, 0, 0, 0);
  const to = new Date(params.to);
  to.setHours(23, 59, 59, 999);
  return { from, to };
}

function groupWhere(params: ReportBuilderParams) {
  return {
    tenantId: params.tenantId,
    appType: params.appType,
    deletedAt: null,
    ...(params.branchId ? { branchId: params.branchId } : {}),
    ...(params.groupId ? { id: params.groupId } : {}),
    ...(params.status ? { status: params.status } : {}),
  };
}

function meta() {
  return { currencySymbol: 'INR' };
}

function total(rows: Record<string, any>[], key: string) {
  return rows.reduce((sum, row) => sum + Number(row[key] || 0), 0);
}

export async function buildChitGroupLedger(params: ReportBuilderParams): Promise<ReportPayload> {
  const groups = await prisma.chitGroup.findMany({
    where: groupWhere(params),
    include: {
      auctions: true,
      members: { include: { subscriptions: true } },
    },
    orderBy: { startDate: 'desc' },
  });

  const rows = groups.map((g) => {
    const collected = g.members.flatMap((m) => m.subscriptions).reduce((sum, s) => sum + Number(s.paidAmount), 0);
    const due = g.members.flatMap((m) => m.subscriptions).reduce((sum, s) => sum + Number(s.dueAmount), 0);
    const commission = g.auctions.reduce((sum, a) => sum + Number(a.commission || 0), 0);
    const dividend = g.auctions.reduce((sum, a) => sum + Number(a.dividend || 0), 0);
    const payout = g.auctions.reduce((sum, a) => sum + Number(a.prizeAmount || 0), 0);
    return {
      chitName: g.name,
      chitValue: Number(g.chitValue),
      status: g.status,
      members: g.members.length,
      due,
      collected,
      balance: due - collected,
      commission,
      dividend,
      payout,
    };
  });

  return {
    title: 'reports.chitGroupLedger.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
      { key: 'members', label: 'reports.col.members', type: 'number', align: 'right', total: true },
      { key: 'chitValue', label: 'reports.col.value', type: 'currency', align: 'right', total: true },
      { key: 'due', label: 'reports.col.due', type: 'currency', align: 'right', total: true },
      { key: 'collected', label: 'reports.col.collected', type: 'currency', align: 'right', total: true },
      { key: 'balance', label: 'reports.col.balance', type: 'currency', align: 'right', total: true },
      { key: 'commission', label: 'reports.col.commission', type: 'currency', align: 'right', total: true },
      { key: 'dividend', label: 'reports.col.dividend', type: 'currency', align: 'right', total: true },
      { key: 'payout', label: 'reports.col.payout', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      members: total(rows, 'members'),
      chitValue: total(rows, 'chitValue'),
      due: total(rows, 'due'),
      collected: total(rows, 'collected'),
      balance: total(rows, 'balance'),
      commission: total(rows, 'commission'),
      dividend: total(rows, 'dividend'),
      payout: total(rows, 'payout'),
    },
    kpis: [
      { label: 'groups', value: rows.length },
      { label: 'totalCollected', value: total(rows, 'collected') },
      { label: 'totalBalance', value: total(rows, 'balance') },
    ],
    meta: meta(),
  };
}

export async function buildChitSubscriberLedger(params: ReportBuilderParams): Promise<ReportPayload> {
  const members = await prisma.chitMember.findMany({
    where: {
      chitGroup: groupWhere(params),
      ...(params.customerId ? { customerId: params.customerId } : {}),
    },
    include: {
      customer: { select: { name: true, phone: true } },
      chitGroup: { select: { name: true } },
      subscriptions: true,
      bids: { where: { status: 'winning' } },
    },
    orderBy: [{ chitGroupId: 'asc' }, { memberNumber: 'asc' }],
  });
  const rows = members.map((m) => {
    const due = m.subscriptions.reduce((sum, s) => sum + Number(s.dueAmount), 0);
    const paid = m.subscriptions.reduce((sum, s) => sum + Number(s.paidAmount), 0);
    const dividend = m.subscriptions.reduce((sum, s) => sum + Number(s.dividendAmount || 0), 0);
    const penalty = m.subscriptions.reduce((sum, s) => sum + Number(s.penaltyAmount || 0), 0);
    return {
      chitName: m.chitGroup.name,
      ticketNo: m.ticketNo || m.memberNumber,
      customerName: m.customer.name,
      phone: m.customer.phone,
      agreementStatus: m.agreementStatus,
      due,
      paid,
      dividend,
      penalty,
      balance: due + penalty - paid,
      prized: m.hasWon ? 'yes' : 'no',
    };
  });
  return {
    title: 'reports.chitSubscriberLedger.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'ticketNo', label: 'reports.col.ticket', type: 'text' },
      { key: 'customerName', label: 'reports.col.customer', type: 'text' },
      { key: 'agreementStatus', label: 'reports.col.agreement', type: 'badge', align: 'center' },
      { key: 'due', label: 'reports.col.due', type: 'currency', align: 'right', total: true },
      { key: 'paid', label: 'reports.col.paid', type: 'currency', align: 'right', total: true },
      { key: 'dividend', label: 'reports.col.dividend', type: 'currency', align: 'right', total: true },
      { key: 'penalty', label: 'reports.col.penalty', type: 'currency', align: 'right', total: true },
      { key: 'balance', label: 'reports.col.balance', type: 'currency', align: 'right', total: true },
      { key: 'prized', label: 'reports.col.prized', type: 'badge', align: 'center' },
    ],
    rows,
    totals: {
      due: total(rows, 'due'),
      paid: total(rows, 'paid'),
      dividend: total(rows, 'dividend'),
      penalty: total(rows, 'penalty'),
      balance: total(rows, 'balance'),
    },
    kpis: [{ label: 'subscribers', value: rows.length }, { label: 'outstanding', value: total(rows, 'balance') }],
    meta: meta(),
  };
}

export async function buildChitAuctionRegister(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const auctions = await prisma.chitAuction.findMany({
    where: { auctionDate: { gte: from, lte: to }, chitGroup: groupWhere(params) },
    include: {
      chitGroup: { select: { name: true } },
      winnerMember: { include: { customer: { select: { name: true } } } },
    },
    orderBy: [{ auctionDate: 'desc' }, { periodNumber: 'desc' }],
  });
  const rows = auctions.map((a) => ({
    chitName: a.chitGroup.name,
    period: a.periodNumber,
    auctionDate: a.auctionDate,
    winner: a.winnerMember?.customer.name || '-',
    prizeAmount: Number(a.prizeAmount || 0),
    bidDiscount: Number(a.bidDiscount || 0),
    commission: Number(a.commission || 0),
    gst: Number(a.gstAmount || 0),
    dividend: Number(a.dividend || 0),
    payoutStatus: a.payoutStatus,
    status: a.status,
  }));
  return {
    title: 'reports.chitAuctionRegister.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'auctionDate', label: 'reports.col.auctionDate', type: 'date', align: 'center' },
      { key: 'winner', label: 'reports.col.winner', type: 'text' },
      { key: 'prizeAmount', label: 'reports.col.prizeAmount', type: 'currency', align: 'right', total: true },
      { key: 'bidDiscount', label: 'reports.col.discount', type: 'currency', align: 'right', total: true },
      { key: 'commission', label: 'reports.col.commission', type: 'currency', align: 'right', total: true },
      { key: 'gst', label: 'reports.col.gst', type: 'currency', align: 'right', total: true },
      { key: 'dividend', label: 'reports.col.dividend', type: 'currency', align: 'right', total: true },
      { key: 'payoutStatus', label: 'reports.col.payoutStatus', type: 'badge', align: 'center' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: {
      prizeAmount: total(rows, 'prizeAmount'),
      bidDiscount: total(rows, 'bidDiscount'),
      commission: total(rows, 'commission'),
      gst: total(rows, 'gst'),
      dividend: total(rows, 'dividend'),
    },
    meta: meta(),
  };
}

export async function buildChitBidHistory(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const bids = await prisma.chitBid.findMany({
    where: {
      bidTime: { gte: from, lte: to },
      ...(params.branchId ? { branchId: params.branchId } : {}),
      auction: { chitGroup: groupWhere(params) },
    },
    include: {
      auction: { select: { periodNumber: true, auctionDate: true, chitGroup: { select: { name: true } } } },
      member: { include: { customer: { select: { name: true } } } },
    },
    orderBy: { bidTime: 'asc' },
  });
  const rows = bids.map((b) => ({
    chitName: b.auction.chitGroup.name,
    period: b.auction.periodNumber,
    bidTime: b.bidTime,
    ticketNo: b.member.ticketNo || b.member.memberNumber,
    bidder: b.member.customer.name,
    bidAmount: Number(b.bidAmount),
    bidDiscount: Number(b.bidDiscount),
    status: b.status,
  }));
  return {
    title: 'reports.chitBidHistory.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'bidTime', label: 'reports.col.time', type: 'date', align: 'center' },
      { key: 'ticketNo', label: 'reports.col.ticket', type: 'text' },
      { key: 'bidder', label: 'reports.col.bidder', type: 'text' },
      { key: 'bidAmount', label: 'reports.col.bidAmount', type: 'currency', align: 'right' },
      { key: 'bidDiscount', label: 'reports.col.discount', type: 'currency', align: 'right', total: true },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { bidDiscount: total(rows, 'bidDiscount') },
    meta: meta(),
  };
}

export async function buildChitPrizedSubscribers(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitAuction.findMany({
    where: { winnerMemberId: { not: null }, chitGroup: groupWhere(params) },
    include: {
      chitGroup: { select: { name: true } },
      winnerMember: { include: { customer: { select: { name: true, phone: true } } } },
    },
    orderBy: { auctionDate: 'desc' },
  })).map((a) => ({
    chitName: a.chitGroup.name,
    period: a.periodNumber,
    customerName: a.winnerMember?.customer.name || '-',
    phone: a.winnerMember?.customer.phone || '-',
    prizeAmount: Number(a.prizeAmount || 0),
    payoutStatus: a.payoutStatus,
    auctionDate: a.auctionDate,
  }));
  return {
    title: 'reports.chitPrizedSubscribers.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'customerName', label: 'reports.col.customer', type: 'text' },
      { key: 'phone', label: 'reports.col.phone', type: 'text' },
      { key: 'prizeAmount', label: 'reports.col.prizeAmount', type: 'currency', align: 'right', total: true },
      { key: 'payoutStatus', label: 'reports.col.payoutStatus', type: 'badge', align: 'center' },
      { key: 'auctionDate', label: 'reports.col.auctionDate', type: 'date', align: 'center' },
    ],
    rows,
    totals: { prizeAmount: total(rows, 'prizeAmount') },
    meta: meta(),
  };
}

export async function buildChitDividendRegister(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitAuction.findMany({
    where: { chitGroup: groupWhere(params) },
    include: { chitGroup: { select: { name: true, dividendDistribution: true } } },
    orderBy: [{ auctionDate: 'desc' }],
  })).map((a) => ({
    chitName: a.chitGroup.name,
    period: a.periodNumber,
    dividend: Number(a.dividend || 0),
    roundingIncome: Number(a.roundingIncome || 0),
    distribution: a.chitGroup.dividendDistribution,
    status: a.status,
  }));
  return {
    title: 'reports.chitDividendRegister.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'dividend', label: 'reports.col.dividend', type: 'currency', align: 'right', total: true },
      { key: 'roundingIncome', label: 'reports.col.roundingIncome', type: 'currency', align: 'right', total: true },
      { key: 'distribution', label: 'reports.col.distribution', type: 'badge', align: 'center' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { dividend: total(rows, 'dividend'), roundingIncome: total(rows, 'roundingIncome') },
    meta: meta(),
  };
}

export async function buildChitForemanCommission(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitAuction.findMany({
    where: { chitGroup: groupWhere(params) },
    include: { chitGroup: { select: { name: true, commissionBasis: true, commissionPct: true } } },
    orderBy: [{ auctionDate: 'desc' }],
  })).map((a) => ({
    chitName: a.chitGroup.name,
    period: a.periodNumber,
    basis: a.chitGroup.commissionBasis,
    commissionPct: Number(a.chitGroup.commissionPct),
    commission: Number(a.commission || 0),
    gst: Number(a.gstAmount || 0),
    status: a.status,
  }));
  return {
    title: 'reports.chitForemanCommission.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'basis', label: 'reports.col.basis', type: 'badge', align: 'center' },
      { key: 'commissionPct', label: 'reports.col.commissionPct', type: 'percent', align: 'right' },
      { key: 'commission', label: 'reports.col.commission', type: 'currency', align: 'right', total: true },
      { key: 'gst', label: 'reports.col.gst', type: 'currency', align: 'right', total: true },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { commission: total(rows, 'commission'), gst: total(rows, 'gst') },
    meta: meta(),
  };
}

export async function buildChitDefaultsReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitSubscription.findMany({
    where: {
      status: { in: ['missed', 'partial', 'overdue'] },
      member: { chitGroup: groupWhere(params) },
    },
    include: { member: { include: { customer: { select: { name: true, phone: true } }, chitGroup: { select: { name: true } } } } },
    orderBy: { dueDate: 'asc' },
  })).map((s) => ({
    chitName: s.member.chitGroup.name,
    period: s.periodNumber,
    customerName: s.member.customer.name,
    phone: s.member.customer.phone,
    dueDate: s.dueDate,
    due: Number(s.dueAmount),
    paid: Number(s.paidAmount),
    penalty: Number(s.penaltyAmount || 0),
    balance: Number(s.dueAmount) + Number(s.penaltyAmount || 0) - Number(s.paidAmount),
    status: s.status,
  }));
  return {
    title: 'reports.chitDefaults.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'customerName', label: 'reports.col.customer', type: 'text' },
      { key: 'dueDate', label: 'reports.col.dueDate', type: 'date', align: 'center' },
      { key: 'due', label: 'reports.col.due', type: 'currency', align: 'right', total: true },
      { key: 'paid', label: 'reports.col.paid', type: 'currency', align: 'right', total: true },
      { key: 'penalty', label: 'reports.col.penalty', type: 'currency', align: 'right', total: true },
      { key: 'balance', label: 'reports.col.balance', type: 'currency', align: 'right', total: true },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { due: total(rows, 'due'), paid: total(rows, 'paid'), penalty: total(rows, 'penalty'), balance: total(rows, 'balance') },
    meta: meta(),
  };
}

export async function buildChitPayoutReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitAuction.findMany({
    where: { prizeAmount: { not: null }, chitGroup: groupWhere(params) },
    include: {
      chitGroup: { select: { name: true } },
      winnerMember: { include: { customer: { select: { name: true } } } },
    },
    orderBy: { auctionDate: 'desc' },
  })).map((a) => ({
    chitName: a.chitGroup.name,
    period: a.periodNumber,
    winner: a.winnerMember?.customer.name || '-',
    prizeAmount: Number(a.prizeAmount || 0),
    payoutStatus: a.payoutStatus,
    auctionDate: a.auctionDate,
  }));
  return {
    title: 'reports.chitPayout.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'number', align: 'center' },
      { key: 'winner', label: 'reports.col.winner', type: 'text' },
      { key: 'prizeAmount', label: 'reports.col.prizeAmount', type: 'currency', align: 'right', total: true },
      { key: 'payoutStatus', label: 'reports.col.payoutStatus', type: 'badge', align: 'center' },
      { key: 'auctionDate', label: 'reports.col.auctionDate', type: 'date', align: 'center' },
    ],
    rows,
    totals: { prizeAmount: total(rows, 'prizeAmount') },
    meta: meta(),
  };
}

export async function buildChitSecurityPendingReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const auctions = await prisma.chitAuction.findMany({
    where: { chitGroup: groupWhere(params) },
    select: { id: true, periodNumber: true, chitGroup: { select: { name: true } } },
  });
  const auctionMap = new Map(auctions.map((a) => [a.id, a]));
  const securities = auctions.length
    ? await prisma.chitSecurity.findMany({
        where: {
          status: { in: ['pending', 'submitted', 'verified'] },
          ...(params.branchId ? { branchId: params.branchId } : {}),
          tenantId: params.tenantId,
          auctionId: { in: Array.from(auctionMap.keys()) },
        },
        orderBy: { createdAt: 'desc' },
      })
    : [];
  const rows = securities.map((s) => {
    const auction = auctionMap.get(s.auctionId);
    return {
      chitName: auction?.chitGroup?.name || '-',
      period: auction?.periodNumber || '-',
      securityType: s.securityType,
      securityValue: Number(s.securityValue || 0),
      guarantorName: s.guarantorName || '-',
      guarantorPhone: s.guarantorPhone || '-',
      status: s.status,
    };
  });
  return {
    title: 'reports.chitSecurityPending.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'period', label: 'reports.col.period', type: 'text', align: 'center' },
      { key: 'securityType', label: 'reports.col.securityType', type: 'badge', align: 'center' },
      { key: 'securityValue', label: 'reports.col.value', type: 'currency', align: 'right', total: true },
      { key: 'guarantorName', label: 'reports.col.guarantor', type: 'text' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { securityValue: total(rows, 'securityValue') },
    meta: meta(),
  };
}

export async function buildChitAgreementPendingReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const rows = (await prisma.chitMember.findMany({
    where: { agreementStatus: { in: ['pending', 'rejected'] }, chitGroup: groupWhere(params) },
    include: { customer: { select: { name: true, phone: true } }, chitGroup: { select: { name: true } } },
    orderBy: [{ chitGroupId: 'asc' }, { memberNumber: 'asc' }],
  })).map((m) => ({
    chitName: m.chitGroup.name,
    ticketNo: m.ticketNo || m.memberNumber,
    customerName: m.customer.name,
    phone: m.customer.phone,
    agreementStatus: m.agreementStatus,
    joinedAt: m.joinedAt,
  }));
  return {
    title: 'reports.chitAgreementPending.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'ticketNo', label: 'reports.col.ticket', type: 'text' },
      { key: 'customerName', label: 'reports.col.customer', type: 'text' },
      { key: 'phone', label: 'reports.col.phone', type: 'text' },
      { key: 'agreementStatus', label: 'reports.col.agreement', type: 'badge', align: 'center' },
      { key: 'joinedAt', label: 'reports.col.joinedAt', type: 'date', align: 'center' },
    ],
    rows,
    meta: meta(),
  };
}

export async function buildChitReceiptRegister(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const rows = (await prisma.chitReceipt.findMany({
    where: {
      tenantId: params.tenantId,
      appType: params.appType,
      issuedAt: { gte: from, lte: to },
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.paymentMode ? { paymentMode: params.paymentMode } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
    orderBy: { issuedAt: 'desc' },
  })).map((r) => ({
    receiptNo: r.receiptNo,
    issuedAt: r.issuedAt,
    receiptType: r.receiptType,
    entityType: r.entityType,
    amount: Number(r.amount),
    paymentMode: r.paymentMode,
    referenceNo: r.referenceNo || '-',
    status: r.status,
  }));
  return {
    title: 'reports.chitReceiptRegister.title',
    columns: [
      { key: 'receiptNo', label: 'reports.col.receiptNo', type: 'text' },
      { key: 'issuedAt', label: 'reports.col.date', type: 'date', align: 'center' },
      { key: 'receiptType', label: 'reports.col.type', type: 'badge', align: 'center' },
      { key: 'entityType', label: 'reports.col.entity', type: 'text' },
      { key: 'amount', label: 'reports.col.amount', type: 'currency', align: 'right', total: true },
      { key: 'paymentMode', label: 'reports.col.mode', type: 'badge', align: 'center' },
      { key: 'referenceNo', label: 'reports.col.reference', type: 'text' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: { amount: total(rows, 'amount') },
    meta: meta(),
  };
}

export async function buildVacantChitReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const groups = await prisma.chitGroup.findMany({
    where: groupWhere(params),
    include: { members: true },
    orderBy: { startDate: 'desc' },
  });
  const rows = groups
    .map((g) => ({
      chitName: g.name,
      totalMembers: g.totalMembers,
      filledTickets: g.members.filter((m) => m.subscriberStatus !== 'removed').length,
      vacantTickets: Math.max(0, g.totalMembers - g.members.filter((m) => m.subscriberStatus !== 'removed').length),
      chitValue: Number(g.chitValue),
      monthlyContrib: Number(g.monthlyContrib),
      status: g.status,
    }))
    .filter((r) => r.vacantTickets > 0);
  return {
    title: 'reports.vacantChit.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'totalMembers', label: 'reports.col.totalMembers', type: 'number', align: 'right', total: true },
      { key: 'filledTickets', label: 'reports.col.filledTickets', type: 'number', align: 'right', total: true },
      { key: 'vacantTickets', label: 'reports.col.vacantTickets', type: 'number', align: 'right', total: true },
      { key: 'chitValue', label: 'reports.col.value', type: 'currency', align: 'right', total: true },
      { key: 'monthlyContrib', label: 'reports.col.monthlyContrib', type: 'currency', align: 'right' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: {
      totalMembers: total(rows, 'totalMembers'),
      filledTickets: total(rows, 'filledTickets'),
      vacantTickets: total(rows, 'vacantTickets'),
      chitValue: total(rows, 'chitValue'),
    },
    meta: meta(),
  };
}

export async function buildChitGstReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const [settings, auctions] = await Promise.all([
    prisma.accountingSettings.findUnique({
      where: { tenantId: params.tenantId },
      select: { gstin: true, state: true },
    }),
    prisma.chitAuction.findMany({
      where: {
        chitGroup: groupWhere(params),
        status: { in: ['confirmed', 'payout_pending', 'paid', 'completed'] },
        auctionDate: { gte: from, lte: to },
      },
      include: {
        chitGroup: { select: { name: true, groupCode: true, gstPct: true, stateCode: true } },
      },
      orderBy: { auctionDate: 'asc' },
    }),
  ]);

  const rows = auctions.map((a) => {
    const taxableCommission = Number(a.commission || 0);
    const gstAmount = Number(a.gstAmount || 0);
    const gstPct = Number(a.chitGroup.gstPct || 0);
    const cgst = Math.round((gstAmount / 2) * 100) / 100;
    const sgst = Math.round((gstAmount - cgst) * 100) / 100;
    return {
      invoiceRef: `${a.chitGroup.groupCode || a.chitGroupId.slice(0, 6)}-P${a.periodNumber}`,
      auctionDate: a.auctionDate.toISOString().slice(0, 10),
      chitName: a.chitGroup.name,
      periodNumber: a.periodNumber,
      sacCode: '997159',
      gstin: settings?.gstin || 'Unregistered',
      placeOfSupply: settings?.state || a.chitGroup.stateCode || '—',
      taxableValue: taxableCommission,
      gstPct,
      cgst,
      sgst,
      gstAmount,
      invoiceTotal: Math.round((taxableCommission + gstAmount) * 100) / 100,
    };
  });

  return {
    title: 'reports.chitGst.title',
    columns: [
      { key: 'invoiceRef', label: 'reports.col.reference', type: 'text' },
      { key: 'auctionDate', label: 'reports.col.date', type: 'date' },
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'periodNumber', label: 'reports.col.period', type: 'number', align: 'right' },
      { key: 'sacCode', label: 'reports.col.sacCode', type: 'text', align: 'center' },
      { key: 'gstin', label: 'reports.col.gstin', type: 'text' },
      { key: 'placeOfSupply', label: 'reports.col.placeOfSupply', type: 'text' },
      { key: 'taxableValue', label: 'reports.col.taxableValue', type: 'currency', align: 'right', total: true },
      { key: 'gstPct', label: 'reports.col.gstPct', type: 'number', align: 'right' },
      { key: 'cgst', label: 'reports.col.cgst', type: 'currency', align: 'right', total: true },
      { key: 'sgst', label: 'reports.col.sgst', type: 'currency', align: 'right', total: true },
      { key: 'gstAmount', label: 'reports.col.gstAmount', type: 'currency', align: 'right', total: true },
      { key: 'invoiceTotal', label: 'reports.col.total', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      taxableValue: total(rows, 'taxableValue'),
      cgst: total(rows, 'cgst'),
      sgst: total(rows, 'sgst'),
      gstAmount: total(rows, 'gstAmount'),
      invoiceTotal: total(rows, 'invoiceTotal'),
    },
    kpis: [
      { label: 'taxableCommission', value: total(rows, 'taxableValue') },
      { label: 'totalGst', value: total(rows, 'gstAmount') },
      { label: 'invoices', value: rows.length },
    ],
    meta: {
      ...meta(),
      template: 'gst-filing',
      subtitle: 'SAC 997159 · Foreman Commission Outward Tax Register',
    },
  };
}

export async function buildChitStatutoryDepositReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const deposits = await prisma.chitStatutoryDeposit.findMany({
    where: {
      tenantId: params.tenantId,
      appType: params.appType,
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.groupId ? { chitGroupId: params.groupId } : {}),
    },
    include: {
      chitGroup: { select: { name: true, groupCode: true } },
    },
    orderBy: [{ depositDate: 'desc' }, { createdAt: 'desc' }],
  });

  const rows = deposits.map((d) => ({
    chitName: d.chitGroup.name,
    periodNumber: d.periodNumber,
    depositName: d.depositName,
    depositType: d.depositType,
    bankName: d.bankName,
    receiptOrFdrNo: d.receiptOrFdrNo,
    depositDate: d.depositDate.toISOString().slice(0, 10),
    eligibleReleaseDate: d.eligibleReleaseDate ? d.eligibleReleaseDate.toISOString().slice(0, 10) : '—',
    depositAmount: Number(d.depositAmount),
    releasedAmount: d.releasedAmount != null ? Number(d.releasedAmount) : 0,
    ledgerImpact: d.creditedToCompanyLedger ? 'Credited on Release' : 'Off Company Ledger',
    status: d.status,
  }));

  return {
    title: 'reports.chitStatutoryDeposit.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'periodNumber', label: 'reports.col.period', type: 'number', align: 'right' },
      { key: 'depositName', label: 'reports.col.depositName', type: 'text' },
      { key: 'depositType', label: 'reports.col.type', type: 'badge', align: 'center' },
      { key: 'bankName', label: 'reports.col.bank', type: 'text' },
      { key: 'receiptOrFdrNo', label: 'reports.col.reference', type: 'text' },
      { key: 'depositDate', label: 'reports.col.date', type: 'date' },
      { key: 'eligibleReleaseDate', label: 'reports.col.releaseDate', type: 'text' },
      { key: 'depositAmount', label: 'reports.col.amount', type: 'currency', align: 'right', total: true },
      { key: 'releasedAmount', label: 'reports.col.releasedAmount', type: 'currency', align: 'right', total: true },
      { key: 'ledgerImpact', label: 'reports.col.ledgerImpact', type: 'text' },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: {
      depositAmount: total(rows, 'depositAmount'),
      releasedAmount: total(rows, 'releasedAmount'),
    },
    kpis: [
      { label: 'totalDeposited', value: total(rows, 'depositAmount') },
      { label: 'totalReleased', value: total(rows, 'releasedAmount') },
      { label: 'entries', value: rows.length },
    ],
    meta: meta(),
  };
}

export async function buildChitGuarantorExposureReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const groups = await prisma.chitGroup.findMany({
    where: groupWhere(params),
    select: { id: true, name: true },
  });
  const groupIds = groups.map((g) => g.id);
  const groupNameMap = new Map(groups.map((g) => [g.id, g.name]));

  const securities =
    groupIds.length === 0
      ? []
      : await prisma.chitSecurity.findMany({
          where: {
            tenantId: params.tenantId,
            chitGroupId: { in: groupIds },
            OR: [{ guarantorMemberId: { not: null } }, { guarantorName: { not: null } }],
          },
          orderBy: { createdAt: 'desc' },
        });

  const memberIds = Array.from(
    new Set(
      securities
        .flatMap((s) => [s.winnerMemberId, s.guarantorMemberId])
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const members =
    memberIds.length === 0
      ? []
      : await prisma.chitMember.findMany({
          where: { id: { in: memberIds } },
          include: {
            customer: { select: { name: true } },
            subscriptions: { select: { dueAmount: true, paidAmount: true } },
          },
        });
  const memberMap = new Map(members.map((m) => [m.id, m]));

  const rows = securities.map((s) => {
    const winner = memberMap.get(s.winnerMemberId);
    const guarantor = s.guarantorMemberId ? memberMap.get(s.guarantorMemberId) : undefined;
    const overdue = (winner?.subscriptions || []).reduce(
      (sum, sub) => sum + Math.max(0, Number(sub.dueAmount) - Number(sub.paidAmount)),
      0,
    );
    return {
      chitName: groupNameMap.get(s.chitGroupId) || s.chitGroupId,
      prizedMember: winner?.customer?.name || s.winnerMemberId,
      guarantorName: guarantor?.customer?.name || s.guarantorName || '—',
      securityType: s.securityType,
      securityValue: Number(s.securityValue || 0),
      guaranteedOutstanding: overdue,
      status: s.status,
    };
  });

  return {
    title: 'reports.chitGuarantorExposure.title',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'prizedMember', label: 'reports.col.memberName', type: 'text' },
      { key: 'guarantorName', label: 'reports.col.guarantor', type: 'text' },
      { key: 'securityType', label: 'reports.col.type', type: 'badge', align: 'center' },
      { key: 'securityValue', label: 'reports.col.value', type: 'currency', align: 'right', total: true },
      { key: 'guaranteedOutstanding', label: 'reports.col.balance', type: 'currency', align: 'right', total: true },
      { key: 'status', label: 'reports.col.status', type: 'badge', align: 'center' },
    ],
    rows,
    totals: {
      securityValue: total(rows, 'securityValue'),
      guaranteedOutstanding: total(rows, 'guaranteedOutstanding'),
    },
    meta: meta(),
  };
}

export async function buildChitGstr1B2cReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const [settings, auctions] = await Promise.all([
    prisma.accountingSettings.findUnique({ where: { tenantId: params.tenantId }, select: { state: true } }),
    prisma.chitAuction.findMany({
      where: {
        chitGroup: groupWhere(params),
        status: { in: ['confirmed', 'payout_pending', 'paid', 'completed'] },
        auctionDate: { gte: from, lte: to },
      },
      include: { chitGroup: { select: { gstPct: true, stateCode: true } } },
    }),
  ]);

  const buckets = new Map<string, { placeOfSupply: string; taxRate: number; taxableValue: number; cgst: number; sgst: number; igst: number; totalTax: number }>();
  for (const a of auctions) {
    const pos = settings?.state || a.chitGroup.stateCode || 'TN';
    const rate = Number(a.chitGroup.gstPct || 0);
    const key = `${pos}__${rate}`;
    const taxable = Number(a.commission || 0);
    const gst = Number(a.gstAmount || 0);
    const cgst = Math.round((gst / 2) * 100) / 100;
    const sgst = Math.round((gst - cgst) * 100) / 100;
    const cur = buckets.get(key) ?? { placeOfSupply: pos, taxRate: rate, taxableValue: 0, cgst: 0, sgst: 0, igst: 0, totalTax: 0 };
    cur.taxableValue = Math.round((cur.taxableValue + taxable) * 100) / 100;
    cur.cgst = Math.round((cur.cgst + cgst) * 100) / 100;
    cur.sgst = Math.round((cur.sgst + sgst) * 100) / 100;
    cur.totalTax = Math.round((cur.totalTax + gst) * 100) / 100;
    buckets.set(key, cur);
  }

  const rows = Array.from(buckets.values());
  return {
    title: 'GSTR-1 Table 7 — B2C Outward Supplies (Chit Commission)',
    columns: [
      { key: 'placeOfSupply', label: 'Place of Supply', type: 'text' },
      { key: 'taxRate', label: 'Rate (%)', type: 'percent', align: 'right' },
      { key: 'taxableValue', label: 'Taxable Value', type: 'currency', align: 'right', total: true },
      { key: 'cgst', label: 'CGST', type: 'currency', align: 'right', total: true },
      { key: 'sgst', label: 'SGST', type: 'currency', align: 'right', total: true },
      { key: 'igst', label: 'IGST', type: 'currency', align: 'right', total: true },
      { key: 'totalTax', label: 'Total Tax', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      taxableValue: total(rows, 'taxableValue'),
      cgst: total(rows, 'cgst'),
      sgst: total(rows, 'sgst'),
      igst: total(rows, 'igst'),
      totalTax: total(rows, 'totalTax'),
    },
    meta: { ...meta(), template: 'gst-filing', subtitle: 'GSTR-1 Table 7 Ready-to-File Summary' },
  };
}

export async function buildChitGstr1HsnReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const auctions = await prisma.chitAuction.findMany({
    where: {
      chitGroup: groupWhere(params),
      status: { in: ['confirmed', 'payout_pending', 'paid', 'completed'] },
      auctionDate: { gte: from, lte: to },
    },
    include: { chitGroup: { select: { gstPct: true } } },
  });

  const byRate = new Map<number, { sacCode: string; description: string; uqc: string; totalQty: number; taxRate: number; totalValue: number; taxableValue: number; cgst: number; sgst: number; igst: number }>();
  for (const a of auctions) {
    const rate = Number(a.chitGroup.gstPct || 0);
    const taxable = Number(a.commission || 0);
    const gst = Number(a.gstAmount || 0);
    const cgst = Math.round((gst / 2) * 100) / 100;
    const sgst = Math.round((gst - cgst) * 100) / 100;
    const cur = byRate.get(rate) ?? {
      sacCode: '997159',
      description: 'Chit Fund Foreman Services',
      uqc: 'OTH',
      totalQty: 0,
      taxRate: rate,
      totalValue: 0,
      taxableValue: 0,
      cgst: 0,
      sgst: 0,
      igst: 0,
    };
    cur.totalQty += 1;
    cur.taxableValue = Math.round((cur.taxableValue + taxable) * 100) / 100;
    cur.cgst = Math.round((cur.cgst + cgst) * 100) / 100;
    cur.sgst = Math.round((cur.sgst + sgst) * 100) / 100;
    cur.totalValue = Math.round((cur.totalValue + taxable + gst) * 100) / 100;
    byRate.set(rate, cur);
  }
  const rows = Array.from(byRate.values());
  return {
    title: 'GSTR-1 Table 12 — HSN / SAC Summary',
    columns: [
      { key: 'sacCode', label: 'HSN / SAC', type: 'text', align: 'center' },
      { key: 'description', label: 'Description', type: 'text' },
      { key: 'uqc', label: 'UQC', type: 'text', align: 'center' },
      { key: 'totalQty', label: 'Count', type: 'number', align: 'right', total: true },
      { key: 'taxRate', label: 'Rate (%)', type: 'percent', align: 'right' },
      { key: 'totalValue', label: 'Total Value', type: 'currency', align: 'right', total: true },
      { key: 'taxableValue', label: 'Taxable Value', type: 'currency', align: 'right', total: true },
      { key: 'cgst', label: 'CGST', type: 'currency', align: 'right', total: true },
      { key: 'sgst', label: 'SGST', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      totalQty: total(rows, 'totalQty'),
      totalValue: total(rows, 'totalValue'),
      taxableValue: total(rows, 'taxableValue'),
      cgst: total(rows, 'cgst'),
      sgst: total(rows, 'sgst'),
    },
    meta: { ...meta(), template: 'gst-filing', subtitle: 'GSTR-1 Table 12 SAC 997159 Summary' },
  };
}

export async function buildChitGstr1DocsReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const auctions = await prisma.chitAuction.findMany({
    where: {
      chitGroup: groupWhere(params),
      auctionDate: { gte: from, lte: to },
    },
    include: { chitGroup: { select: { groupCode: true } } },
    orderBy: [{ auctionDate: 'asc' }, { periodNumber: 'asc' }],
  });

  const issued = auctions.filter((a) => ['confirmed', 'payout_pending', 'paid', 'completed'].includes(a.status));
  const cancelled = auctions.filter((a) => a.status === 'cancelled');
  const firstRef = issued[0] ? `${issued[0].chitGroup.groupCode || issued[0].chitGroupId.slice(0, 6)}-P${issued[0].periodNumber}` : '—';
  const lastRef = issued.length > 0 ? `${issued[issued.length - 1].chitGroup.groupCode || issued[issued.length - 1].chitGroupId.slice(0, 6)}-P${issued[issued.length - 1].periodNumber}` : '—';

  const rows = [
    {
      natureOfDocument: 'Tax Invoices for Foreman Commission (SAC 997159)',
      srFrom: firstRef,
      srTo: lastRef,
      totalIssued: issued.length + cancelled.length,
      cancelled: cancelled.length,
      netIssued: issued.length,
    },
  ];

  return {
    title: 'GSTR-1 Table 13 — Documents Issued Summary',
    columns: [
      { key: 'natureOfDocument', label: 'Nature of Document', type: 'text' },
      { key: 'srFrom', label: 'Sr. No. From', type: 'text' },
      { key: 'srTo', label: 'Sr. No. To', type: 'text' },
      { key: 'totalIssued', label: 'Total Number', type: 'number', align: 'right', total: true },
      { key: 'cancelled', label: 'Cancelled', type: 'number', align: 'right', total: true },
      { key: 'netIssued', label: 'Net Issued', type: 'number', align: 'right', total: true },
    ],
    rows,
    totals: {
      totalIssued: issued.length + cancelled.length,
      cancelled: cancelled.length,
      netIssued: issued.length,
    },
    meta: { ...meta(), template: 'gst-filing', subtitle: 'GSTR-1 Table 13 Document Series Register' },
  };
}

export async function buildChitGstr3bSummary(params: ReportBuilderParams): Promise<ReportPayload> {
  const { from, to } = dateRange(params);
  const auctions = await prisma.chitAuction.findMany({
    where: {
      chitGroup: groupWhere(params),
      status: { in: ['confirmed', 'payout_pending', 'paid', 'completed'] },
      auctionDate: { gte: from, lte: to },
    },
  });

  const outwardTaxable = Math.round(auctions.reduce((s, a) => s + Number(a.commission || 0), 0) * 100) / 100;
  const outwardGst = Math.round(auctions.reduce((s, a) => s + Number(a.gstAmount || 0), 0) * 100) / 100;
  const cgst = Math.round((outwardGst / 2) * 100) / 100;
  const sgst = Math.round((outwardGst - cgst) * 100) / 100;

  const outwardCols = [
    { key: 'nature', label: 'Nature of Supplies', type: 'text' as const },
    { key: 'taxableValue', label: 'Total Taxable Value', type: 'currency' as const, align: 'right' as const, total: true },
    { key: 'igst', label: 'Integrated Tax (IGST)', type: 'currency' as const, align: 'right' as const, total: true },
    { key: 'cgst', label: 'Central Tax (CGST)', type: 'currency' as const, align: 'right' as const, total: true },
    { key: 'sgst', label: 'State/UT Tax (SGST)', type: 'currency' as const, align: 'right' as const, total: true },
  ];
  const outwardRows = [
    {
      nature: '3.1(a) Outward taxable supplies (Foreman Commission — SAC 997159)',
      taxableValue: outwardTaxable,
      igst: 0,
      cgst,
      sgst,
    },
    {
      nature: '3.1(c) Exempt / Non-GST Chit Pool Subscriptions & Prize Payouts',
      taxableValue: 0,
      igst: 0,
      cgst: 0,
      sgst: 0,
    },
  ];

  const netCols = [
    { key: 'description', label: 'Tax Head', type: 'text' as const },
    { key: 'taxPayable', label: 'Tax Payable', type: 'currency' as const, align: 'right' as const, total: true },
    { key: 'itcClaimed', label: 'Eligible ITC', type: 'currency' as const, align: 'right' as const, total: true },
    { key: 'netCashPayable', label: 'Net Tax Payable in Cash', type: 'currency' as const, align: 'right' as const, total: true },
  ];
  const netRows = [
    { description: 'CGST (Central Tax)', taxPayable: cgst, itcClaimed: 0, netCashPayable: cgst },
    { description: 'SGST (State Tax)', taxPayable: sgst, itcClaimed: 0, netCashPayable: sgst },
    { description: 'IGST (Integrated Tax)', taxPayable: 0, itcClaimed: 0, netCashPayable: 0 },
  ];

  return {
    title: 'GSTR-3B Monthly Tax Summary (Chit Funds)',
    columns: outwardCols,
    rows: outwardRows,
    totals: { taxableValue: outwardTaxable, igst: 0, cgst, sgst },
    kpis: [
      { label: 'Taxable Commission', value: outwardTaxable },
      { label: 'CGST Payable', value: cgst },
      { label: 'SGST Payable', value: sgst },
      { label: 'Total GST Payable', value: outwardGst },
    ],
    meta: {
      ...meta(),
      template: 'gst-filing',
      subtitle: 'Form GSTR-3B Table 3.1 & Table 6.1 Summary',
      sections: [
        {
          title: 'Table 3.1 — Details of Outward Supplies',
          columns: outwardCols,
          rows: outwardRows,
          totals: { taxableValue: outwardTaxable, igst: 0, cgst, sgst },
        },
        {
          title: 'Table 6.1 — Net Tax Payable Summary',
          columns: netCols,
          rows: netRows,
          totals: { taxPayable: outwardGst, itcClaimed: 0, netCashPayable: outwardGst },
        },
      ],
    },
  };
}

export async function buildChitOverdueAgingReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const now = new Date();
  const subs = await prisma.chitSubscription.findMany({
    where: {
      member: { chitGroup: groupWhere(params) },
      status: { in: ['upcoming', 'pending', 'partial', 'missed'] },
      dueDate: { lt: now },
    },
    include: {
      member: {
        include: {
          customer: { select: { name: true, phone: true } },
          chitGroup: { select: { name: true } },
        },
      },
    },
  });

  const byMember = new Map<string, { chitName: string; memberName: string; ticketNo: string; overdueCycles: number; b0_30: number; b31_60: number; b61_90: number; b90Plus: number; totalOverdue: number }>();
  for (const s of subs) {
    const unpaid = Math.max(0, Number(s.dueAmount) - Number(s.paidAmount));
    if (unpaid <= 0) continue;
    const days = Math.max(0, Math.floor((now.getTime() - s.dueDate.getTime()) / (1000 * 60 * 60 * 24)));
    const cur = byMember.get(s.memberId) ?? {
      chitName: s.member.chitGroup.name,
      memberName: s.member.customer.name,
      ticketNo: s.member.ticketNo || String(s.member.memberNumber),
      overdueCycles: 0,
      b0_30: 0,
      b31_60: 0,
      b61_90: 0,
      b90Plus: 0,
      totalOverdue: 0,
    };
    cur.overdueCycles += 1;
    cur.totalOverdue = Math.round((cur.totalOverdue + unpaid) * 100) / 100;
    if (days <= 30) cur.b0_30 = Math.round((cur.b0_30 + unpaid) * 100) / 100;
    else if (days <= 60) cur.b31_60 = Math.round((cur.b31_60 + unpaid) * 100) / 100;
    else if (days <= 90) cur.b61_90 = Math.round((cur.b61_90 + unpaid) * 100) / 100;
    else cur.b90Plus = Math.round((cur.b90Plus + unpaid) * 100) / 100;
    byMember.set(s.memberId, cur);
  }

  const rows = Array.from(byMember.values()).sort((a, b) => b.totalOverdue - a.totalOverdue);
  return {
    title: 'Chit Overdue Aging Report',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'ticketNo', label: 'Ticket', type: 'text', align: 'center' },
      { key: 'memberName', label: 'reports.col.memberName', type: 'text' },
      { key: 'overdueCycles', label: 'Cycles', type: 'number', align: 'right', total: true },
      { key: 'b0_30', label: '0–30 Days', type: 'currency', align: 'right', total: true },
      { key: 'b31_60', label: '31–60 Days', type: 'currency', align: 'right', total: true },
      { key: 'b61_90', label: '61–90 Days', type: 'currency', align: 'right', total: true },
      { key: 'b90Plus', label: '90+ Days', type: 'currency', align: 'right', total: true },
      { key: 'totalOverdue', label: 'Total Overdue', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      overdueCycles: total(rows, 'overdueCycles'),
      b0_30: total(rows, 'b0_30'),
      b31_60: total(rows, 'b31_60'),
      b61_90: total(rows, 'b61_90'),
      b90Plus: total(rows, 'b90Plus'),
      totalOverdue: total(rows, 'totalOverdue'),
    },
    meta: meta(),
  };
}

export async function buildChitForemanPnlReport(params: ReportBuilderParams): Promise<ReportPayload> {
  const groups = await prisma.chitGroup.findMany({
    where: groupWhere(params),
    include: {
      auctions: { where: { status: { in: ['confirmed', 'payout_pending', 'paid', 'completed'] } } },
      members: { include: { subscriptions: { select: { penaltyAmount: true, paidAmount: true } } } },
    },
    orderBy: { startDate: 'desc' },
  });

  const rows = groups.map((g) => {
    const commission = Math.round(g.auctions.reduce((s, a) => s + Number(a.commission || 0), 0) * 100) / 100;
    const gst = Math.round(g.auctions.reduce((s, a) => s + Number(a.gstAmount || 0), 0) * 100) / 100;
    const roundingIncome = Math.round(g.auctions.reduce((s, a) => s + Number(a.roundingIncome || 0), 0) * 100) / 100;
    const penalty = Math.round(g.members.flatMap((m) => m.subscriptions).reduce((s, sub) => s + Number(sub.penaltyAmount || 0), 0) * 100) / 100;
    const grossIncome = Math.round((commission + roundingIncome + penalty) * 100) / 100;
    const netMargin = Math.round((grossIncome - gst) * 100) / 100;
    return {
      chitName: g.name,
      auctionsCount: g.auctions.length,
      commission,
      roundingIncome,
      penalty,
      grossIncome,
      gst,
      netMargin,
    };
  });

  return {
    title: 'Foreman P&L & Group Profitability Statement',
    columns: [
      { key: 'chitName', label: 'reports.col.chitName', type: 'text' },
      { key: 'auctionsCount', label: 'Cycles', type: 'number', align: 'right', total: true },
      { key: 'commission', label: 'Commission', type: 'currency', align: 'right', total: true },
      { key: 'roundingIncome', label: 'Rounding Income', type: 'currency', align: 'right', total: true },
      { key: 'penalty', label: 'Penalty', type: 'currency', align: 'right', total: true },
      { key: 'grossIncome', label: 'Gross Income', type: 'currency', align: 'right', total: true },
      { key: 'gst', label: 'GST Liability', type: 'currency', align: 'right', total: true },
      { key: 'netMargin', label: 'Net Margin', type: 'currency', align: 'right', total: true },
    ],
    rows,
    totals: {
      auctionsCount: total(rows, 'auctionsCount'),
      commission: total(rows, 'commission'),
      roundingIncome: total(rows, 'roundingIncome'),
      penalty: total(rows, 'penalty'),
      grossIncome: total(rows, 'grossIncome'),
      gst: total(rows, 'gst'),
      netMargin: total(rows, 'netMargin'),
    },
    meta: { ...meta(), template: 'gst-filing', subtitle: 'Group-wise Foreman Revenue & Tax Summary' },
  };
}
