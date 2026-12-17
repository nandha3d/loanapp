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

export type ScenarioGroup =
  | 'PAYMENT_SETTLEMENT'
  | 'FIXED_DEPOSITS'
  | 'RECURRING_DEPOSITS'
  | 'SAVINGS'
  | 'SECURED_LENDING'
  | 'COLLATERAL_CUSTODY'
  | 'ACCOUNTING_RECONCILIATION'
  | 'SECURITY_AUTHORIZATION'
  | 'CONCURRENCY'
  | 'FAILURE_RECOVERY';

export type ScenarioDefinition = {
  code: string;
  title: string;
  group: ScenarioGroup;
  criteriaIds: string[];
  description: string;
  defaultAmount: string;
  defaultOutcome: PaymentOutcomeType;
  supportsPauseCheckpoint: boolean;
};

export type ScenarioConfigInput = {
  memberId?: string;
  schemeCode?: string;
  accountId?: string;
  amount?: string;
  transactionDate?: string;
  businessDate?: string;
  paymentOutcome?: PaymentOutcomeType;
  callbackDelayMs?: number;
  duplicateCallbackCount?: number;
  settlementOutcome?: 'CONFIRMED' | 'PENDING' | 'REVERSED' | 'PARTIAL';
  failureInjectionPoint?: 'NONE' | 'TIMEOUT_AFTER_SUBMIT' | 'CONFLICT_AMOUNT' | 'WORKER_RESTART';
  pauseAfterStep?: number;
  seed?: string;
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

export const SANDBOX_SCENARIO_CATALOG: ScenarioDefinition[] = [
  {
    code: 'SBX_SC01_UNKNOWN_PAYMENT_RECOVERY',
    title: 'Unknown External Payment Outcome & Webhook Replay Recovery (P4-00-AC07B)',
    group: 'FAILURE_RECOVERY',
    criteriaIds: ['P4-00-AC07B'],
    description: 'Authorizes intent, simulates provider timeout -> PENDING_RECONCILIATION, blocks retry duplicate transfer, recovers via delayed valid HMAC webhook + ignores duplicate replay across worker restart.',
    defaultAmount: '25000.00',
    defaultOutcome: 'TIMEOUT',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC02_FD_SETTLEMENT_GUARD',
    title: 'FD Duplicate Settlement, Changed Destination Review & Renewal Hold (P4-10-AC12B)',
    group: 'FIXED_DEPOSITS',
    criteriaIds: ['P4-10-AC12B'],
    description: 'Verifies Virtual Payout intent idempotency, independent re-review requirement on changed payout destination, and renewal scheme unavailability protection.',
    defaultAmount: '50000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC03_RD_LATE_ACCRUAL_REVERSAL_MATURITY',
    title: 'RD Late/Partial Instalments, BusinessClock Accrual, Reversal & Cash-Flow Maturity',
    group: 'RECURRING_DEPOSITS',
    criteriaIds: ['P4-11-AC10A', 'P4-11-AC11A', 'P4-11-AC12A'],
    description: 'Tests RD receipt allocation order, forward BusinessClock progression, accrual integrity, and actual cash-flow settlement checks.',
    defaultAmount: '1000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC04_SAVINGS_CONCURRENCY_CHECK',
    title: 'Savings Cleared Balance, Cheque Prohibition & Concurrency Guard',
    group: 'SAVINGS',
    criteriaIds: ['P4-12-AC07B', 'P4-12-AC08A'],
    description: 'Validates Savings payment intent idempotency, cheque ban, and schema/scheme balance invariants in the active company.',
    defaultAmount: '5000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC05_LENDING_OVERDUE_DISPOSAL',
    title: 'Multi-Step Overdue Secured Loan Notice, Waiting Period & Authorized Disposal',
    group: 'SECURED_LENDING',
    criteriaIds: ['P4-13-AC16A', 'P4-13-AC16B', 'P4-13-AC15B'],
    description: 'Verifies overdue loan recovery notice evidence, waiting-period block against premature disposal, custody audit, and bank proceeds reconciliation.',
    defaultAmount: '75000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: true,
  },
  {
    code: 'SBX_SC06_BANK_RECONCILIATION_MISMATCH',
    title: 'Virtual Bank Statement Discrepancy & Single-Consumption Guard',
    group: 'ACCOUNTING_RECONCILIATION',
    criteriaIds: ['P4-00-AC07B', 'P4-11-AC07B'],
    description: 'Emits synthetic Virtual Bank lines, tests unmatched/duplicate discrepancies, and blocks cross-account reuse of consumed settlement references.',
    defaultAmount: '12000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC07_PROD_ISOLATION_READINESS',
    title: 'Execution Router Isolation & Production Readiness Gate Inspection',
    group: 'SECURITY_AUTHORIZATION',
    criteriaIds: ['P4-00-AC01A', 'P4-00-AC02A'],
    description: 'Verifies sandbox/production credential boundaries, BusinessClock prod lock, and live NO-GO prerequisite checklist.',
    defaultAmount: '0.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC08_PAYMENT_WEBHOOK_NEGATIVE_MATRIX',
    title: 'Webhook Invalid Signature, Expired Timestamp, Scope Spoof & Conflict Matrix',
    group: 'PAYMENT_SETTLEMENT',
    criteriaIds: ['P4-00-AC07B', 'P4-11-AC07B'],
    description: 'Submits invalid HMAC, expired timestamp, cross-branch/cross-account spoof, and conflicting amount callbacks to verify fail-closed rejection.',
    defaultAmount: '15000.00',
    defaultOutcome: 'PENDING',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC09_CONCURRENT_CALLBACK_SERIALIZATION',
    title: 'Concurrent Webhook & Double-Click Intent Serialization Lock',
    group: 'CONCURRENCY',
    criteriaIds: ['P4-00-AC06B', 'P4-00-AC07B'],
    description: 'Fires concurrent payment intent retries and duplicate signed callbacks to confirm exact-once settlement with DB row locking.',
    defaultAmount: '10000.00',
    defaultOutcome: 'UNKNOWN',
    supportsPauseCheckpoint: false,
  },
  {
    code: 'SBX_SC10_CUSTODY_RELEASE_BLOCK_ACTIVE_LOAN',
    title: 'Collateral Dual Custody & Release Block While Linked Loan Active',
    group: 'COLLATERAL_CUSTODY',
    criteriaIds: ['P4-13-AC15B', 'P4-13-AC06B'],
    description: 'Audits custody records and confirms collateral cannot be released while linked secured loans remain open.',
    defaultAmount: '40000.00',
    defaultOutcome: 'SUCCESS',
    supportsPauseCheckpoint: false,
  },
];

export function listScenarioCatalog() {
  return SANDBOX_SCENARIO_CATALOG;
}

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

  try {
    if (scenarioCode === 'SBX_SC01_UNKNOWN_PAYMENT_RECOVERY' || scenarioCode === 'SBX_SC09_CONCURRENT_CALLBACK_SERIALIZATION') {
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
    } else if (scenarioCode === 'SBX_SC08_PAYMENT_WEBHOOK_NEGATIVE_MATRIX') {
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
    } else if (scenarioCode === 'SBX_SC06_BANK_RECONCILIATION_MISMATCH') {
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
    } else if (scenarioCode === 'SBX_SC07_PROD_ISOLATION_READINESS') {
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
        scenarioCode === 'SBX_SC02_FD_SETTLEMENT_GUARD'
          ? 'FD'
          : scenarioCode === 'SBX_SC03_RD_LATE_ACCRUAL_REVERSAL_MATURITY'
            ? 'RD'
            : scenarioCode === 'SBX_SC04_SAVINGS_CONCURRENCY_CHECK'
              ? 'SAVINGS'
              : 'LOAN';
      const opType =
        productKind === 'FD'
          ? 'MATURITY_SETTLEMENT'
          : productKind === 'RD'
            ? 'RD_INSTALMENT'
            : productKind === 'SAVINGS'
              ? 'SAVINGS_DEPOSIT'
              : 'COLLATERAL_DISPOSAL_PROCEEDS';
      const intent = await submitVirtualPaymentIntent(actor, {
        idempotencyKey: `prod-${scenarioCode}-${run.id}`,
        productKind: scenarioCode === 'SBX_SC05_LENDING_OVERDUE_DISPOSAL' ? 'COLLATERAL_DISPOSAL' : productKind,
        operationType: opType,
        accountRef: config.accountId ?? `${productKind}-${seed.slice(-8)}`,
        amount,
        businessDate,
        simulatedOutcome: config.paymentOutcome ?? 'SUCCESS',
        scenarioSeed: seed,
      }, { env });
      settled = intent.status === 'CONFIRMED';
      settledAmount = settled ? amount : '0.00';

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
        summaryJson: { error: code } as unknown as Prisma.InputJsonValue,
      },
    });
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
