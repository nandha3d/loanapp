import type { Prisma } from '@prisma/client';
import type { NidhiPolicyActor } from '../policyStore';
import { resolveFinancialExecutionContext } from './router';
import type { BankStatementLineInput } from './types';

export async function recordSandboxBankStatementLine(
  actor: NidhiPolicyActor,
  line: BankStatementLineInput,
  options?: { env?: NodeJS.ProcessEnv; tx?: Prisma.TransactionClient },
) {
  const bundle = resolveFinancialExecutionContext({ env: options?.env });
  return bundle.bankSettlement.recordSyntheticBankLine(actor, line, options?.tx);
}

export async function assertSingleSettlementConsumption(
  actor: NidhiPolicyActor,
  settlementRef: string,
  targetAccountRef: string,
  options?: { env?: NodeJS.ProcessEnv; tx?: Prisma.TransactionClient },
) {
  const bundle = resolveFinancialExecutionContext({ env: options?.env });
  const check = await bundle.bankSettlement.verifyUniqueSettlementConsumption(
    actor,
    settlementRef,
    targetAccountRef,
    options?.tx,
  );
  if (!check.valid) {
    throw new Error(`NIDHI_SETTLEMENT_REF_ALREADY_CONSUMED:${check.consumedByAccountRef ?? 'UNKNOWN'}`);
  }
  return check;
}
