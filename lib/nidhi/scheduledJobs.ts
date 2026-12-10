import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { lockSandboxLedger, runNidhiLedgerTransaction } from '@/lib/accounting/nidhiLedger';
import { formatBusinessDate } from '@/lib/businessTime';
import prisma from '@/lib/db';
import { buildSandboxLedgerMatrixSummary } from './activation';
import { nidhiReference } from './approvalIntent';
import { runNidhiDepositAccrualBatch } from './deposits/accrualBatch';
import { listNidhiMaturities } from './deposits/maturities';
import type { NidhiPolicyActor } from './policyStore';
import { recordLoanClassificationRun } from './recoveryLifecycle';

const jobGroup = 'nidhi_scheduled_jobs';
const jobLeaseMs = 15 * 60_000;
const pageSize = 100;
export const scheduledJobInput = z.object({
  jobName: z.enum(['DAILY_ACCRUAL', 'MATURITY_SCAN', 'NPA_CLASSIFY']),
  businessDate: z.iso.date(),
  accountDecisions: z.record(nidhiReference, nidhiReference).optional(),
}).strict();

type JobIssue = { reference: string; code: string };
type JobResult = {
  status: 'COMPLETED' | 'REQUIRES_APPROVAL' | 'FAILED';
  counts: Record<string, number>; evidenceHash: string; issues: JobIssue[];
};
type JobRun = {
  runId: string; startedAt: string; jobName: z.infer<typeof scheduledJobInput>['jobName'];
  businessDate: string; executedById: string;
} & ({ status: 'RUNNING' } | JobResult);

async function processJob(actor: NidhiPolicyActor, input: z.infer<typeof scheduledJobInput>): Promise<JobResult> {
  const { businessDate } = input;
  if (input.jobName === 'DAILY_ACCRUAL') {
    const { matrix } = buildSandboxLedgerMatrixSummary();
    const result = await runNidhiDepositAccrualBatch(actor, matrix, {
      through: businessDate, accountDecisions: input.accountDecisions,
    });
    const pending = result.quoted.filter((entry) => entry.awaitingDecision).length;
    return {
      status: result.failed.length ? 'FAILED' : pending ? 'REQUIRES_APPROVAL' : 'COMPLETED',
      evidenceHash: createHash('sha256').update(JSON.stringify(result)).digest('hex'),
      counts: {
        checked: result.totalActiveChecked, posted: result.posted.length,
        previouslyPosted: result.skippedAlreadyPosted.length, pending, failed: result.failed.length,
      },
      issues: result.failed.slice(0, pageSize).map((entry) => ({
        reference: entry.accountId, code: jobErrorCode(entry.error),
      })),
    };
  }

  const evidence = createHash('sha256');
  let checked = 0;
  let failed = 0;
  const issues: JobIssue[] = [];
  if (input.jobName === 'MATURITY_SCAN') {
    let cursor: string | null = null;
    do {
      const page: Awaited<ReturnType<typeof listNidhiMaturities>> = await listNidhiMaturities(actor, {
        asOf: businessDate, through: businessDate, cursor, query: '', limit: pageSize,
      });
      checked += page.rows.length;
      for (const row of page.rows) evidence.update(JSON.stringify(row)).update('\n');
      cursor = page.nextCursor;
    } while (cursor);
  } else {
    if (businessDate !== formatBusinessDate(new Date())) throw new Error('NIDHI_SCHEDULED_CLASSIFICATION_CURRENT_DATE_REQUIRED');
    const scope = { tenantId: actor.tenantId, appType: actor.appType, branchId: actor.branchId };
    let cursor = '';
    for (;;) {
      const loans = await prisma.loan.findMany({
        where: { ...scope, id: { gt: cursor }, status: { in: ['active', 'npa'] }, deletedAt: null },
        orderBy: { id: 'asc' }, take: pageSize, select: { id: true },
      });
      for (const loan of loans) {
        try {
          const result = await recordLoanClassificationRun(actor, {
            loanId: loan.id, asOfDate: businessDate, daysPastDue: 0,
          }, { deriveCurrent: true });
          evidence.update(JSON.stringify(result)).update('\n');
          checked++;
        } catch (error) {
          const issue = { reference: loan.id, code: jobErrorCode(error instanceof Error ? error.message : '') };
          evidence.update(JSON.stringify(issue)).update('\n');
          if (issues.length < pageSize) issues.push(issue);
          failed++;
        }
      }
      if (loans.length < pageSize) break;
      cursor = loans[loans.length - 1].id;
    }
  }
  return { status: failed ? 'FAILED' : 'COMPLETED', evidenceHash: evidence.digest('hex'), counts: { checked, failed }, issues };
}

function jobErrorCode(message: string) {
  return /^NIDHI_[A-Z0-9_]+$/.test(message) ? message : 'NIDHI_SCHEDULED_JOB_FAILED';
}

export async function runBusinessDateScheduledJob(actor: NidhiPolicyActor, raw: z.input<typeof scheduledJobInput>) {
  const input = scheduledJobInput.parse(raw);
  const { jobName, businessDate } = input;
  if (businessDate > formatBusinessDate(new Date()) || (input.accountDecisions && jobName !== 'DAILY_ACCRUAL')) {
    throw new Error('NIDHI_SCHEDULED_JOB_INPUT_INVALID');
  }
  const scopeHash = createHash('sha256').update(JSON.stringify([actor.appType, actor.branchId])).digest('hex');
  const key = `nidhi_job:v2:${scopeHash}:${jobName}:${businessDate}`;
  const where = { tenantId_key: { tenantId: actor.tenantId, key } };
  const claim = await runNidhiLedgerTransaction(async (tx) => {
    await lockSandboxLedger(tx, actor, jobName === 'MATURITY_SCAN' ? 'evaluate' : 'check');
    const existing = await tx.appSetting.findUnique({ where });
    const previous = existing && JSON.parse(existing.value) as JobRun;
    if (previous?.status === 'COMPLETED') return { run: previous, replayed: true as const };
    if (previous?.status === 'RUNNING' && Date.parse(previous.startedAt) + jobLeaseMs > Date.now()) {
      throw new Error('NIDHI_SCHEDULED_JOB_ALREADY_RUNNING');
    }
    const run: JobRun = { runId: randomUUID(), startedAt: new Date().toISOString(), executedById: actor.userId, jobName, businessDate, status: 'RUNNING' };
    const value = JSON.stringify(run);
    await tx.appSetting.upsert({
      where, create: { tenantId: actor.tenantId, key, group: jobGroup, value }, update: { value },
    });
    return { run, replayed: false as const, value };
  });
  if (claim.replayed) return { ...claim.run, replayed: true };

  let result: JobResult;
  try {
    result = await processJob(actor, input);
  } catch (error) {
    const code = jobErrorCode(error instanceof Error ? error.message : '');
    result = {
      status: 'FAILED', evidenceHash: createHash('sha256').update(code).digest('hex'),
      counts: { failed: 1 }, issues: [{ reference: businessDate, code }],
    };
  }
  const run = { ...claim.run, ...result, executedAt: new Date().toISOString() };
  const saved = await prisma.appSetting.updateMany({
    where: { tenantId: actor.tenantId, key, group: jobGroup, value: claim.value },
    data: { value: JSON.stringify(run) },
  });
  if (saved.count !== 1) throw new Error('NIDHI_SCHEDULED_JOB_LEASE_LOST');
  return { ...run, replayed: false };
}
