import prisma from '@/lib/db';
import { sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import type { NidhiPolicyActor } from '../policyStore';
import { postNidhiDepositAccrual, previewNidhiDepositAccrualForBatch } from './accrual';
import { DepositDecimal } from './terms';

export type AccrualBatchResult = {
  through: string;
  dryRun: boolean;
  totalActiveChecked: number;
  posted: Array<{ accountId: string; accountNumber: string; amount: string; eventId: string }>;
  quoted: Array<{ accountId: string; accountNumber: string; amount: string; awaitingDecision: boolean }>;
  skippedAlreadyPosted: Array<{ accountId: string; accountNumber: string; existingAmount: string }>;
  failed: Array<{ accountId: string; accountNumber: string; error: string }>;
  reconciledTotalAmount: string;
};

export async function runNidhiDepositAccrualBatch(
  actor: NidhiPolicyActor,
  matrix: NidhiPostingMatrix,
  input: {
    through: string;
    dryRun?: boolean;
    accountDecisions?: Record<string, string>;
  },
): Promise<AccrualBatchResult> {
  const date = sandboxLedgerBusinessDay(input.through);
  const dryRun = Boolean(input.dryRun);
  const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };

  const accounts = await prisma.nidhiDepositAccount.findMany({
    where: {
      ...scope,
      status: 'active',
      openedOn: { lt: date },
      maturityDate: { gte: date },
    },
    orderBy: { accountNumber: 'asc' },
    select: { id: true, accountNumber: true },
  });

  const existingAccruals = await prisma.nidhiDepositAccrual.findMany({
    where: {
      ...scope,
      through: date,
      accountId: { in: accounts.map((a) => a.id) },
      event: { reversal: { is: null } },
    },
    select: { accountId: true, amount: true },
  });
  const existingMap = new Map(existingAccruals.map((row) => [row.accountId, row.amount.toFixed(2)]));

  const posted: AccrualBatchResult['posted'] = [];
  const quoted: AccrualBatchResult['quoted'] = [];
  const skippedAlreadyPosted: AccrualBatchResult['skippedAlreadyPosted'] = [];
  const failed: AccrualBatchResult['failed'] = [];
  let reconciledTotal = new DepositDecimal(0);

  for (const account of accounts) {
    const prior = existingMap.get(account.id);
    if (prior) {
      skippedAlreadyPosted.push({
        accountId: account.id,
        accountNumber: account.accountNumber,
        existingAmount: prior,
      });
      reconciledTotal = reconciledTotal.plus(prior);
      continue;
    }

    try {
      const draft = await previewNidhiDepositAccrualForBatch(actor, account.id, input.through);
      if (!draft) {
        quoted.push({
          accountId: account.id,
          accountNumber: account.accountNumber,
          amount: '0.00',
          awaitingDecision: false,
        });
        continue;
      }

      const amount = draft.components.interest;
      const decisionId = input.accountDecisions?.[account.id];
      if (!dryRun && decisionId) {
        const created = await postNidhiDepositAccrual(actor, matrix, account.id, input.through, decisionId);
        posted.push({
          accountId: account.id,
          accountNumber: account.accountNumber,
          amount,
          eventId: created.eventId,
        });
        reconciledTotal = reconciledTotal.plus(amount);
      } else {
        quoted.push({
          accountId: account.id,
          accountNumber: account.accountNumber,
          amount,
          awaitingDecision: !dryRun && !decisionId,
        });
        if (dryRun) {
          reconciledTotal = reconciledTotal.plus(amount);
        }
      }
    } catch (error) {
      failed.push({
        accountId: account.id,
        accountNumber: account.accountNumber,
        error: error instanceof Error ? error.message : 'NIDHI_ACCRUAL_BATCH_ITEM_FAILED',
      });
    }
  }

  const result: AccrualBatchResult = {
    through: input.through,
    dryRun,
    totalActiveChecked: accounts.length,
    posted,
    quoted,
    skippedAlreadyPosted,
    failed,
    reconciledTotalAmount: reconciledTotal.toFixed(2),
  };

  await prisma.accountingAuditLog.create({
    data: {
      tenantId: actor.tenantId,
      appType: actor.appType,
      branchId: actor.branchId,
      userId: actor.userId,
      action: dryRun ? 'deposit_accrual_batch_dry_run' : 'deposit_accrual_batch_executed',
      entityType: 'nidhi_accrual_batch',
      entityId: input.through,
      after: JSON.stringify({
        totalActiveChecked: accounts.length,
        postedCount: posted.length,
        quotedCount: quoted.length,
        skippedCount: skippedAlreadyPosted.length,
        failedCount: failed.length,
        reconciledTotalAmount: result.reconciledTotalAmount,
      }) as string,
    },
  });

  return result;
}
