import prisma from '@/lib/db';
import { NIDHI_APP_TYPE } from '../edition';
import { getPhase4SetupOverview } from '../phase4Setup';
import type { NidhiPolicyActor } from '../policyStore';
import {
  assertSandboxOnlyFeatureAllowed,
  evaluateProductionReadinessReport,
  resolveFinancialExecutionContext,
} from './router';
import {
  executeScenarioByCode,
  listScenarioCatalog,
  pauseScenarioRun,
  resetIsolatedScenarioData,
  resumeScenarioRun,
  type ScenarioConfigInput,
  type ScenarioGroup,
} from './scenarioRunner';
import { buildSignedSandboxWebhookRequest, processPaymentWebhookEvent } from './webhookEngine';
import { recordSandboxBankStatementLine } from './virtualBankSimulator';
import type { ClockAdvancePreset } from './types';

export async function getSandboxStudioOverview(
  actor: NidhiPolicyActor,
  branchIdInput?: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  assertSandboxOnlyFeatureAllowed(env);
  const branchId = branchIdInput?.trim() || actor.branchId;
  const scopedActor: NidhiPolicyActor = { ...actor, branchId };
  const bundle = resolveFinancialExecutionContext({ env });
  const clockDate = await bundle.businessClock.getCurrentBusinessDate(scopedActor);

  const [clockRow, phase4Overview, members, recentRuns, recentIntents, recentWebhooks, recentBankLines] =
    await Promise.all([
      prisma.nidhiSandboxClockState.findUnique({
        where: {
          tenantId_appType_branchId: {
            tenantId: actor.tenantId,
            appType: NIDHI_APP_TYPE,
            branchId,
          },
        },
      }),
      getPhase4SetupOverview(scopedActor, clockDate, branchId),
      prisma.nidhiMemberProfile.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId },
        include: { customer: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.nidhiScenarioRun.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId, status: { not: 'ARCHIVED' } },
        orderBy: { startedAt: 'desc' },
        take: 15,
      }),
      prisma.nidhiExecutionIntent.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.nidhiPaymentWebhookEvent.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId },
        orderBy: { receivedAt: 'desc' },
        take: 20,
      }),
      prisma.bankStatementLine.findMany({
        where: {
          statement: { bankAccount: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, branchId } },
        },
        orderBy: { postingDate: 'desc' },
        take: 20,
      }),
    ]);

  const runIds = recentRuns.map((r) => r.id);
  const stepLogs = runIds.length
    ? await prisma.nidhiScenarioStepLog.findMany({
        where: { tenantId: actor.tenantId, appType: NIDHI_APP_TYPE, runId: { in: runIds } },
        orderBy: [{ stepIndex: 'asc' }, { executedAt: 'asc' }],
      })
    : [];

  const stepsByRun = new Map<string, typeof stepLogs>();
  for (const s of stepLogs) {
    const arr = stepsByRun.get(s.runId) ?? [];
    arr.push(s);
    stepsByRun.set(s.runId, arr);
  }

  const readinessReport = evaluateProductionReadinessReport({
    env,
    productReady: phase4Overview.products.some((p) => p.originationReady),
    policiesApproved: phase4Overview.upstreamSummary.phase3Ready,
    accountingConfigured: phase4Overview.upstreamSummary.phase2Ready,
    mandatoryCriteriaPassed: false,
    reconciliationReady: true,
  });

  return {
    executionMode: 'SANDBOX' as const,
    productionFinancialExecution: false as const,
    watermark: 'SANDBOX_SIMULATION_ONLY',
    branchId,
    clockDate,
    clockHistory: Array.isArray(clockRow?.historyJson) ? clockRow.historyJson : [],
    readinessReport,
    catalog: listScenarioCatalog(),
    members: members.map((m) => ({
      id: m.id,
      memberNumber: m.memberNumber,
      name: m.customer.name,
      status: m.membershipStatus,
    })),
    schemes: phase4Overview.schemeCatalogue,
    recentRuns: recentRuns.map((r) => ({
      id: r.id,
      scenarioCode: r.scenarioCode,
      scenarioGroup: r.scenarioGroup,
      executionMode: r.executionMode,
      seed: r.seed,
      status: r.status,
      config: r.configJson,
      summary: r.summaryJson,
      startedAt: r.startedAt.toISOString(),
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      steps: (stepsByRun.get(r.id) ?? []).map((st) => ({
        id: st.id,
        stepIndex: st.stepIndex,
        stepCode: st.stepCode,
        input: st.inputJson,
        expectedOutcome: st.expectedOutcome,
        actualOutcome: st.actualOutcome,
        transactionState: st.transactionState,
        providerRef: st.providerRef,
        ledgerRef: st.ledgerRef,
        approvalRef: st.approvalRef,
        errorCode: st.errorCode,
        status: st.status,
        executedAt: st.executedAt.toISOString(),
      })),
    })),
    recentIntents: recentIntents.map((i) => ({
      id: i.id,
      executionMode: i.executionMode,
      productKind: i.productKind,
      operationType: i.operationType,
      accountRef: i.accountRef,
      amount: i.amount.toFixed(2),
      status: i.status,
      providerIntentRef: i.providerIntentRef,
      settlementRef: i.settlementRef,
      businessDate: i.businessDate.toISOString().slice(0, 10),
    })),
    recentWebhooks: recentWebhooks.map((w) => ({
      id: w.id,
      providerEventId: w.providerEventId,
      providerIntentRef: w.providerIntentRef,
      eventStatus: w.eventStatus,
      amount: w.amount.toFixed(2),
      signatureValid: w.signatureValid,
      processingStatus: w.processingStatus,
      rejectionReason: w.rejectionReason,
    })),
    recentBankLines: recentBankLines.map((b) => ({
      id: b.id,
      postingDate: b.postingDate.toISOString().slice(0, 10),
      description: b.description,
      reference: b.reference,
      debit: b.debit.toFixed(2),
      credit: b.credit.toFixed(2),
      status: b.status,
    })),
  };
}

export async function dispatchSandboxStudioAction(
  actor: NidhiPolicyActor,
  body: { action: string; payload?: Record<string, unknown> },
  env: NodeJS.ProcessEnv = process.env,
) {
  assertSandboxOnlyFeatureAllowed(env);
  const payload = body.payload ?? {};
  const bundle = resolveFinancialExecutionContext({ env });

  switch (body.action) {
    case 'advanceClock': {
      const preset = String(payload.preset ?? 'DAY') as ClockAdvancePreset;
      const customDate = typeof payload.customDate === 'string' ? payload.customDate : undefined;
      const reason = String(payload.reason ?? 'Scenario Studio business clock advance');
      return bundle.businessClock.advanceBusinessDate(actor, { preset, customDate, reason });
    }
    case 'runScenario': {
      const scenarioCode = String(payload.scenarioCode ?? '');
      const config = (payload.config ?? {}) as ScenarioConfigInput;
      return executeScenarioByCode(actor, scenarioCode, config, { env });
    }
    case 'runGroup': {
      const group = String(payload.group ?? '') as ScenarioGroup;
      const config = (payload.config ?? {}) as ScenarioConfigInput;
      const targets = listScenarioCatalog().filter((s) => !group || s.group === group);
      const runs = [];
      for (const sc of targets) {
        runs.push(await executeScenarioByCode(actor, sc.code, config, { env }));
      }
      return { count: runs.length, runs };
    }
    case 'pauseRun': {
      return pauseScenarioRun(actor, String(payload.runId ?? ''), env);
    }
    case 'resumeRun': {
      return resumeScenarioRun(actor, String(payload.runId ?? ''), env);
    }
    case 'resetScenario': {
      return resetIsolatedScenarioData(actor, env);
    }
    case 'exportEvidence': {
      const overview = await getSandboxStudioOverview(actor, actor.branchId, env);
      return {
        exportedAt: new Date().toISOString(),
        watermark: 'SANDBOX_EVIDENCE_DO_NOT_USE_IN_PRODUCTION',
        productionFinancialExecution: false,
        overview,
      };
    }
    case 'simulateWebhook': {
      const providerIntentRef = String(payload.providerIntentRef ?? '');
      const eventStatus = String(payload.eventStatus ?? 'CONFIRMED') as 'CONFIRMED' | 'FAILED' | 'PARTIAL' | 'REVERSED';
      const amount = String(payload.amount ?? '1000.00');
      const req = buildSignedSandboxWebhookRequest(
        {
          providerEventId: String(payload.providerEventId ?? `evt-studio-${Date.now()}`),
          providerIntentRef,
          eventStatus,
          amount,
          ...(typeof payload.accountRef === 'string' ? { accountRef: payload.accountRef } : {}),
        },
        {
          env,
          ...(payload.expiredTimestamp ? { timestampSec: 1000 } : {}),
          ...(payload.tamperSignature ? { overrideSignature: '0'.repeat(64) } : {}),
        },
      );
      return processPaymentWebhookEvent({
        rawPayload: req.rawPayload,
        signatureHeader: req.headers['x-nidhi-signature'],
        timestampHeader: req.headers['x-nidhi-timestamp'],
        reportedExecutionMode: 'SANDBOX',
        env,
      });
    }
    case 'simulateBankStatement': {
      const clockDate = await bundle.businessClock.getCurrentBusinessDate(actor);
      return recordSandboxBankStatementLine(
        actor,
        {
          direction: (payload.direction === 'OUTGOING' ? 'OUTGOING' : 'INCOMING'),
          accountRef: String(payload.accountRef ?? 'SBX-STUDIO-ACCT'),
          amount: String(payload.amount ?? '1000.00'),
          businessDate: clockDate,
          settlementRef: String(payload.settlementRef ?? `STL-STUDIO-${Date.now()}`),
          bankTxnId: `BNK-STUDIO-${Date.now()}`,
          status: (payload.status === 'PENDING' ? 'PENDING' : 'CONFIRMED'),
          discrepancyKind: (String(payload.discrepancyKind ?? 'NONE') as 'NONE'),
        },
        { env },
      );
    }
    default:
      throw new Error('NIDHI_SANDBOX_ACTION_UNKNOWN');
  }
}
