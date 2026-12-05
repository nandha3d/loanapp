import type { Prisma } from '@prisma/client';
import { lockSandboxLedger, postNidhiSandboxEventInTx, runNidhiLedgerTransaction, sandboxLedgerBusinessDay } from '@/lib/accounting/nidhiLedger';
import type { NidhiPostingMatrix } from '@/lib/accounting/nidhiPostingPlan';
import type { NidhiPolicyActor } from '../policyStore';
import { contractedDepositQuote, scopedDepositAccount } from './accounts';
import { actualDepositInterest } from './calculation';
import { DepositDecimal } from './terms';

type Tx = Prisma.TransactionClient;
type Actor = NidhiPolicyActor;

function depositAccrualDraft(id: string, through: string, amount: string) {
  return {
    kind: 'interest_accrued' as const, businessDate: through, subjectRef: id,
    sourceRef: `deposit-accrual-${id}-${through}`, sequence: 1, components: { interest: amount },
  };
}

async function accrualForDate(tx: Tx, actor: Actor, id: string, through: string) {
  const { tenantId, appType, branchId } = actor;
  const date = sandboxLedgerBusinessDay(through);
  const scope = { tenantId, appType, branchId, accountId: id };
  const prior = await tx.nidhiDepositAccrual.findUnique({ where: {
    tenantId_appType_branchId_accountId_through: { ...scope, through: date },
  } });
  if (prior) return { prior, date, draft: depositAccrualDraft(id, through, prior.amount.toFixed(2)) };
  const account = await scopedDepositAccount(tx, actor, id);
  if (account.status !== 'active' || date <= account.openedOn || date > account.maturityDate) {
    throw new Error('NIDHI_DEPOSIT_ACCRUAL_STATE');
  }
  const contributions = await tx.nidhiDepositContribution.findMany({
    where: { ...scope, valueDate: { lt: date }, event: { tenantId, appType, branchId, reversal: { is: null } } },
    select: { valueDate: true, amount: true },
  });
  if (!contributions.length) throw new Error('NIDHI_DEPOSIT_ACCRUAL_UNFUNDED');
  const { terms, quote } = contractedDepositQuote(account);
  const posted = await tx.nidhiDepositAccrual.aggregate({
    where: { ...scope, event: { tenantId, appType, branchId, reversal: { is: null } } },
    _max: { through: true }, _sum: { amount: true },
  });
  if (posted._max.through && posted._max.through >= date) throw new Error('NIDHI_DEPOSIT_ACCRUAL_OUT_OF_ORDER');
  const payoutThrough = through === quote.maturityDate ? quote.maturityPayoutDate : through;
  if (terms.calculation === 'SIMPLE_EQUAL_MONTHS' && !quote.payouts.some((payout) => payout.date === payoutThrough)) {
    throw new Error('NIDHI_DEPOSIT_ACCRUAL_BOUNDARY');
  }
  const cumulative = terms.calculation === 'SIMPLE_EQUAL_MONTHS'
    ? quote.payouts.filter((row) => row.date <= payoutThrough)
      .reduce((sum, row) => sum.plus(row.grossInterest), new DepositDecimal(0))
    : actualDepositInterest(contributions.map((row) => ({
      amount: row.amount.toFixed(2), valueDate: row.valueDate.toISOString().slice(0, 10),
    })), through, quote.annualRate, terms.rounding);
  const delta = cumulative.minus(posted._sum.amount ?? 0);
  if (delta.lt(0)) throw new Error('NIDHI_DEPOSIT_ACCRUAL_ADJUSTMENT_REQUIRED');
  return { prior, date, draft: delta.eq(0) ? null : depositAccrualDraft(id, through, delta.toFixed(2)) };
}

export function quoteNidhiDepositAccrual(actor: Actor, id: string, through: string) {
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, 'make');
    return (await accrualForDate(tx, actor, id, through)).draft;
  });
}

export function postNidhiDepositAccrual(actor: Actor, matrix: NidhiPostingMatrix, id: string, through: string, decisionId: string) {
  const { tenantId, appType, branchId } = actor;
  return runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor);
    const { prior, date, draft } = await accrualForDate(tx, actor, id, through);
    if (!draft) throw new Error('NIDHI_DEPOSIT_NO_ACCRUAL');
    const { event } = await postNidhiSandboxEventInTx(tx, actor, matrix, { ...draft, decisionId });
    if (prior) {
      if (prior.eventId !== event.id) throw new Error('NIDHI_DEPOSIT_ACCRUAL_CONFLICT');
      return prior;
    }
    return tx.nidhiDepositAccrual.create({
      data: { tenantId, appType, branchId, accountId: id, through: date, amount: draft.components.interest, eventId: event.id },
    });
  });
}
