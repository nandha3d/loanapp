import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/apiClient';
import prisma from '../../lib/db';
import { startOfBusinessDayUtc } from '../../lib/businessTime';
import {
  buildSandboxLedgerMatrixSummary,
  ensureNidhiSandboxCoaAndPeriodInTx,
} from '../../lib/nidhi/activation';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import {
  approveLoanClassificationOverride,
  approveOtsSettlement,
  createTrackedReportExport,
  listRecoveryAndExportData,
  logRecoveryFollowUp,
  proposeOtsSettlement,
  recordLoanClassificationRun,
  runIdempotentProvisioningBatch,
} from '../../lib/nidhi/recoveryLifecycle';

test('WP21 REC & RPT migrated MySQL suite: classification, provisioning batch, follow-up, OTS & tracked exports', async (t) => {
  const edition = getNidhiEdition();
  assert.ok(edition);
  t.after(() => prisma.$disconnect());
  assert.equal(await prisma.tenant.count(), 0, 'The sandbox must be empty before seeding.');

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  await prisma.tenant.create({ data: { id: tenantId, name: 'WP21 Nidhi Co', slug: 'wp21-nidhi' } });
  await prisma.tenantSubscription.create({
    data: { tenantId, enabledModules: '["microlending"]', premiumAccountingEnabled: true },
  });
  const checker = await prisma.user.create({
    data: { tenantId, appType, role: 'superadmin', name: 'WP21 Checker', username: 'wp21-checker', phone: '0000001101' },
  });
  const branchA = await prisma.branch.create({
    data: { tenantId, name: 'Branch A', code: 'BR-A', superadminId: checker.id, enabledModules: '["microlending"]' },
  });
  const scope = { tenantId, appType, branchId: branchA.id };
  const maker = await prisma.user.create({
    data: { ...scope, role: 'admin', name: 'WP21 Maker', username: 'wp21-maker', phone: '0000001102' },
  });
  const makerActor = { ...scope, role: maker.role, userId: maker.id };
  const checkerActor = { ...scope, role: checker.role, userId: checker.id };
  process.env.NIDHI_POLICY_MAKER_ID = maker.id;
  process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

  const today = startOfBusinessDayUtc();
  const todayIso = today.toISOString().slice(0, 10);
  await prisma.$transaction((tx) => ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType, today));
  const { sha256 } = buildSandboxLedgerMatrixSummary();
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = sha256;

  const customer = await prisma.customer.create({
    data: {
      ...scope,
      customerCode: 'CUST-WP21-1',
      name: 'WP21 Member',
      phone: '9999900021',
      address: 'Chennai',
      status: 'active',
    },
  });
  const loan = await prisma.loan.create({
    data: {
      ...scope,
      loanCode: 'LON-WP21-001',
      customerId: customer.id,
      principal: 80000,
      deduction: 0,
      disbursed: 80000,
      totalPayable: 80000,
      outstandingPrincipal: 80000,
      frequency: 'monthly',
      tenure: 12,
      totalInstalments: 12,
      perInstalment: 7200,
      totalCollected: 0,
      penaltyRate: 0,
      startDate: today,
      status: 'overdue',
      createdById: maker.id,
    },
  });

  await t.test('REC-001..005 & RPT-005: asset classification override, idempotent provisioning, follow-up, OTS & export scoping', async () => {
    const cls = await recordLoanClassificationRun(makerActor, {
      loanId: loan.id,
      asOfDate: todayIso,
      daysPastDue: 110,
      overrideClass: 'DOUBTFUL_1',
      overrideReason: 'Collateral dispute requires conservative downgrade',
      evidenceHash: 'a'.repeat(64),
    });
    assert.equal(cls.computedClass, 'SUB_STANDARD');
    assert.equal(cls.effectiveClass, 'SUB_STANDARD');
    assert.equal(cls.overrideRequested, true);

    const pendingOverride = await prisma.accountingApproval.findFirstOrThrow({
      where: { tenantId, entityType: 'nidhi_asset_class_override', status: 'pending' },
    });
    await assert.rejects(
      () => approveLoanClassificationOverride(makerActor, pendingOverride.id),
      /NIDHI_POLICY_AUTHORITY_DENIED/,
    );
    const approvedCls = await approveLoanClassificationOverride(checkerActor, pendingOverride.id);
    assert.equal(approvedCls.effectiveClass, 'DOUBTFUL_1');

    const prov1 = await runIdempotentProvisioningBatch(checkerActor, {
      batchRef: 'PROV-2026-12',
      businessDate: todayIso,
      entries: [
        {
          loanId: loan.id,
          outstandingPrincipal: '80000.00',
          provisionRatePct: '20.00',
          previousProvision: '320.00',
        },
      ],
    });
    assert.equal(prov1.replayed, false);
    assert.equal(prov1.batch.totalTargetProvision, '16000.00');
    assert.equal(prov1.batch.totalDelta, '15680.00');

    const provReplay = await runIdempotentProvisioningBatch(checkerActor, {
      batchRef: 'PROV-2026-12',
      businessDate: todayIso,
      entries: [
        {
          loanId: loan.id,
          outstandingPrincipal: '80000.00',
          provisionRatePct: '20.00',
          previousProvision: '320.00',
        },
      ],
    });
    assert.equal(provReplay.replayed, true);

    const fu = await logRecoveryFollowUp(makerActor, {
      caseId: 'CASE-WP21-01',
      loanId: loan.id,
      templateCode: 'OVERDUE_NOTICE_15D',
      contactedAt: todayIso,
      outcome: 'DISPUTE_RAISED',
      notes: 'Member contested penalty schedule',
    });
    assert.equal(fu.disputeFrozen, true);

    const otsApp = await proposeOtsSettlement(makerActor, {
      loanId: loan.id,
      settlementType: 'OTS',
      approvedSettlementAmount: '72000.00',
      waiverAmount: '8000.00',
      reason: 'Committee approved one-time settlement',
      evidenceHash: 'b'.repeat(64),
    });
    const otsDone = await approveOtsSettlement(checkerActor, otsApp.id);
    assert.equal(otsDone.status, 'closed');

    await assert.rejects(
      () =>
        createTrackedReportExport(makerActor, {
          reportType: 'AGED_ARREARS',
          asOfDate: todayIso,
          branchId: 'unauthorized_branch',
          maskSensitiveFields: true,
        }),
      /NIDHI_SCOPE_DENIED/,
    );

    const job = await createTrackedReportExport(makerActor, {
      reportType: 'AGED_ARREARS',
      asOfDate: todayIso,
      branchId: branchA.id,
      maskSensitiveFields: true,
    });
    assert.equal(job.maskedSensitiveFields, true);
    assert.equal(job.checksum.length, 64);

    const listed = await listRecoveryAndExportData(tenantId);
    assert.equal(listed.classifications.length, 1);
    assert.equal(listed.provisionBatches.length, 1);
    assert.equal(listed.followUps.length, 1);
    assert.equal(listed.trackedExports.length, 1);
  });
});
