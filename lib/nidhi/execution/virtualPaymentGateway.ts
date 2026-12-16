import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '../edition';
import type { NidhiPolicyActor } from '../policyStore';
import { assertExecutionModeImmutable, resolveFinancialExecutionContext } from './router';
import type {
  ExecutionMode,
  PaymentGatewayInitiateInput,
  PaymentGatewayInitiateResult,
} from './types';

export async function submitVirtualPaymentIntent(
  actor: NidhiPolicyActor,
  input: PaymentGatewayInitiateInput,
  options?: {
    env?: NodeJS.ProcessEnv;
    preferredAdapterMode?: ExecutionMode;
    tx?: Prisma.TransactionClient;
  },
): Promise<PaymentGatewayInitiateResult> {
  const bundle = resolveFinancialExecutionContext({
    env: options?.env,
    preferredAdapterMode: options?.preferredAdapterMode,
  });

  const db = options?.tx ?? prisma;
  const existing = await db.nidhiExecutionIntent.findUnique({
    where: {
      tenantId_appType_idempotencyKey: {
        tenantId: actor.tenantId,
        appType: NIDHI_APP_TYPE,
        idempotencyKey: input.idempotencyKey,
      },
    },
  });

  if (existing) {
    assertExecutionModeImmutable(existing.executionMode, bundle.executionMode);
    if (existing.accountRef !== input.accountRef || existing.operationType !== input.operationType) {
      throw new Error('NIDHI_IDEMPOTENCY_CONFLICT');
    }
    return {
      intentId: existing.id,
      executionMode: existing.executionMode === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
      providerName: existing.providerName,
      providerIntentRef: existing.providerIntentRef,
      settlementRef: existing.settlementRef,
      status: existing.status,
      idempotentReplay: true,
      requiresReconciliation: existing.status === 'PENDING_RECONCILIATION',
      watermarked: existing.executionMode === 'SANDBOX',
    };
  }

  return bundle.paymentGateway.initiateIntent(actor, input, options?.tx);
}

export async function getVirtualPaymentIntent(
  actor: NidhiPolicyActor,
  idempotencyKeyOrRef: string,
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prisma;
  return db.nidhiExecutionIntent.findFirst({
    where: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      OR: [
        { idempotencyKey: idempotencyKeyOrRef },
        { providerIntentRef: idempotencyKeyOrRef },
        { id: idempotencyKeyOrRef },
      ],
    },
  });
}
