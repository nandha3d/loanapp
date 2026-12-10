import { z } from 'zod';
import prisma from '@/lib/db';
import { listSavingsAccounts } from './deposits/savingsAccount';
import { NIDHI_APP_TYPE } from './edition';
import { activePortalMemberScope } from './memberPortalAuth';
import { listMemberPortalPayments } from './memberPortalPayments';

const PORTAL_REQ_GROUP = 'nidhi_member_requests';
const PORTAL_GRIEVANCE_GROUP = 'nidhi_member_grievances';
export async function getMemberPortalOverview(
  tenantId: string,
  memberProfileId: string,
  requestedMemberId?: string,
) {
  if (requestedMemberId && requestedMemberId !== memberProfileId) {
    throw new Error('NIDHI_MEMBER_SCOPE_DENIED');
  }

  const member = await prisma.nidhiMemberProfile.findFirst({
    where: { ...activePortalMemberScope(tenantId), id: memberProfileId },
    include: {
      customer: { select: { id: true, name: true, customerCode: true, phone: true } },
    },
  });
  if (!member) throw new Error('NIDHI_MEMBER_NOT_FOUND');

  const scope = { tenantId, appType: NIDHI_APP_TYPE, branchId: member.branchId };
  const [deposits, loans, savings, requests, payments, grievances] = await Promise.all([
    prisma.nidhiDepositAccount.findMany({
      where: { ...scope, memberProfileId: member.id },
      select: { id: true, accountNumber: true, kind: true, status: true, contractedAmount: true, maturityDate: true },
    }),
    prisma.loan.findMany({
      where: { ...scope, customerId: member.customerId, deletedAt: null },
      select: { id: true, loanCode: true, principal: true, outstandingPrincipal: true, status: true },
    }),
    listSavingsAccounts(tenantId),
    prisma.appSetting.findMany({ where: { tenantId, group: PORTAL_REQ_GROUP }, orderBy: { updatedAt: 'desc' } }),
    listMemberPortalPayments(tenantId, member.branchId, member.id),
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
    payments,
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
