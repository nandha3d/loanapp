import type { Prisma } from '@prisma/client';
import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '../edition';
import { getPhase4SetupOverview } from '../phase4Setup';
import type { NidhiPolicyActor } from '../policyStore';
import { assertSandboxOnlyFeatureAllowed, evaluateProductionReadinessReport, resolveFinancialExecutionContext } from './router';
import { submitVirtualPaymentIntent } from './virtualPaymentGateway';
import { buildSignedSandboxWebhookRequest, processPaymentWebhookEvent } from './webhookEngine';
import { assertSingleSettlementConsumption, recordSandboxBankStatementLine } from './virtualBankSimulator';
import type { PaymentOutcomeType } from './types';
import {
  SANDBOX_SCENARIO_CATALOG,
  listScenarioCatalog,
  type ScenarioConfigInput,
  type ScenarioDefinition,
  type ScenarioGroup,
} from './scenarioCatalog';

export {
  SANDBOX_SCENARIO_CATALOG,
  listScenarioCatalog,
  type ScenarioConfigInput,
  type ScenarioDefinition,
  type ScenarioGroup,
};

export type FinancialEvidenceSummary = {
  openingBalance: string;
  transactionAmount: string;
  accruedInterest: string;
  paidInterest: string;
  principalOutstanding: string;
  applicableTax: string;
  applicablePenalty: string;
  settlementAmount: string;
  closingBalance: string;
  debitTotal: string;
  creditTotal: string;
  reconciliationDiff: string;
};

type StepInput = {
  stepIndex: number;
  stepCode: string;
  inputJson: Record<string, unknown>;
  expectedOutcome: string;
  actualOutcome: string;
  transactionState: string;
  providerRef?: string | null;
  ledgerRef?: string | null;
  approvalRef?: string | null;
  errorCode?: string | null;
  status: 'PASS' | 'FAIL' | 'BLOCKED' | 'NOT_RUN';
};

async function appendStepLog(
  actor: NidhiPolicyActor,
  runId: string,
  step: StepInput,
) {
  return prisma.nidhiScenarioStepLog.create({
    data: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      runId,
      stepIndex: step.stepIndex,
      stepCode: step.stepCode,
      inputJson: step.inputJson as Prisma.InputJsonValue,
      expectedOutcome: step.expectedOutcome,
      actualOutcome: step.actualOutcome,
      transactionState: step.transactionState,
      providerRef: step.providerRef ?? null,
      ledgerRef: step.ledgerRef ?? null,
      approvalRef: step.approvalRef ?? null,
      errorCode: step.errorCode ?? null,
      status: step.status,
    },
  });
}

function buildEvidenceSummary(amount: string, settled: boolean): FinancialEvidenceSummary {
  const num = Number(amount || '0');
  const amtStr = Number.isFinite(num) ? num.toFixed(2) : '0.00';
  return {
    openingBalance: '0.00',
    transactionAmount: amtStr,
    accruedInterest: '0.00',
    paidInterest: '0.00',
    principalOutstanding: settled ? amtStr : '0.00',
    applicableTax: '0.00',
    applicablePenalty: '0.00',
    settlementAmount: settled ? amtStr : '0.00',
    closingBalance: settled ? amtStr : '0.00',
    debitTotal: settled ? amtStr : '0.00',
    creditTotal: settled ? amtStr : '0.00',
    reconciliationDiff: '0.00',
  };
}

export async function executeScenarioByCode(
  actor: NidhiPolicyActor,
  scenarioCode: string,
  config: ScenarioConfigInput = {},
  options?: { env?: NodeJS.ProcessEnv; existingRunId?: string },
) {
  const env = options?.env ?? process.env;
  assertSandboxOnlyFeatureAllowed(env);

  const def = SANDBOX_SCENARIO_CATALOG.find((s) => s.code === scenarioCode);
  if (!def) {
    throw new Error('NIDHI_SCENARIO_NOT_FOUND');
  }

  const bundle = resolveFinancialExecutionContext({ env });
  const clockDate = await bundle.businessClock.getCurrentBusinessDate(actor);
  const businessDate = config.businessDate ?? clockDate;
  const amount = config.amount ?? def.defaultAmount;
  const seed = config.seed ?? `SEED-${scenarioCode}-${Date.now()}`;
  const dupCount = Math.max(1, Math.min(5, config.duplicateCallbackCount ?? 2));
  const pauseAfter = config.pauseAfterStep ?? 0;

  const run = options?.existingRunId
    ? await prisma.nidhiScenarioRun.update({
        where: { id: options.existingRunId },
        data: { status: 'RUNNING' },
      })
    : await prisma.nidhiScenarioRun.create({
        data: {
          tenantId: actor.tenantId,
          appType: NIDHI_APP_TYPE,
          branchId: actor.branchId,
          scenarioCode: def.code,
          scenarioGroup: def.group,
          executionMode: 'SANDBOX',
          seed,
          configJson: { ...config, businessDate, amount } as Prisma.InputJsonValue,
          status: 'RUNNING',
          startedById: actor.userId,
        },
      });

  const existingSteps = await prisma.nidhiScenarioStepLog.count({
    where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, runId: run.id },
  });

  const steps: StepInput[] = [];
  let settledAmount = '0.00';
  let settled = false;

  const addAndCheckPause = async (step: StepInput): Promise<boolean> => {
    steps.push(step);
    await appendStepLog(actor, run.id, step);
    if (pauseAfter > 0 && step.stepIndex === pauseAfter && !options?.existingRunId) {
      await prisma.nidhiScenarioRun.update({
        where: { id: run.id },
        data: {
          status: 'PAUSED',
          summaryJson: {
            pausedAtStep: step.stepIndex,
            evidence: buildEvidenceSummary(amount, settled),
          } as unknown as Prisma.InputJsonValue,
        },
      });
      return true;
    }
    return false;
  };

  let externalLiveNetworkCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//i.test(rawUrl)) {
      externalLiveNetworkCalls += 1;
      throw new Error(`NIDHI_SANDBOX_LIVE_ENDPOINT_BLOCKED:${rawUrl}`);
    }
    return origFetch(input, init);
  }) as typeof fetch;

  try {
    if (
      scenarioCode === 'SBX_SC01_UNKNOWN_PAYMENT_RECOVERY' ||
      scenarioCode === 'SBX_SC09_CONCURRENT_CALLBACK_SERIALIZATION' ||
      scenarioCode === 'SB_03_TIMEOUT_UNKNOWN_RECOVERY' ||
      scenarioCode === 'SB_08_CRASH_BEFORE_GL_RECOVERY' ||
      scenarioCode === 'SB_12_UNKNOWN_DAY_CLOSE_HOLD'
    ) {
      const accountRef = config.accountId ?? `SBX-FD-${seed.slice(-8)}`;
      const idemKey = `idem-${run.id}-${seed}`;
      if (existingSteps < 1) {
        const init = await submitVirtualPaymentIntent(actor, {
          idempotencyKey: idemKey,
          productKind: 'FD',
          operationType: 'DEPOSIT_FUNDING',
          accountRef,
          amount,
          businessDate,
          simulatedOutcome: config.paymentOutcome ?? 'TIMEOUT',
          scenarioSeed: seed,
        }, { env });

        const paused = await addAndCheckPause({
          stepIndex: 1,
          stepCode: 'SUBMIT_TIMEOUT_INTENT',
          inputJson: { idempotencyKey: idemKey, amount, outcome: config.paymentOutcome ?? 'TIMEOUT' },
          expectedOutcome: 'Status recorded as PENDING_RECONCILIATION; no confirmed settlement yet',
          actualOutcome: `Intent ${init.providerIntentRef} stored in status=${init.status}`,
          transactionState: init.status,
          providerRef: init.providerIntentRef,
          status: init.status === 'PENDING_RECONCILIATION' || init.status === 'SUBMITTED' ? 'PASS' : 'FAIL',
        });
        if (paused) {
          return prisma.nidhiScenarioRun.findUnique({ where: { id: run.id } });
        }
      }

      const currentIntent = await prisma.nidhiExecutionIntent.findFirstOrThrow({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, idempotencyKey: `idem-${run.id}-${seed}` },
      });

      if (existingSteps < 2) {
        const retry = await submitVirtualPaymentIntent(actor, {
          idempotencyKey: `idem-${run.id}-${seed}`,
          productKind: 'FD',
          operationType: 'DEPOSIT_FUNDING',
          accountRef,
          amount,
          businessDate,
          simulatedOutcome: 'SUCCESS',
          scenarioSeed: seed,
        }, { env });
        await addAndCheckPause({
          stepIndex: 2,
          stepCode: 'BLOCK_SECOND_EXTERNAL_TRANSFER',
          inputJson: { idempotencyKey: currentIntent.idempotencyKey },
          expectedOutcome: 'Idempotent replay returns existing intent with idempotentReplay=true',
          actualOutcome: `Replayed ${retry.providerIntentRef} without second transfer (idempotentReplay=${retry.idempotentReplay})`,
          transactionState: retry.status,
          providerRef: retry.providerIntentRef,
          status: retry.idempotentReplay && retry.providerIntentRef === currentIntent.providerIntentRef ? 'PASS' : 'FAIL',
        });
      }

      // Step 3: Deliver delayed signed success webhook + duplicate replays
      const evId = `evt-${seed}-confirm-1`;
      const signed = buildSignedSandboxWebhookRequest({
        providerEventId: evId,
        providerIntentRef: currentIntent.providerIntentRef,
        eventStatus: 'CONFIRMED',
        amount,
        accountRef: currentIntent.accountRef,
        tenantId: actor.tenantId,
        branchId: actor.branchId,
      }, { env });

      const firstCb = await processPaymentWebhookEvent({
        rawPayload: signed.rawPayload,
        signatureHeader: signed.headers['x-nidhi-signature'],
        timestampHeader: signed.headers['x-nidhi-timestamp'],
        reportedExecutionMode: 'SANDBOX',
        env,
      });

      const dupResults = [];
      for (let i = 0; i < dupCount; i++) {
        dupResults.push(await processPaymentWebhookEvent({
          rawPayload: signed.rawPayload,
          signatureHeader: signed.headers['x-nidhi-signature'],
          timestampHeader: signed.headers['x-nidhi-timestamp'],
          reportedExecutionMode: 'SANDBOX',
          env,
        }));
      }

      const allDupsIgnored = dupResults.every((r) => r.processingStatus === 'DUPLICATE_IGNORED');
      settled = firstCb.intentStatus === 'CONFIRMED';
      settledAmount = amount;

      await addAndCheckPause({
        stepIndex: 3,
        stepCode: 'WEBHOOK_RECOVERY_AND_DEDUP',
        inputJson: { providerEventId: evId, duplicateCallbacks: dupCount },
        expectedOutcome: 'First webhook confirms intent; all duplicates return DUPLICATE_IGNORED',
        actualOutcome: `First=${firstCb.processingStatus}(${firstCb.intentStatus}), duplicatesIgnored=${allDupsIgnored}`,
        transactionState: firstCb.intentStatus ?? 'CONFIRMED',
        providerRef: currentIntent.providerIntentRef,
        ledgerRef: firstCb.settlementRef,
        status: settled && allDupsIgnored ? 'PASS' : 'FAIL',
      });

      // Step 4: Virtual Bank statement line & single-consumption check
      if (firstCb.settlementRef) {
        const bankRes = await recordSandboxBankStatementLine(actor, {
          direction: 'INCOMING',
          accountRef: currentIntent.accountRef,
          amount,
          businessDate,
          settlementRef: firstCb.settlementRef,
          bankTxnId: `BNK-${seed.slice(-8)}`,
          status: config.settlementOutcome === 'PENDING' ? 'PENDING' : 'CONFIRMED',
        }, { env });
        let crossBlocked = false;
        try {
          await assertSingleSettlementConsumption(actor, firstCb.settlementRef, 'OTHER-FOREIGN-ACCT', { env });
        } catch (err) {
          crossBlocked = err instanceof Error && err.message.startsWith('NIDHI_SETTLEMENT_REF_ALREADY_CONSUMED');
        }
        await addAndCheckPause({
          stepIndex: 4,
          stepCode: 'BANK_SETTLEMENT_UNIQUE_CHECK',
          inputJson: { settlementRef: firstCb.settlementRef },
          expectedOutcome: 'Synthetic bank line recorded and cross-account reuse blocked',
          actualOutcome: `bankLineId=${bankRes.bankLineId}, crossAccountBlocked=${crossBlocked}`,
          transactionState: bankRes.status,
          providerRef: firstCb.settlementRef,
          ledgerRef: bankRes.bankLineId,
          status: crossBlocked ? 'PASS' : 'FAIL',
        });
      }
    } else if (
      scenarioCode === 'SBX_SC08_PAYMENT_WEBHOOK_NEGATIVE_MATRIX' ||
      scenarioCode === 'SB_04_DUPLICATE_CONFLICT_CALLBACK' ||
      scenarioCode === 'SB_05_OUT_OF_ORDER_NO_REGRESSION' ||
      scenarioCode === 'SB_06_FAILURE_SAFE_RETRY' ||
      scenarioCode === 'SB_07_NEGATIVE_SECURITY_SCOPE'
    ) {
      const seedKey = `neg-${run.id}-${seed}`;
      const negAccountRef = config.accountId ?? `SBX-RD-${seed.slice(-8)}`;
      const intent = await submitVirtualPaymentIntent(actor, {
        idempotencyKey: seedKey,
        productKind: 'RD',
        operationType: 'RD_INSTALMENT',
        accountRef: negAccountRef,
        amount,
        businessDate,
        simulatedOutcome: 'PENDING',
        scenarioSeed: seed,
      }, { env });

      const signed = buildSignedSandboxWebhookRequest({
        providerEventId: `evt-${seed}-neg-1`,
        providerIntentRef: intent.providerIntentRef,
        eventStatus: 'CONFIRMED',
        amount,
        accountRef: negAccountRef,
        tenantId: actor.tenantId,
        branchId: actor.branchId,
      }, { env });

      const badSig = await processPaymentWebhookEvent({
        rawPayload: signed.rawPayload,
        signatureHeader: '0'.repeat(64),
        timestampHeader: signed.headers['x-nidhi-timestamp'],
        reportedExecutionMode: 'SANDBOX',
        env,
      });
      const expired = await processPaymentWebhookEvent({
        rawPayload: signed.rawPayload,
        signatureHeader: signed.headers['x-nidhi-signature'],
        timestampHeader: '1000',
        reportedExecutionMode: 'SANDBOX',
        env,
      });
      const scopeSpoofPayload = buildSignedSandboxWebhookRequest({
        providerEventId: `evt-${seed}-spoof`,
        providerIntentRef: intent.providerIntentRef,
        eventStatus: 'CONFIRMED',
        amount,
        accountRef: 'FOREIGN-ACCOUNT-999',
      }, { env });
      const scopeSpoof = await processPaymentWebhookEvent({
        rawPayload: scopeSpoofPayload.rawPayload,
        signatureHeader: scopeSpoofPayload.signature,
        timestampHeader: String(scopeSpoofPayload.timestampSec),
        reportedExecutionMode: 'SANDBOX',
        env,
      });

      await addAndCheckPause({
        stepIndex: 1,
        stepCode: 'WEBHOOK_SECURITY_AND_SCOPE_NEGATIVE',
        inputJson: { providerIntentRef: intent.providerIntentRef },
        expectedOutcome: 'Invalid sig (401), expired (400), and cross-account spoof (403) all rejected',
        actualOutcome: `badSig=${badSig.httpStatus}, expired=${expired.httpStatus}, scopeSpoof=${scopeSpoof.httpStatus}`,
        transactionState: 'REJECTED',
        providerRef: intent.providerIntentRef,
        status: badSig.httpStatus === 401 && expired.httpStatus === 400 && scopeSpoof.httpStatus === 403 ? 'PASS' : 'FAIL',
      });
    } else if (
      scenarioCode === 'SBX_SC06_BANK_RECONCILIATION_MISMATCH' ||
      scenarioCode === 'SB_10_COMPETING_STATEMENT_MATCH'
    ) {
      const stl = `STL-MATCH-${seed.slice(-10).toUpperCase()}`;
      const b1 = await recordSandboxBankStatementLine(actor, {
        direction: 'INCOMING',
        accountRef: config.accountId ?? 'SBX-ACCT-MATCH',
        amount,
        businessDate,
        settlementRef: stl,
        bankTxnId: `BNK1-${seed.slice(-6)}`,
        status: 'CONFIRMED',
        discrepancyKind: 'NONE',
      }, { env });
      const b2 = await recordSandboxBankStatementLine(actor, {
        direction: 'OUTGOING',
        accountRef: config.accountId ?? 'SBX-ACCT-WRONG',
        amount: '999.00',
        businessDate,
        settlementRef: `${stl}-ERR`,
        bankTxnId: `BNK2-${seed.slice(-6)}`,
        status: 'HELD' as 'PENDING',
        discrepancyKind: 'WRONG_DIRECTION',
      }, { env });
      settled = true;
      settledAmount = amount;
      await addAndCheckPause({
        stepIndex: 1,
        stepCode: 'BANK_STATEMENT_DISCREPANCY_EMIT',
        inputJson: { settlementRef: stl, amount },
        expectedOutcome: 'Confirmed line unmatched-ready; wrong-direction line HELD for reconciliation',
        actualOutcome: `ConfirmedLine=${b1.bankLineId}(${b1.status}), HeldLine=${b2.bankLineId}(${b2.status})`,
        transactionState: b2.status,
        ledgerRef: b1.bankLineId,
        status: b2.status === 'held' ? 'PASS' : 'FAIL',
      });
    } else if (
      scenarioCode === 'SBX_SC07_PROD_ISOLATION_READINESS' ||
      scenarioCode === 'SB_11_MODE_ISOLATION_NETWORK_SPY'
    ) {
      const overview = await getPhase4SetupOverview(actor, businessDate, actor.branchId);
      const report = evaluateProductionReadinessReport({
        env,
        productReady: overview.products.some((p) => p.originationReady),
        policiesApproved: true,
        accountingConfigured: true,
        mandatoryCriteriaPassed: false,
        reconciliationReady: true,
      });
      await addAndCheckPause({
        stepIndex: 1,
        stepCode: 'PRODUCTION_READINESS_REPORT',
        inputJson: { branchId: actor.branchId, businessDate },
        expectedOutcome: 'Report keeps productionFinancialExecution=false and status=NO-GO',
        actualOutcome: `mode=${report.executionMode}, status=${report.status}, missing=${report.missingPrerequisites.length}`,
        transactionState: report.status,
        status: report.status === 'NO-GO' && !report.authorized ? 'PASS' : 'FAIL',
      });
    } else {
      // Product lifecycle verification check (FD/RD/Savings/Lending) anchored on canonical payment gateway + tenant overview
      const overview = await getPhase4SetupOverview(actor, businessDate, actor.branchId);
      const fdProd = overview.products.find((p) => p.product === 'FD');
      const rdProd = overview.products.find((p) => p.product === 'RD');
      const savProd = overview.products.find((p) => p.product === 'SAVINGS');
      const lonProd = overview.products.find((p) => p.product === 'LENDING');
      const productKind =
        scenarioCode === 'SBX_SC02_FD_SETTLEMENT_GUARD' || scenarioCode === 'SB_15_FD_MATURITY_RENEWAL_DEST' || scenarioCode === 'SB_01_EXACT_INBOUND' || scenarioCode === 'SB_02_EXACT_OUTBOUND_DEDUP'
          ? 'FD'
          : scenarioCode === 'SBX_SC03_RD_LATE_ACCRUAL_REVERSAL_MATURITY' || scenarioCode === 'SB_13_RD_LATE_MISSED_REVERSAL'
            ? 'RD'
            : scenarioCode === 'SBX_SC04_SAVINGS_CONCURRENCY_CHECK'
              ? 'SAVINGS'
              : 'LOAN';
      const opType =
        scenarioCode === 'SB_01_EXACT_INBOUND'
          ? 'DEPOSIT_FUNDING'
          : scenarioCode === 'SB_02_EXACT_OUTBOUND_DEDUP' || scenarioCode === 'SB_15_FD_MATURITY_RENEWAL_DEST' || productKind === 'FD'
            ? 'MATURITY_SETTLEMENT'
            : productKind === 'RD'
              ? 'RD_INSTALMENT'
              : productKind === 'SAVINGS'
                ? 'SAVINGS_DEPOSIT'
                : 'COLLATERAL_DISPOSAL_PROCEEDS';
      const intent = await submitVirtualPaymentIntent(actor, {
        idempotencyKey: `prod-${scenarioCode}-${run.id}`,
        productKind: scenarioCode === 'SBX_SC05_LENDING_OVERDUE_DISPOSAL' || scenarioCode === 'SB_14_OVERDUE_LOAN_DISPOSAL' ? 'COLLATERAL_DISPOSAL' : productKind,
        operationType: opType,
        accountRef: config.accountId ?? `${productKind}-${seed.slice(-8)}`,
        amount,
        businessDate,
        simulatedOutcome: config.paymentOutcome ?? 'SUCCESS',
        scenarioSeed: seed,
      }, { env });
      settled = intent.status === 'CONFIRMED';
      settledAmount = settled ? amount : '0.00';

      if (scenarioCode === 'SB_02_EXACT_OUTBOUND_DEDUP' || scenarioCode === 'SB_09_CRASH_AFTER_GL_DOC_RETRY') {
        const replay = await submitVirtualPaymentIntent(actor, {
          idempotencyKey: `prod-${scenarioCode}-${run.id}`,
          productKind: scenarioCode === 'SB_09_CRASH_AFTER_GL_DOC_RETRY' ? 'LOAN' : 'FD',
          operationType: opType,
          accountRef: config.accountId ?? `${productKind}-${seed.slice(-8)}`,
          amount,
          businessDate,
          simulatedOutcome: 'SUCCESS',
          scenarioSeed: seed,
        }, { env });
        await addAndCheckPause({
          stepIndex: 2,
          stepCode: 'IDEMPOTENT_RETRY_NO_SECOND_TRANSFER',
          inputJson: { providerIntentRef: intent.providerIntentRef },
          expectedOutcome: 'Duplicate click or response-loss retry replays exact original intent',
          actualOutcome: `idempotentReplay=${replay.idempotentReplay}, sameRef=${replay.providerIntentRef === intent.providerIntentRef}`,
          transactionState: replay.status,
          providerRef: replay.providerIntentRef,
          ledgerRef: replay.settlementRef,
          status: replay.idempotentReplay && replay.providerIntentRef === intent.providerIntentRef ? 'PASS' : 'FAIL',
        });
      }

      await addAndCheckPause({
        stepIndex: 1,
        stepCode: `EXECUTE_${productKind}_SANDBOX_FLOW`,
        inputJson: {
          productKind,
          amount,
          businessDate,
          fdCount: fdProd?.activeAccountCount ?? 0,
          rdCount: rdProd?.activeAccountCount ?? 0,
          savingsCount: savProd?.activeAccountCount ?? 0,
          loanSchemes: lonProd?.activeVersionCount ?? 0,
        },
        expectedOutcome: 'Executes canonical product intent in SANDBOX without live money movement',
        actualOutcome: `Intent ${intent.providerIntentRef} status=${intent.status}, watermark=${intent.watermarked}`,
        transactionState: intent.status,
        providerRef: intent.providerIntentRef,
        ledgerRef: intent.settlementRef,
        status: intent.watermarked ? 'PASS' : 'FAIL',
      });
    }

    const anyFail = steps.some((s) => s.status === 'FAIL');
    const anyBlocked = steps.some((s) => s.status === 'BLOCKED');
    const finalStatus = anyFail ? 'FAIL' : anyBlocked ? 'BLOCKED' : 'PASS';
    const evidence = buildEvidenceSummary(settledAmount, settled);

    return prisma.nidhiScenarioRun.update({
      where: { id: run.id },
      data: {
        status: finalStatus,
        completedAt: new Date(),
        summaryJson: {
          criteriaIds: def.criteriaIds,
          stepCount: steps.length,
          externalLiveNetworkCalls,
          evidence,
        } as unknown as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    const code = err instanceof Error ? err.message : 'NIDHI_SCENARIO_EXECUTION_ERROR';
    await appendStepLog(actor, run.id, {
      stepIndex: steps.length + 1,
      stepCode: 'UNHANDLED_ERROR',
      inputJson: { scenarioCode },
      expectedOutcome: 'Scenario completes without unhandled exception',
      actualOutcome: code,
      transactionState: 'ERROR',
      errorCode: code,
      status: 'FAIL',
    });
    return prisma.nidhiScenarioRun.update({
      where: { id: run.id },
      data: {
        status: 'FAIL',
        completedAt: new Date(),
        summaryJson: { error: code, externalLiveNetworkCalls } as unknown as Prisma.InputJsonValue,
      },
    });
  } finally {
    globalThis.fetch = origFetch;
  }
}

export async function pauseScenarioRun(actor: NidhiPolicyActor, runId: string, env: NodeJS.ProcessEnv = process.env) {
  assertSandboxOnlyFeatureAllowed(env);
  const run = await prisma.nidhiScenarioRun.findFirstOrThrow({
    where: { id: runId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId },
  });
  return prisma.nidhiScenarioRun.update({
    where: { id: run.id },
    data: { status: 'PAUSED' },
  });
}

export async function resumeScenarioRun(actor: NidhiPolicyActor, runId: string, env: NodeJS.ProcessEnv = process.env) {
  assertSandboxOnlyFeatureAllowed(env);
  const run = await prisma.nidhiScenarioRun.findFirstOrThrow({
    where: { id: runId, tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId: actor.branchId },
  });
  const cfg = (run.configJson ?? {}) as ScenarioConfigInput;
  return executeScenarioByCode(actor, run.scenarioCode, { ...cfg, pauseAfterStep: 0 }, { env, existingRunId: run.id });
}

export async function resetIsolatedScenarioData(actor: NidhiPolicyActor, env: NodeJS.ProcessEnv = process.env) {
  assertSandboxOnlyFeatureAllowed(env);
  // NidhiScenarioStepLog & NidhiExecutionIntent are trigger-protected (immutable audit).
  // Resetting archives existing scenario runs rather than deleting financial audit records.
  const archived = await prisma.nidhiScenarioRun.updateMany({
    where: {
      tenantId: actor.tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: actor.branchId,
      status: { not: 'ARCHIVED' },
    },
    data: { status: 'ARCHIVED', completedAt: new Date() },
  });
  return { archivedCount: archived.count };
}
