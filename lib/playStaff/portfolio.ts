import prisma from '@/lib/db';
import { buildAgentCustomerAccessWhere } from '@/lib/loanPolicy';
import { scopedBranchWhere } from '@/lib/api/v1-auth';
import { CHIT_AUCTION_STATUS, CHIT_GROUP_STATUS } from '@/lib/chits/status';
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
  if (workspace.appType === 'chitfunds') {
    const where = {
      ...scope, chitType: 'registered', status: {
        in: [CHIT_GROUP_STATUS.REGISTERED, CHIT_GROUP_STATUS.ACTIVE, CHIT_GROUP_STATUS.CLOSED],
      },
      registrationNo: { not: '' },
    };
    if (!recordId) {
      const rows = await prisma.chitGroup.findMany({
        where: { ...where, ...cursorFilter }, select: groupSummary, orderBy: { id: 'desc' }, take: recordLimit + 1,
      });
      return asPage(rows);
    }
    return prisma.chitGroup.findFirst({
      where: { ...where, id: recordId },
      select: {
        ...groupSummary,
        members: {
          where: { customer: { ...scope, deletedAt: null } },
          orderBy: { id: 'asc' }, take: detailLimit,
          select: {
            ticketNo: true,
            customer: { select: { name: true } },
            subscriptions: {
              orderBy: { periodNumber: 'desc' }, take: memberHistoryLimit,
              select: {
                periodNumber: true, dueDate: true, dueAmount: true, paidAmount: true,
                dividendAmount: true, lastReceiptNo: true,
              },
            },
          },
        },
        auctions: {
          where: { status: { in: [CHIT_AUCTION_STATUS.CONFIRMED, CHIT_AUCTION_STATUS.PAID] } },
          orderBy: { periodNumber: 'desc' }, take: detailLimit,
          select: { periodNumber: true, auctionDate: true, prizeAmount: true, dividend: true },
        },
      },
    });
  }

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
  const collateralScope = {
    tenantId: scope.tenantId, branchId: workspace.branchId, loanId: loan.id, customerId,
  };
  switch (workspace.appType) {
    case 'autofinance':
      return {
        ...visibleLoan,
        collateral: await prisma.vehicle.findFirst({
          where: {
            tenantId: scope.tenantId, appType: scope.appType, loanId: loan.id,
            deletedAt: null, customer: where.customer,
          },
          select: { make: true, model: true },
        }),
      };
    case 'goldloan':
      return {
        ...visibleLoan,
        collateral: await prisma.goldLoanCollateral.findFirst({
          where: collateralScope,
          select: { netWeightGrams: true, assessedValue: true },
        }),
      };
    case 'property':
      return {
        ...visibleLoan,
        collateral: await prisma.propertyCollateral.findFirst({
          where: collateralScope,
          select: { propertyType: true, marketValue: true },
        }),
      };
    case 'productfinance':
      return {
        ...visibleLoan,
        collateral: await prisma.productFinanceItem.findFirst({
          where: collateralScope,
          select: { productName: true, brand: true, dealerName: true, financedAmount: true },
        }),
      };
    default:
      return visibleLoan;
  }
}

function asPage<T extends { id: string }>(rows: T[]) {
  const records = rows.slice(0, recordLimit);
  return { records, nextCursor: rows.length > recordLimit ? records.at(-1)?.id ?? null : null };
}
