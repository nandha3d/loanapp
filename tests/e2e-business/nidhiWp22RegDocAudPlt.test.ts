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
  approveDocumentTemplate,
  createGrievanceCase,
  evaluateAccessReviewAndBundle,
  evaluatePrivacyDeletionRequest,
  logComplianceException,
  openSecurityIncident,
  proposeDocumentTemplate,
  recordBackupRestoreDrill,
  recordStatutoryFilingSrn,
  registerScopedEvidenceArtifact,
  resolveComplianceException,
  runBusinessDateScheduledJob,
  runOpeningBalanceDryRunImport,
  setCompanyOperatingStatus,
} from '../../lib/nidhi/regulatoryGovernanceOps';

test('WP22 REG, DOC, AUD & PLT migrated MySQL suite: regulatory filings, templates, grievances, privacy hold, jobs, backup drill & opening dry-run', async (t) => {
  const edition = getNidhiEdition();
  assert.ok(edition);
  t.after(() => prisma.$disconnect());
  assert.equal(await prisma.tenant.count(), 0, 'The sandbox must be empty before seeding.');

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  await prisma.tenant.create({ data: { id: tenantId, name: 'WP22 Nidhi Co', slug: 'wp22-nidhi' } });
  await prisma.tenantSubscription.create({
    data: { tenantId, enabledModules: '["microlending"]', premiumAccountingEnabled: true },
  });
  const checker = await prisma.user.create({
    data: { tenantId, appType, role: 'superadmin', name: 'WP22 Checker', username: 'wp22-checker', phone: '0000001201' },
  });
  const branchA = await prisma.branch.create({
    data: { tenantId, name: 'Branch A', code: 'BR-A', superadminId: checker.id, enabledModules: '["microlending"]' },
  });
  const scope = { tenantId, appType, branchId: branchA.id };
  const maker = await prisma.user.create({
    data: { ...scope, role: 'admin', name: 'WP22 Maker', username: 'wp22-maker', phone: '0000001202' },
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

  await t.test('REG-002/006/007 & DOC-002/003/005: operating status, SRN, critical exception resolution, templates & grievances', async () => {
    const status = await setCompanyOperatingStatus(checkerActor, {
      operatingStatus: 'REFUSED',
      effectiveDate: todayIso,
      evidenceHash: 'a'.repeat(64),
      notes: 'MCA order places company in servicing-only mode',
    });
    assert.equal(status.servicingOnly, true);

    const filing = await recordStatutoryFilingSrn(checkerActor, {
      formCode: 'NDH-3',
      periodRef: '2026-H1',
      dueDate: todayIso,
      srnNumber: 'SRN-2026-9901',
      filedDate: todayIso,
      evidenceHash: 'b'.repeat(64),
    });
    assert.equal(filing.srnNumber, 'SRN-2026-9901');

    const exc = await logComplianceException(makerActor, {
      exceptionCode: 'EXC-REG-22',
      severity: 'CRITICAL',
      ownerUserId: checker.id,
      dueDate: todayIso,
      description: 'Rule 14 reserve shortfall flagged during audit',
    });
    assert.equal(exc.blocksNewRegulatedActions, true);

    await assert.rejects(
      () =>
        resolveComplianceException(makerActor, {
          exceptionCode: 'EXC-REG-22',
          evidenceHash: 'c'.repeat(64),
          resolutionNote: 'Self-resolution blocked',
        }),
      /NIDHI_POLICY_AUTHORITY_DENIED/,
    );
    const resolved = await resolveComplianceException(checkerActor, {
      exceptionCode: 'EXC-REG-22',
      evidenceHash: 'c'.repeat(64),
      resolutionNote: 'Unencumbered FD topped up to cover shortfall',
    });
    assert.equal(resolved.status, 'RESOLVED');

    const tpl = await proposeDocumentTemplate(makerActor, {
      templateCode: 'RECEIPT_V1',
      version: 1,
      channel: 'PDF_RECEIPT',
      locale: 'en',
      bodyTemplate: 'Receipt {{receiptRef}} Amount {{amount}}',
      disclosuresIncluded: true,
    });
    assert.equal(tpl.status, 'PENDING_APPROVAL');
    const approvedTpl = await approveDocumentTemplate(checkerActor, { templateCode: 'RECEIPT_V1', version: 1 });
    assert.equal(approvedTpl.status, 'APPROVED');

    const ev = await registerScopedEvidenceArtifact(makerActor, {
      artifactRef: 'KYC-WP22-01',
      mimeType: 'application/pdf',
      sizeBytes: 124000,
      checksumSha256: 'd'.repeat(64),
      legalHold: false,
    });
    assert.equal(ev.artifactRef, 'KYC-WP22-01');

    const customer = await prisma.customer.create({
      data: {
        ...scope,
        customerCode: 'CUST-WP22-1',
        name: 'WP22 Member',
        phone: '9999900022',
        address: 'Chennai',
        status: 'active',
      },
    });
    const grv = await createGrievanceCase(makerActor, {
      ticketRef: 'GRV-WP22-01',
      customerId: customer.id,
      category: 'CALCULATION_DISPUTE',
      description: 'Member requested interest breakdown trace',
    });
    assert.equal(grv.status, 'OPEN');

    await prisma.loan.create({
      data: {
        ...scope,
        loanCode: 'LON-WP22-01',
        customerId: customer.id,
        principal: 10000,
        deduction: 0,
        disbursed: 10000,
        totalPayable: 10000,
        outstandingPrincipal: 10000,
        frequency: 'monthly',
        tenure: 6,
        totalInstalments: 6,
        perInstalment: 1800,
        totalCollected: 0,
        penaltyRate: 0,
        startDate: today,
        status: 'active',
        createdById: maker.id,
      },
    });
    await assert.rejects(
      () => evaluatePrivacyDeletionRequest(checkerActor, customer.id),
      /NIDHI_RETENTION_HOLD_ACTIVE/,
    );
  });

  await t.test('AUD-002/004/005 & PLT-004/005/007: incident, audit bundle, idempotent job, backup drill & opening dry-run', async () => {
    const inc = await openSecurityIncident(checkerActor, {
      incidentRef: 'INC-WP22-01',
      severity: 'SEV2',
      ownerUserId: checker.id,
      summary: 'Repeated failed staff login attempts from external IP',
      containmentAction: 'Rate limiter blocked offending IP range',
    });
    assert.equal(inc.status, 'CONTAINED');

    const bundle = await evaluateAccessReviewAndBundle(checkerActor);
    assert.ok(bundle.usersReviewed >= 2);
    assert.equal(bundle.manifestHash.length, 64);

    const job1 = await runBusinessDateScheduledJob(checkerActor, {
      jobName: 'DAILY_ACCRUAL',
      businessDate: todayIso,
    });
    const job2 = await runBusinessDateScheduledJob(checkerActor, {
      jobName: 'DAILY_ACCRUAL',
      businessDate: todayIso,
    });
    assert.equal(job1.replayed, false);
    assert.equal(job2.replayed, true);
    assert.equal(job1.status, 'COMPLETED');
    assert.ok('counts' in job1);
    assert.equal(job1.counts.checked, 0);
    assert.equal(job1.evidenceHash.length, 64);
    const maturityInput = { jobName: 'MATURITY_SCAN', businessDate: todayIso } as const;
    const maturities = await Promise.allSettled([
      runBusinessDateScheduledJob(makerActor, maturityInput),
      runBusinessDateScheduledJob(makerActor, maturityInput),
    ]);
    const completed = maturities.flatMap((entry) => entry.status === 'fulfilled' ? [entry.value] : []);
    assert.equal(completed.filter((run) => !run.replayed && run.status === 'COMPLETED').length, 1);
    for (const result of maturities) {
      if (result.status === 'rejected') assert.match(String(result.reason), /NIDHI_SCHEDULED_JOB_ALREADY_RUNNING/);
    }
    assert.equal((await runBusinessDateScheduledJob(makerActor, maturityInput)).replayed, true);

    const customer = await prisma.customer.create({
      data: { ...scope, name: 'Scheduled classification fixture', phone: '9999901220', address: 'Chennai', customerCode: 'WP25-REC-1' },
    });
    const priorDue = new Date(today.getTime() - 95 * 86_400_000);
    const loan = await prisma.loan.create({
      data: {
        ...scope, customerId: customer.id, loanCode: 'WP25-JOB-1', startDate: priorDue,
        principal: '100.00', deduction: '0.00', disbursed: '100.00', frequency: 'monthly',
        tenure: 1, perInstalment: '100.00', penaltyRate: '0.00', totalInstalments: 1,
        instalments: { create: { instalmentNo: 1, dueDate: priorDue, dueAmount: '100.00', receivedAmount: '5.00' } },
      },
    });
    const classified = await runBusinessDateScheduledJob(checkerActor, { jobName: 'NPA_CLASSIFY', businessDate: todayIso });
    assert.equal(classified.status, 'COMPLETED');
    assert.ok('counts' in classified);
    assert.equal(classified.counts.checked, 2);
    const classifiedLoan = await prisma.loan.findFirstOrThrow({ where: { ...scope, id: loan.id } });
    assert.equal(classifiedLoan.npaDaysOverdue, 95);
    assert.equal(classifiedLoan.npaStatus, 'SUB_STANDARD');

    const drill = await recordBackupRestoreDrill(checkerActor, {
      drillRef: 'DRILL-2026-12',
      rpoMinutes: 5,
      rtoMinutes: 15,
      ledgerChecksum: 'e'.repeat(64),
    });
    assert.equal(drill.rpoMinutes, 5);
    assert.equal(drill.status, 'REPORTED_UNVERIFIED');

    const dryRun = await runOpeningBalanceDryRunImport(makerActor, [
      { accountCode: '1010', debit: '50000.00', credit: '0.00' },
      { accountCode: '3010', debit: '0.00', credit: '50000.00' },
    ]);
    assert.equal(dryRun.balanced, true);
  });
});
