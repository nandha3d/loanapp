import prisma from '@/lib/db';
import { buildAgentCustomerAccessWhere } from '@/lib/loanPolicy';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import type { PlayStaffAccount } from './session';
import type { PlayWorkspace } from './workspaces';

const recordLimit = 30;
const detailLimit = 100;
const memberHistoryLimit = 12;

const loanSummary = {
  id: true, loanCode: true, principal: true, totalCollected: true, totalPayable: true,
  customer: { select: { name: true, customerCode: true } },
} as const;
const groupSummary = { id: true, groupCode: true, name: true, chitValue: true } as const;

export async function getPlayPortfolio(
  account: PlayStaffAccount,
  workspace: PlayWorkspace,
  input: { record?: string; before?: string },
) {
  const scope = {
    tenantId: account.tenantId,
    appType: workspace.appType,
    ...scopedBranchWhere({ ...account, userId: account.id, branchId: workspace.branchId }),
  };
  const recordId = input.record;
  const cursorFilter = input.before ? { id: { lt: input.before } } : {};

  const where = {
    ...scope, deletedAt: null,
    customer: {
      ...scope, deletedAt: null,
      ...(account.role === 'agent' ? buildAgentCustomerAccessWhere({ userId: account.id }) : {}),
    },
  };
  if (!recordId) {
    const rows = await prisma.loan.findMany({
      where: { ...where, ...cursorFilter }, select: loanSummary, orderBy: { id: 'desc' }, take: recordLimit + 1,
    });
    return asPage(rows);
  }
  const loan = await prisma.loan.findFirst({
    where: { ...where, id: recordId },
    select: {
      ...loanSummary,
      instalments: {
        orderBy: { instalmentNo: 'asc' }, take: detailLimit,
        select: { instalmentNo: true, dueDate: true, dueAmount: true, receivedAmount: true },
      },
      payments: {
        where: { tenantId: scope.tenantId, status: 'completed' },
        orderBy: { paymentDate: 'desc' }, take: detailLimit,
        select: { paymentDate: true, amount: true },
      },
      customerId: true,
    },
  });
  if (!loan) return null;
  const { customerId, ...visibleLoan } = loan;
  return visibleLoan;
}

function asPage<T extends { id: string }>(rows: T[]) {
  const records = rows.slice(0, recordLimit);
  return { records, nextCursor: rows.length > recordLimit ? records.at(-1)?.id ?? null : null };
}
