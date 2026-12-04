import assert from 'node:assert/strict';
import { test } from 'node:test';
import prisma from '../../lib/db';
import { startOfBusinessDayUtc } from '../../lib/businessTime';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import {
  approveSandboxPolicyVersion,
  proposeSandboxPolicyVersion,
  recordSandboxPolicyDecision,
} from '../../lib/nidhi/policyStore';
import {
  nidhiPostingIntentRef,
  nidhiReversalIntentRef,
  reverseNidhiSandboxEventInTx,
  runNidhiLedgerTransaction,
} from '../../lib/accounting/nidhiLedger';
import { reconcileNidhiLedgerDay } from '../../lib/accounting/nidhiLedgerControls';
import { nidhiPostingMatrixHash } from '../../lib/accounting/nidhiPostingPlan';
import { postNidhiLoanFundingInTx, quoteNidhiSecuredLoanFromServer } from '../../lib/nidhi/lending';
import { postNidhiLoanRepaymentInTx, quoteNidhiCollectionFromServer } from '../../lib/nidhi/collections';
import { postNidhiCashHandoverInTx } from '../../lib/nidhi/teller';
import { evaluateNidhiApprovalFromServer } from '../../lib/nidhi/approvals';
import { buildNidhiComplianceSnapshotFromServer } from '../../lib/nidhi/reports';

test('Developer 2 Gates E, F, H against MySQL sandbox: scope, auth, ledger, duplicates, reversal & reconciliation', async (t) => {
  const edition = getNidhiEdition();
  assert.ok(edition);
  t.after(() => prisma.$disconnect());
  assert.equal(await prisma.tenant.count(), 0, 'The sandbox must be empty before seeding.');

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  await prisma.tenant.create({ data: { id: tenantId, name: 'Nidhi Dev2 Sandbox', slug: 'nidhi-dev2' } });
  await prisma.tenantSubscription.create({
    data: { tenantId, enabledModules: '["microlending"]', premiumAccountingEnabled: true },
  });

  const checker = await prisma.user.create({
    data: { tenantId, appType, role: 'superadmin', name: 'Checker', username: 'dev2-checker', phone: '0000000401' },
  });
  const [north, south] = await Promise.all(
    ['North', 'South'].map((name) =>
      prisma.branch.create({
        data: { tenantId, name, superadminId: checker.id, enabledModules: '["microlending"]' },
      }),
    ),
  );
  const maker = await prisma.user.create({
    data: {
      tenantId,
      appType,
      branchId: north.id,
      role: 'admin',
      name: 'Maker',
      username: 'dev2-maker',
      phone: '0000000402',
    },
  });

  const scope = { tenantId, appType, branchId: north.id };
  const makerActor = { ...scope, role: maker.role, userId: maker.id };
  const checkerActor = { ...scope, role: checker.role, userId: checker.id };
  process.env.NIDHI_POLICY_MAKER_ID = maker.id;
  process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

  const date = startOfBusinessDayUtc();
  const day = date.toISOString().slice(0, 10);
  const periodKey = day.slice(0, 7);
  await prisma.accountingPeriod.create({
    data: {
      tenantId,
      appType,
      periodKey,
      periodFrom: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)),
      periodTo: new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)),
      fiscalYear: 'synthetic',
    },
  });

  const accounts = {
    bank_account: 'd2-bank',
    branch_cash: 'd2-branch-cash',
    agent_cash: 'd2-agent-cash',
    loan_receivable: 'd2-loan-rec',
    loan_interest_receivable: 'd2-loan-int',
  } as const;
  const chart = new Map<string, string>();
  for (const code of Object.values(accounts)) {
    const acc = await prisma.account.create({
      data: { tenantId, code, name: code, classType: 'asset', normalSide: 'debit' },
    });
    chart.set(code, acc.id);
  }
  const matrix = { version: 'd2-v1', accounts };
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = nidhiPostingMatrixHash(matrix);

  // Approved policy version with server lending & compliance parameters
  const version = await proposeSandboxPolicyVersion(makerActor, {
    versionCode: 'D2-POL-V1',
    legalEntityRef: 'NidhiCore Ltd',
    legalRegime: 'NIDHI_RULES_2014',
    sourceRegister: {
      memberExposureCap: '200000.00',
      highestDepositRatePct: 8.0,
      allowFieldDepositCollection: false,
      signedPaidUpEquity: '2000000.00',
      signedNetOwnedFunds: '2500000.00',
      signedDepositsOutstanding: '10000000.00',
      signedUnencumberedReserve: '1200000.00',
      signedCaInputsPresent: true,
    },
    evidenceHash: 'a'.repeat(64),
    appliesFrom: new Date(Date.now() - 86_400_000),
    appliesUntil: new Date(Date.now() + 30 * 86_400_000),
  });
  await approveSandboxPolicyVersion(checkerActor, version.id, 'b'.repeat(64));

  // Member + Loan + Gold Collateral in North branch
  const member = await prisma.customer.create({
    data: {
      tenantId,
      appType,
      branchId: north.id,
      customerCode: 'MEM-001',
      name: 'Verified Member',
      phone: '9999990001',
      status: 'active',
      kycStatus: 'verified',
    },
  });
  const loan = await prisma.loan.create({
    data: {
      tenantId,
      appType,
      branchId: north.id,
      customerId: member.id,
      loanCode: 'NL-D2-001',
      principal: '80000.00',
      interestRate: '14.75',
      interestType: 'reducing',
      tenure: 10,
      status: 'active',
    },
  });
  const gold = await prisma.goldLoanCollateral.create({
    data: {
      tenantId,
      branchId: north.id,
      loanId: loan.id,
      customerId: member.id,
      grossWeightGrams: '30.000',
      netWeightGrams: '28.000',
      purityKarat: '22K',
      assessedValue: '150000.00',
      valuationDate: date,
    },
  });

  // 1. Scope isolation: South branch cannot quote North customer
  await assert.rejects(
    () =>
      quoteNidhiSecuredLoanFromServer(
        { tenantId, appType, branchId: south.id },
        {
          customerId: member.id,
          collateralClass: 'GOLD',
          collateralId: gold.id,
          requestedPrincipal: '80000.00',
          tenureMonths: 10,
          annualRatePct: 14.75,
        },
      ),
    /NIDHI_CUSTOMER_NOT_FOUND_IN_SCOPE/,
  );

  // 2. Server-authoritative loan quote succeeds for North branch
  const loanQuote = await quoteNidhiSecuredLoanFromServer(scope, {
    customerId: member.id,
    collateralClass: 'GOLD',
    collateralId: gold.id,
    requestedPrincipal: '80000.00',
    tenureMonths: 10,
    annualRatePct: 14.75,
  });
  assert.equal(loanQuote.executionAllowed, false);
  assert.equal(loanQuote.policyVersionCode, 'D2-POL-V1');

  // 3. Collection quote: unverified UPI rejected; verified BankStatementLine accepted; cheque -> pendingClearingAmount
  await assert.rejects(
    () =>
      quoteNidhiCollectionFromServer(
        { ...scope, userId: maker.id },
        {
          customerId: member.id,
          requestId: 'col-upi-fake',
          collectionDate: day,
          paymentMode: 'verified_upi',
          upiReference: 'FAKE-UTR-1',
          allocations: [{ targetType: 'loan', targetId: loan.id, amount: '1229.17' }],
        },
      ),
    /NIDHI_UNVERIFIED_UPI_PROHIBITED/,
  );

  const bankAcct = await prisma.bankAccount.create({
    data: { tenantId, appType, accountName: 'Nidhi Bank', bankName: 'SBI', accountNumber: '123456', ifscCode: 'SBIN0001' },
  });
  const stmt = await prisma.bankStatement.create({
    data: {
      bankAccountId: bankAcct.id,
      fileName: 'stmt.csv',
      fileFormat: 'csv',
      statementFrom: date,
      statementTo: date,
      openingBalance: '0.00',
      closingBalance: '80000.00',
      importedById: maker.id,
    },
  });
  const fundingBankLine = await prisma.bankStatementLine.create({
    data: {
      statementId: stmt.id,
      postingDate: date,
      description: 'Loan disbursement',
      reference: 'fund-nl-001',
      debit: '80000.00',
      credit: '0.00',
      status: 'unmatched',
    },
  });
  await prisma.bankStatementLine.create({
    data: {
      statementId: stmt.id,
      postingDate: date,
      description: 'Verified UPI receipt',
      reference: 'REAL-UTR-1',
      debit: '0.00',
      credit: '1229.17',
      status: 'unmatched',
    },
  });

  const upiQuote = await quoteNidhiCollectionFromServer(
    { ...scope, userId: maker.id },
    {
      customerId: member.id,
      requestId: 'col-upi-real',
      collectionDate: day,
      paymentMode: 'verified_upi',
      upiReference: 'REAL-UTR-1',
      allocations: [{ targetType: 'loan', targetId: loan.id, amount: '1229.17' }],
    },
  );
  assert.equal(upiQuote.verifiedDigitalAmount, '1229.17');
  assert.equal(upiQuote.pendingClearingAmount, '0.00');

  const chqQuote = await quoteNidhiCollectionFromServer(
    { ...scope, userId: maker.id },
    {
      customerId: member.id,
      requestId: 'col-chq-1',
      collectionDate: day,
      paymentMode: 'cheque',
      allocations: [{ targetType: 'loan', targetId: loan.id, amount: '5000.00' }],
    },
  );
  assert.equal(chqQuote.verifiedDigitalAmount, '0.00');
  assert.equal(chqQuote.pendingClearingAmount, '5000.00');

  // 4. Server-authoritative ApprovalRequest: self-approval blocked, checker approved
  const aprReq = await prisma.approvalRequest.create({
    data: {
      tenantId,
      appType,
      requestType: 'loan_sanction',
      entityType: 'loan',
      entityId: loan.id,
      requestedById: maker.id,
      requestedChanges: JSON.stringify({ loanId: loan.id, principal: '80000.00' }),
    },
  });
  await assert.rejects(
    () => evaluateNidhiApprovalFromServer({ ...scope, userId: maker.id }, { approvalRequestId: aprReq.id, action: 'APPROVE' }),
    /NIDHI_SELF_APPROVAL_PROHIBITED/,
  );
  const aprOk = await evaluateNidhiApprovalFromServer(
    { ...scope, userId: checker.id },
    { approvalRequestId: aprReq.id, action: 'APPROVE' },
  );
  assert.equal(aprOk.nextStatus, 'APPROVED');

  // 5. Atomic Ledger posting (loan_funded + loan_repaid + cash_handover), duplicate conflict, reversal & reconciliation
  const makeDecision = async (subjectRef: string, command: string, intentRef: string) => {
    const facts = {
      ref: subjectRef,
      policyVersionId: version.id,
      observedAt: new Date(Date.now() - 1000).toISOString(),
      validUntil: new Date(Date.now() + 3600_000).toISOString(),
      existingObligation: false,
      rules: { [command]: 'PASS' as const },
    };
    return recordSandboxPolicyDecision(makerActor, {
      subjectRef,
      decisionRef: intentRef,
      command,
      evaluation: { status: 'ALLOW', executionAllowed: false, policyVersionId: version.id, rules: [command], facts },
      evaluatedAt: new Date(),
    });
  };

  const fundIntent = nidhiPostingIntentRef(checkerActor, matrix, {
    sourceRef: 'fund-nl-001',
    sequence: 1,
    businessDate: day,
    kind: 'loan_funded',
    subjectRef: 'loan-nl-d2-001',
    components: { principal: '80000.00' },
  });
  const fundDec = await makeDecision('loan-nl-d2-001', 'fundSecuredLoan', fundIntent);

  const funded = await runNidhiLedgerTransaction((tx) =>
    postNidhiLoanFundingInTx(tx, checkerActor, matrix, {
      sourceRef: 'fund-nl-001',
      sequence: 1,
      businessDate: day,
      decisionId: fundDec.id,
      settlementLineId: fundingBankLine.id,
      loanId: 'loan-nl-d2-001',
      principal: '80000.00',
    }),
  );
  assert.equal(funded.replayed, false);

  // Duplicate with conflicting amount fails closed
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        postNidhiLoanFundingInTx(tx, checkerActor, matrix, {
          sourceRef: 'fund-nl-001',
          sequence: 1,
          businessDate: day,
          decisionId: fundDec.id,
          settlementLineId: fundingBankLine.id,
          loanId: 'loan-nl-d2-001',
          principal: '81000.00',
        }),
      ),
    /NIDHI_LEDGER_SOURCE_CONFLICT/,
  );

  // Loan repayment + cash handover
  const repayIntent = nidhiPostingIntentRef(checkerActor, matrix, {
    sourceRef: 'rep-nl-001',
    sequence: 1,
    businessDate: day,
    kind: 'loan_repaid',
    subjectRef: 'loan-nl-d2-001',
    components: { principal: '1000.00', interest: '229.17' },
  });
  const repayDec = await makeDecision('loan-nl-d2-001', 'repayLoan', repayIntent);
  await runNidhiLedgerTransaction((tx) =>
    postNidhiLoanRepaymentInTx(tx, checkerActor, matrix, {
      sourceRef: 'rep-nl-001',
      sequence: 1,
      businessDate: day,
      decisionId: repayDec.id,
      loanId: 'loan-nl-d2-001',
      principal: '1000.00',
      interest: '229.17',
    }),
  );

  const hoIntent = nidhiPostingIntentRef(checkerActor, matrix, {
    sourceRef: 'ho-001',
    sequence: 1,
    businessDate: day,
    kind: 'cash_handover',
    subjectRef: 'agent-001',
    components: { amount: '500.00' },
  });
  const hoDec = await makeDecision('agent-001', 'transferBranchCash', hoIntent);
  const handover = await runNidhiLedgerTransaction((tx) =>
    postNidhiCashHandoverInTx(tx, checkerActor, matrix, {
      sourceRef: 'ho-001',
      sequence: 1,
      businessDate: day,
      decisionId: hoDec.id,
      agentId: 'agent-001',
      amount: '500.00',
    }),
  );

  // Reversal of cash handover
  const revIntent = nidhiReversalIntentRef(checkerActor, {
    sourceRef: 'rev-ho-001',
    sequence: 1,
    businessDate: day,
    originalId: handover.event.id,
  });
  const revDec = await makeDecision('agent-001', 'correctFinancialEvent', revIntent);
  const reversed = await runNidhiLedgerTransaction((tx) =>
    reverseNidhiSandboxEventInTx(tx, checkerActor, {
      sourceRef: 'rev-ho-001',
      sequence: 1,
      businessDate: day,
      decisionId: revDec.id,
      originalId: handover.event.id,
    }),
  );
  assert.equal(reversed.replayed, false);

  // Reconciliation check against independent book snapshots
  const rec = await reconcileNidhiLedgerDay(checkerActor, day, [
    { accountId: chart.get('d2-loan-rec')!, reference: 'loan-book', netDebit: '79000.00' },
    { accountId: chart.get('d2-loan-int')!, reference: 'int-book', netDebit: '-229.17' },
    { accountId: chart.get('d2-branch-cash')!, reference: 'cash-book', netDebit: '1229.17' },
    { accountId: chart.get('d2-agent-cash')!, reference: 'agent-book', netDebit: '0.00' },
    { accountId: chart.get('d2-bank')!, reference: 'bank-book', netDebit: '-80000.00' },
  ]);
  assert.equal(rec.held, false);

  // Compliance snapshot reflects server state (no fake green)
  const compliance = await buildNidhiComplianceSnapshotFromServer(scope, day);
  assert.equal(compliance.overallStatus, 'REVIEW_REQUIRED');
});
