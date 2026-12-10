import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import prisma from '@/lib/db';
import { nidhiMoney, nidhiReference } from './approvalIntent';
import { listSavingsAccounts } from './deposits/savingsAccount';
import { NIDHI_APP_TYPE } from './edition';

const PORTAL_REQ_GROUP = 'nidhi_member_requests';
const PORTAL_PAY_GROUP = 'nidhi_member_payments';
const PORTAL_GRIEVANCE_GROUP = 'nidhi_member_grievances';
const PORTAL_REVOKED_GROUP = 'nidhi_member_revoked_sessions';

function portalSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'nidhi-demo-member-portal-secret';
}

export interface MemberPortalSession {
  tenantId: string;
  memberProfileId: string;
  memberNumber: string;
  sessionId: string;
  exp: number;
}

export function issueMemberPortalToken(payload: Omit<MemberPortalSession, 'exp'>, ttlSeconds = 3600): string {
  const full: MemberPortalSession = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSeconds };
  const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = createHmac('sha256', portalSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyMemberPortalToken(token: string): MemberPortalSession | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = createHmac('sha256', portalSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as MemberPortalSession;
    if (parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function revokeMemberPortalSession(tenantId: string, sessionId: string) {
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: `nidhi_mem_rev:${sessionId}` } },
    create: {
      tenantId,
      key: `nidhi_mem_rev:${sessionId}`,
      value: JSON.stringify({ revokedAt: new Date().toISOString() }),
      group: PORTAL_REVOKED_GROUP,
    },
    update: { value: JSON.stringify({ revokedAt: new Date().toISOString() }) },
  });
}

export async function isMemberPortalSessionRevoked(tenantId: string, sessionId: string): Promise<boolean> {
  const row = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: `nidhi_mem_rev:${sessionId}` } },
  });
  return Boolean(row);
}

export async function getMemberPortalOverview(
  tenantId: string,
  memberProfileId: string,
  requestedMemberId?: string,
) {
  if (requestedMemberId && requestedMemberId !== memberProfileId) {
    throw new Error('NIDHI_MEMBER_SCOPE_DENIED');
  }

  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { id: memberProfileId, tenantId, appType: NIDHI_APP_TYPE },
    include: {
      customer: { select: { id: true, name: true, customerCode: true, phone: true } },
    },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');

  const [deposits, loans, savings, requests, payments, grievances] = await Promise.all([
    prisma.nidhiDepositAccount.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE, memberProfileId: member.id },
      select: { id: true, accountNumber: true, kind: true, status: true, contractedAmount: true, maturityDate: true },
    }),
    prisma.loan.findMany({
      where: { tenantId, appType: NIDHI_APP_TYPE, customerId: member.customerId, deletedAt: null },
      select: { id: true, loanCode: true, principal: true, outstandingPrincipal: true, status: true },
    }),
    listSavingsAccounts(tenantId),
    prisma.appSetting.findMany({ where: { tenantId, group: PORTAL_REQ_GROUP }, orderBy: { updatedAt: 'desc' } }),
    prisma.appSetting.findMany({ where: { tenantId, group: PORTAL_PAY_GROUP }, orderBy: { updatedAt: 'desc' } }),
    prisma.appSetting.findMany({ where: { tenantId, group: PORTAL_GRIEVANCE_GROUP }, orderBy: { updatedAt: 'desc' } }),
  ]);

  return {
    asOf: new Date().toISOString(),
    member: {
      id: member.id,
      memberNumber: member.memberNumber,
      name: member.customer.name,
      customerCode: member.customer.customerCode,
      phone: member.customer.phone,
      membershipStatus: member.membershipStatus,
    },
    deposits: deposits.map((d) => ({
      id: d.id,
      accountNumber: d.accountNumber,
      kind: d.kind,
      status: d.status,
      contractedAmount: d.contractedAmount.toFixed(2),
      maturityDate: d.maturityDate.toISOString().slice(0, 10),
    })),
    loans: loans.map((l) => ({
      id: l.id,
      loanCode: l.loanCode,
      principal: l.principal.toFixed(2),
      outstanding: (l.outstandingPrincipal ?? l.principal).toFixed(2),
      status: l.status,
    })),
    savingsAccounts: savings.filter((s) => s.memberProfileId === member.id),
    serviceRequests: requests
      .map((r) => JSON.parse(r.value) as { requestId: string; memberProfileId: string; kind: string; status: string; createdAt: string })
      .filter((r) => r.memberProfileId === member.id),
    payments: payments
      .map((p) => JSON.parse(p.value) as { paymentRef: string; memberProfileId: string; targetRef: string; amount: string; status: string })
      .filter((p) => p.memberProfileId === member.id),
    grievances: grievances
      .map((g) => JSON.parse(g.value) as { caseId: string; memberProfileId: string; category: string; description: string; status: string })
      .filter((g) => g.memberProfileId === member.id),
  };
}

const serviceRequestSchema = z.object({
  requestId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
  kind: z.enum(['CONTACT_UPDATE', 'NOMINEE_CHANGE', 'STATEMENT_COPY', 'CLOSURE_REQUEST']),
  details: z.string().trim().min(4).max(255),
}).strict();

export async function submitMemberServiceRequest(
  tenantId: string,
  memberProfileId: string,
  input: z.input<typeof serviceRequestSchema>,
) {
  const parsed = serviceRequestSchema.parse(input);
  const record = {
    ...parsed,
    memberProfileId,
    status: 'PENDING_STAFF_VERIFICATION' as const,
    createdAt: new Date().toISOString(),
  };
  await prisma.appSetting.create({
    data: {
      tenantId,
      key: `nidhi_mem_req:${parsed.requestId}`,
      value: JSON.stringify(record),
      group: PORTAL_REQ_GROUP,
    },
  });
  return record;
}

const memberPaymentSchema = z.object({
  paymentRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
  targetRef: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/),
  amount: nidhiMoney,
  channelApproved: z.boolean().default(true),
}).strict();

export async function initiateMemberSandboxPayment(
  tenantId: string,
  memberProfileId: string,
  input: z.input<typeof memberPaymentSchema>,
) {
  const parsed = memberPaymentSchema.parse(input);
  if (!parsed.channelApproved) {
    throw new Error('NIDHI_MEMBER_PAYMENT_CHANNEL_DISABLED');
  }
  const key = `nidhi_mem_pay:${parsed.paymentRef}`;
  const existing = await prisma.appSetting.findUnique({ where: { tenantId_key: { tenantId, key } } });
  if (existing) {
    return { ...(JSON.parse(existing.value) as Record<string, unknown>), replayed: true };
  }
  const record = {
    ...parsed,
    memberProfileId,
    status: 'CONFIRMED_SANDBOX' as const,
    confirmedAt: new Date().toISOString(),
  };
  await prisma.appSetting.create({
    data: { tenantId, key, value: JSON.stringify(record), group: PORTAL_PAY_GROUP },
  });
  return { ...record, replayed: false };
}

const memberGrievanceSchema = z.object({
  caseId: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/),
  category: z.enum(['STATEMENT', 'PAYMENT', 'SERVICE', 'PRIVACY']),
  description: z.string().trim().min(5).max(500),
  consentGiven: z.boolean().default(true),
}).strict();

export async function submitMemberGrievance(
  tenantId: string,
  memberProfileId: string,
  input: z.input<typeof memberGrievanceSchema>,
) {
  const parsed = memberGrievanceSchema.parse(input);
  const record = {
    ...parsed,
    memberProfileId,
    status: 'OPEN' as const,
    createdAt: new Date().toISOString(),
  };
  await prisma.appSetting.create({
    data: {
      tenantId,
      key: `nidhi_mem_grv:${parsed.caseId}`,
      value: JSON.stringify(record),
      group: PORTAL_GRIEVANCE_GROUP,
    },
  });
  return record;
}
