import { z } from 'zod';
import prisma from '@/lib/db';
import { nidhiReference } from './approvalIntent';
import { formatCsvRows, withNidhiDemoCsvWatermark } from './demoGuards';
import { getSavingsAccount, nidhiSavingsAccountNumber } from './deposits/savingsAccount';
import { NIDHI_APP_TYPE } from './edition';
import { activePortalMemberScope } from './memberPortalAuth';

export const MEMBER_STATEMENT_DOWNLOAD_FLAG = 'nidhi_member_statement_download_enabled';

export const memberStatementInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.enum(['loan', 'deposit']), accountId: nidhiReference }),
  z.object({ kind: z.literal('savings'), accountId: nidhiSavingsAccountNumber }),
]);

export async function memberStatementDownloadsEnabled(tenantId: string) {
  const setting = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId, key: MEMBER_STATEMENT_DOWNLOAD_FLAG } },
    select: { value: true },
  });
  return setting?.value === '1';
}

type Activity = { at: string; reference: string; activity: string; amount: string; status: string };

export async function getMemberAccountStatement(
  tenantId: string, memberProfileId: string, input: z.infer<typeof memberStatementInput>, mode: string, authorizedStaffBranch?: string,
) {
  const { kind, accountId } = memberStatementInput.parse(input);
  const asOf = new Date().toISOString();
  const entries = await prisma.$transaction(async (tx) => {
    const member = await tx.nidhiMemberProfile.findFirst({
      where: { ...activePortalMemberScope(tenantId), id: memberProfileId, branchId: authorizedStaffBranch },
      select: { branchId: true, customerId: true },
    });
    if (!member) throw new Error('NIDHI_MEMBER_STATEMENT_NOT_FOUND');
    const scope = { tenantId, appType: NIDHI_APP_TYPE, branchId: member.branchId };
    if (kind === 'savings') {
      const savings = await getSavingsAccount(tx, tenantId, accountId);
      if (!savings || savings.memberProfileId !== memberProfileId) throw new Error('NIDHI_MEMBER_STATEMENT_NOT_FOUND');
      return {
        account: savings.accountNumber, status: savings.status,
        rows: savings.transactions.map((item): Activity => ({
          at: item.at, reference: item.txId, activity: item.type, amount: item.amount,
          status: item.cleared ? 'CLEARED' : 'UNCLEARED',
        })),
      };
    }

    if (kind === 'deposit') {
      const deposit = await tx.nidhiDepositAccount.findFirst({
        where: { ...scope, id: accountId, memberProfileId },
        select: { accountNumber: true, status: true },
      });
      if (!deposit) throw new Error('NIDHI_MEMBER_STATEMENT_NOT_FOUND');
      const contributions = await tx.nidhiDepositContribution.findMany({
        where: { ...scope, accountId, event: scope },
        select: {
          requestKey: true, valueDate: true, amount: true,
          event: { select: { reversal: { select: { id: true } } } },
        },
        orderBy: [{ valueDate: 'asc' }, { id: 'asc' }],
      });
      return {
        account: deposit.accountNumber, status: deposit.status,
        rows: contributions.map((item): Activity => ({
          at: item.valueDate.toISOString().slice(0, 10), reference: item.requestKey, activity: 'CONTRIBUTION',
          amount: item.amount.toFixed(2), status: item.event.reversal ? 'REVERSED' : 'POSTED',
        })),
      };
    }

    const loan = await tx.loan.findFirst({
      where: { ...scope, id: accountId, customerId: member.customerId, deletedAt: null },
      select: { loanCode: true, status: true },
    });
    if (!loan) throw new Error('NIDHI_MEMBER_STATEMENT_NOT_FOUND');
    const receipts = await tx.nidhiCollectionReceiptItem.findMany({
      where: { targetType: 'loan', targetId: accountId, receipt: { ...scope, memberProfileId, customerId: member.customerId } },
      select: { amount: true, receipt: { select: { collectionDate: true, receiptRef: true, status: true } } },
      orderBy: [{ receipt: { collectionDate: 'asc' } }, { id: 'asc' }],
    });
    return {
      account: loan.loanCode, status: loan.status,
      rows: receipts.map(({ amount, receipt }): Activity => ({
        at: receipt.collectionDate.toISOString().slice(0, 10), reference: receipt.receiptRef, activity: 'COLLECTION',
        amount: amount.toFixed(2), status: receipt.status,
      })),
    };
  });

  const headers = ['accountType', 'account', 'accountStatus', 'generatedAt', 'activityDate', 'reference', 'activity', 'amount', 'status'];
  const account = [kind, entries.account, entries.status, asOf];
  const rows = entries.rows.length
    ? entries.rows.map((row) => [...account, row.at, row.reference, row.activity, row.amount, row.status])
    : [[...account, '', '', '', '', '']];
  return withNidhiDemoCsvWatermark(formatCsvRows(headers, rows), { mode, asOf });
}
