import assert from 'node:assert/strict';
import { test } from 'node:test';
import prisma from '../../lib/db';
import { startOfBusinessDayUtc } from '../../lib/businessTime';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import type { NidhiCommand } from '../../lib/nidhi/policy';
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
import { calculateDepositPreview, depositQuoteHash } from '../../lib/nidhi/deposits/calculation';
import { depositTerms } from '../../lib/nidhi/deposits/terms';
import {
  approveNidhiLendingPolicyTerms,
  buildNidhiLoanClosureIntent,
  buildNidhiLoanFundingApprovalIntent,
  buildNidhiLoanSanctionIntent,
  fundNidhiSecuredLoanInTx,
  postNidhiLoanFundingInTx,
  proposeNidhiLendingPolicyTerms,
  quoteNidhiSecuredLoanFromServer,
  registerNidhiDepositJointHoldersInTx,
  sanctionNidhiSecuredLoanInTx,
  settleNidhiSecuredLoanInTx,
} from '../../lib/nidhi/lending';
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
    legalEntityRef: 'nidhicore-synthetic',
    legalRegime: 'NIDHI_RULES_2014',
    sourceRegister: Array.from({ length: 13 }, (_, i) => ({ ruleId: `N${String(i + 1).padStart(2, '0')}`, url: 'https://example.invalid/synthetic', section: 'Synthetic rule evidence' })),
    evidenceHash: 'a'.repeat(64),
    appliesFrom: new Date(Date.now() - 86_400_000),
    appliesUntil: new Date(Date.now() + 30 * 86_400_000),
  });
  await approveSandboxPolicyVersion(checkerActor, version.id, 'b'.repeat(64));
  await assert.rejects(
    prisma.nidhiPolicyVersion.update({ where: { id: version.id }, data: { evidenceHash: 'c'.repeat(64) } }),
    /IMMUTABLE_NIDHI_POLICY_VERSION/,
  );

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
      kycVerifiedAt: date,
      kycVerifiedById: checker.id,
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
      deduction: '0.00', disbursed: '80000.00', frequency: 'monthly', startDate: date,
      perInstalment: '8000.00', penaltyRate: '0.00', totalInstalments: 10,
      tenure: 10, status: 'active',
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
        { ...checkerActor, branchId: south.id },
        {
          customerId: member.id,
          collateralClass: 'GOLD',
          collateralId: gold.id,
          requestedPrincipal: '80000.00',
          tenureMonths: 10,
          annualRatePct: 14.75,
        },
      ),
    /NIDHI_APPROVED_MEMBER_REQUIRED/,
  );

  // A source register and KYC are not membership or signed lending facts.
  await assert.rejects(quoteNidhiSecuredLoanFromServer(checkerActor, {
    customerId: member.id, collateralClass: 'GOLD', collateralId: gold.id,
    requestedPrincipal: '80000.00', tenureMonths: 10, annualRatePct: 14.75,
  }), /NIDHI_APPROVED_MEMBER_REQUIRED/);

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
    data: { ...scope, name: 'Nidhi Bank', bankName: 'Synthetic bank', accountNo: '123456', ledgerAccountId: chart.get(accounts.bank_account)!, openingAsOf: date },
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
  await assert.rejects(quoteNidhiCollectionFromServer({ ...scope, userId: maker.id }, {
    customerId: member.id, requestId: 'mismatch', collectionDate: day, paymentMode: 'verified_upi', upiReference: 'REAL-UTR-1',
    allocations: [{ targetType: 'loan', targetId: loan.id, amount: '1229.18' }],
  }), /NIDHI_UNVERIFIED_UPI_PROHIBITED/);
  await assert.rejects(quoteNidhiCollectionFromServer({ ...scope, userId: maker.id }, {
    customerId: member.id, requestId: 'unsupported', collectionDate: day, paymentMode: 'cash',
    allocations: [{ targetType: 'rd_installment', targetId: 'fake-rd', amount: '100.00' }],
  }), /NIDHI_COLLECTION_TARGET_NOT_IMPLEMENTED/);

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
  assert.equal(aprOk.executionAllowed, false);
  assert.equal(aprOk.intentBound, false);
  await assert.rejects(evaluateNidhiApprovalFromServer({ ...scope, branchId: south.id, userId: checker.id }, { approvalRequestId: aprReq.id, action: 'APPROVE' }), /NIDHI_APPROVAL_REQUEST_NOT_FOUND/);

  // 5. Atomic Ledger posting (loan_funded + loan_repaid + cash_handover), duplicate conflict, reversal & reconciliation
  const makeDecision = async (subjectRef: string, command: NidhiCommand, intentRef: string) => {
    return recordSandboxPolicyDecision(makerActor, {
      subjectRef, decisionRef: intentRef, command,
      facts: { tenantId, appType, branchId: scope.branchId, subjectId: subjectRef, command,
        ref: subjectRef, policyVersionId: version.id,
        observedAt: new Date(Date.now() - 1000), validUntil: new Date(Date.now() + 3600_000),
        existingObligation: true,
        rules: Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`N${String(i+1).padStart(2, '0')}`, 'PASS' as const])),
      },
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
  assert.equal(compliance.dataAvailable, false);

  // B1 Findings 1-3: Authoritative lending terms, joint-holder check, bound intents, and consistent closure/release
  const goldTerms = await proposeNidhiLendingPolicyTerms(makerActor, {
    policyVersionId: version.id,
    collateralClass: 'GOLD',
    maxLtvPct: '80.00',
    maxTenureMonths: 12,
    maxRateSpreadPct: '7.50',
    memberExposureCap: '500000.00',
    maxValuationAgeDays: 30,
    evidenceHash: 'd'.repeat(64),
  });
  await assert.rejects(
    () => approveNidhiLendingPolicyTerms(makerActor, goldTerms.id, 'd'.repeat(64)),
    /NIDHI_POLICY_(CHECKER_REQUIRED|AUTHORITY_DENIED)/,
  );
  await approveNidhiLendingPolicyTerms(checkerActor, goldTerms.id, 'd'.repeat(64));
  await assert.rejects(
    () => prisma.nidhiLendingPolicyTerms.update({ where: { id: goldTerms.id }, data: { maxTenureMonths: 24 } }),
    /IMMUTABLE_NIDHI_LENDING_POLICY_TERMS/,
  );

  const fdTerms = await proposeNidhiLendingPolicyTerms(makerActor, {
    policyVersionId: version.id,
    collateralClass: 'FD_LIEN',
    maxLtvPct: '90.00',
    maxTenureMonths: 24,
    maxRateSpreadPct: '7.50',
    memberExposureCap: '500000.00',
    maxValuationAgeDays: 30,
    evidenceHash: 'e'.repeat(64),
  });
  await approveNidhiLendingPolicyTerms(checkerActor, fdTerms.id, 'e'.repeat(64));

  const memberProfile = await prisma.nidhiMemberProfile.create({
    data: {
      ...scope,
      customerId: member.id,
      memberNumber: 'NM-D2-001',
      membershipStatus: 'approved',
      dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
      evidenceHash: 'a'.repeat(64),
      joinedAt: date,
      makerId: maker.id,
      checkerId: checker.id,
    },
  });
  const secondCust = await prisma.customer.create({
    data: {
      tenantId,
      appType,
      branchId: north.id,
      customerCode: 'MEM-002',
      name: 'Second Holder',
      phone: '9999990002',
      status: 'active',
      kycStatus: 'verified',
      kycVerifiedAt: date,
      kycVerifiedById: checker.id,
    },
  });
  const secondProfile = await prisma.nidhiMemberProfile.create({
    data: {
      ...scope,
      customerId: secondCust.id,
      memberNumber: 'NM-D2-002',
      membershipStatus: 'approved',
      dateOfBirth: new Date('1991-01-01T00:00:00.000Z'),
      evidenceHash: 'b'.repeat(64),
      joinedAt: date,
      makerId: maker.id,
      checkerId: checker.id,
    },
  });

  const depLimits = await prisma.nidhiDepositLimits.create({
    data: {
      ...scope,
      policyVersionId: version.id,
      minimumFdMonths: 6,
      minimumRdMonths: 12,
      maximumMonths: 60,
      maximumRate: '8.000000',
      maximumDepositLiability: '10000000.00',
      evidenceHash: 'f'.repeat(64),
      makerId: maker.id,
      checkerId: checker.id,
      approvedAt: date,
    },
  });
  const depProduct = await prisma.nidhiDepositProduct.create({
    data: { ...scope, code: 'FD-D2', kind: 'FD' },
  });
  const depProdVer = await prisma.nidhiDepositProductVersion.create({
    data: {
      ...scope,
      productId: depProduct.id,
      limitsId: depLimits.id,
      versionCode: 'FD-D2-V1',
      effectiveFrom: new Date(Date.now() - 86_400_000),
      effectiveTo: new Date(Date.now() + 365 * 86_400_000),
      terms: {
        currency: 'INR',
        minimumMonths: 6,
        maximumMonths: 60,
        minimumAmount: '1000.00',
        maximumAmount: '1000000.00',
        rateBands: [{ minMonths: 6, maxMonths: 60, minAmount: '1000.00', maxAmount: '1000000.00', annualRate: '8.00' }],
        calculation: 'SIMPLE_ACTUAL_365',
        rounding: 'HALF_UP',
        contributionFrequency: 'LUMP_SUM',
        firstContribution: 'OPENING',
        payoutFrequency: 'MATURITY',
        monthEnd: 'CLAMP',
        calendar: {
          version: 'cal-v1',
          nonWorkingWeekdays: [0],
          holidays: [],
          maturityShift: 'NONE',
          contributionHolidays: 'INCLUDE',
        },
        partialContributions: false,
        earlyContributions: false,
        lateContributions: false,
        closurePolicyRef: 'closure-pol-1',
        taxPolicyRef: 'tax-pol-1',
        disclosureVersionRef: 'disc-v1',
      },
      evidenceHash: '1'.repeat(64),
      makerId: maker.id,
      checkerId: checker.id,
      approvedAt: date,
    },
  });
  const fdQuote = calculateDepositPreview(depositTerms.parse(depProdVer.terms), {
    openedOn: day,
    tenureMonths: 24,
    amount: '100000.00',
  });
  const fdMaturity = new Date(`${fdQuote.maturityDate}T00:00:00.000Z`);
  const fdAccount = await prisma.nidhiDepositAccount.create({
    data: {
      ...scope,
      memberProfileId: memberProfile.id,
      productVersionId: depProdVer.id,
      shareTermsId: 'st-d2-1',
      eligibleShareCount: 10,
      accountNumber: 'FD-D2-001',
      requestKey: 'req-fd-d2-001',
      kind: 'FD',
      status: 'active',
      openedOn: new Date(`${day}T00:00:00.000Z`),
      maturityDate: fdMaturity,
      tenureMonths: 24,
      contractedAmount: '100000.00',
      annualRate: '8.000000',
      quoteHash: depositQuoteHash(depProdVer.id, fdQuote),
      evidenceHash: '3'.repeat(64),
      nomineeRevision: 'rev-1',
      makerId: maker.id,
      checkerId: checker.id,
      approvedAt: date,
    },
  });
  const fdBankLine = await prisma.bankStatementLine.create({
    data: {
      statementId: stmt.id,
      postingDate: date,
      description: 'FD funding',
      reference: 'fd-fund-001',
      debit: '0.00',
      credit: '100000.00',
      status: 'unmatched',
    },
  });
  const fdJournal = await prisma.journalEntry.create({
    data: {
      tenantId,
      appType,
      branchId: north.id,
      entryDate: date,
      sourceType: 'nidhi_sandbox',
      sourceId: 'fd-src-001',
      narration: 'Synthetic FD funding',
      totalDebit: '100000.00',
      totalCredit: '100000.00',
      createdById: maker.id,
    },
  });
  const fdDec = await prisma.nidhiPolicyDecision.create({
    data: {
      ...scope,
      actorId: maker.id,
      subjectRef: fdAccount.id,
      decisionRef: 'fd-fund-dec-ref',
      command: 'openDeposit',
      inputHash: '4'.repeat(64),
      evaluation: { policyVersionId: version.id, status: 'ALLOW', facts: { observedAt: new Date(Date.now() - 1000), validUntil: new Date(Date.now() + 3600_000) } },
      evaluatedAt: new Date(Date.now() - 1000),
    },
  });
  const fdFundEvent = await prisma.nidhiFinancialEvent.create({
    data: {
      ...scope,
      kind: 'fd_receipt',
      sourceRef: 'fd-src-001',
      sequence: 1,
      subjectRef: fdAccount.id,
      businessDate: date,
      matrixHash: nidhiPostingMatrixHash(matrix),
      requestHash: '5'.repeat(64),
      allocation: [],
      journalEntryId: fdJournal.id,
      bankEvidenceId: fdBankLine.id,
      policyDecisionId: fdDec.id,
    },
  });
  await prisma.nidhiDepositContribution.create({
    data: {
      ...scope,
      accountId: fdAccount.id,
      eventId: fdFundEvent.id,
      valueDate: date,
      amount: '100000.00',
      requestKey: 'fd-contrib-001',
    },
  });
  await prisma.$transaction((tx) =>
    registerNidhiDepositJointHoldersInTx(tx, checkerActor, fdAccount.id, [
      { memberProfileId: memberProfile.id, holderOrder: 1, isPrimary: true },
      { memberProfileId: secondProfile.id, holderOrder: 2, isPrimary: false },
    ]),
  );

  // 2nd-named joint holder rejected; 1st-named joint holder quoted
  await assert.rejects(
    () =>
      quoteNidhiSecuredLoanFromServer(checkerActor, {
        customerId: secondCust.id,
        collateralClass: 'FD_LIEN',
        collateralId: fdAccount.id,
        requestedPrincipal: '50000.00',
        tenureMonths: 6,
        annualRatePct: 14.0,
        startDate: date,
      }),
    /NIDHI_FIRST_NAMED_JOINT_HOLDER_REQUIRED/,
  );

  const serverQuote = await quoteNidhiSecuredLoanFromServer(checkerActor, {
    customerId: member.id,
    collateralClass: 'FD_LIEN',
    collateralId: fdAccount.id,
    requestedPrincipal: '50000.00',
    tenureMonths: 6,
    annualRatePct: 14.0,
    startDate: date,
  });
  assert.equal(serverQuote.maxEligibleAmount, '90000.00');
  assert.equal(serverQuote.maxAllowedRatePct, 15.5);

  const sanctionIntent = buildNidhiLoanSanctionIntent(checkerActor, {
    loanCode: 'NL-FD-001',
    customerId: member.id,
    collateralClass: 'FD_LIEN',
    collateralId: fdAccount.id,
    requestedPrincipal: '50000.00',
    tenureMonths: 6,
    annualRatePct: 14.0,
    startDate: date,
    lendingTermsId: fdTerms.id,
    policyVersionId: version.id,
  });
  const sanctionDec = await makeDecision('NL-FD-001', 'sanctionSecuredLoan', sanctionIntent);
  const sanctionedLoan = await runNidhiLedgerTransaction((tx) =>
    sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
      loanCode: 'NL-FD-001',
      customerId: member.id,
      collateralClass: 'FD_LIEN',
      collateralId: fdAccount.id,
      requestedPrincipal: '50000.00',
      tenureMonths: 6,
      annualRatePct: 14.0,
      startDate: date,
      lendingTermsId: fdTerms.id,
      policyVersionId: version.id,
      decisionId: sanctionDec.id,
    }),
  );

  // Exact sanction replay succeeds; tampered contractual intent is rejected
  const replayedSanction = await runNidhiLedgerTransaction((tx) =>
    sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
      loanCode: 'NL-FD-001',
      customerId: member.id,
      collateralClass: 'FD_LIEN',
      collateralId: fdAccount.id,
      requestedPrincipal: '50000.00',
      tenureMonths: 6,
      annualRatePct: 14.0,
      startDate: date,
      lendingTermsId: fdTerms.id,
      policyVersionId: version.id,
      decisionId: sanctionDec.id,
    }),
  );
  assert.equal(replayedSanction.id, sanctionedLoan.id);
  // Concurrent identical sanction requests resolve cleanly without duplicate loan rows (while still sanctioned)
  const concurrentSanctions = await Promise.all([
    runNidhiLedgerTransaction((tx) =>
      sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
        loanCode: 'NL-FD-001',
        customerId: member.id,
        collateralClass: 'FD_LIEN',
        collateralId: fdAccount.id,
        requestedPrincipal: '50000.00',
        tenureMonths: 6,
        annualRatePct: 14.0,
        startDate: date,
        lendingTermsId: fdTerms.id,
        policyVersionId: version.id,
        decisionId: sanctionDec.id,
      }),
    ),
    runNidhiLedgerTransaction((tx) =>
      sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
        loanCode: 'NL-FD-001',
        customerId: member.id,
        collateralClass: 'FD_LIEN',
        collateralId: fdAccount.id,
        requestedPrincipal: '50000.00',
        tenureMonths: 6,
        annualRatePct: 14.0,
        startDate: date,
        lendingTermsId: fdTerms.id,
        policyVersionId: version.id,
        decisionId: sanctionDec.id,
      }),
    ),
  ]);
  assert.equal(concurrentSanctions[0].id, sanctionedLoan.id);
  assert.equal(concurrentSanctions[1].id, sanctionedLoan.id);
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
          loanCode: 'NL-FD-001',
          customerId: member.id,
          collateralClass: 'FD_LIEN',
          collateralId: fdAccount.id,
          requestedPrincipal: '50000.00',
          tenureMonths: 12,
          annualRatePct: 14.0,
          startDate: date,
          lendingTermsId: fdTerms.id,
          policyVersionId: version.id,
          decisionId: sanctionDec.id,
        }),
      ),
    /NIDHI_LOAN_SANCTION_CONFLICT/,
  );
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
          loanCode: 'NL-FD-001',
          customerId: member.id,
          collateralClass: 'FD_LIEN',
          collateralId: 'tampered-fd-id',
          requestedPrincipal: '50000.00',
          tenureMonths: 6,
          annualRatePct: 14.0,
          startDate: date,
          lendingTermsId: fdTerms.id,
          policyVersionId: version.id,
          decisionId: sanctionDec.id,
        }),
      ),
    /NIDHI_LOAN_SANCTION_CONFLICT/,
  );

  const fdLoanBankLine = await prisma.bankStatementLine.create({
    data: {
      statementId: stmt.id,
      postingDate: date,
      description: 'FD loan disbursement',
      reference: 'fund-fd-loan-001',
      debit: '50000.00',
      credit: '0.00',
      status: 'unmatched',
    },
  });
  const fundApprovalIntent = buildNidhiLoanFundingApprovalIntent(checkerActor, {
    loanId: sanctionedLoan.id,
    loanCode: sanctionedLoan.loanCode,
    principal: '50000.00',
    collateralClass: 'FD_LIEN',
    collateralId: fdAccount.id,
    sanctionDecisionId: sanctionDec.id,
    settlementLineId: fdLoanBankLine.id,
    businessDate: day,
  });
  const fundApprovalDec = await makeDecision(sanctionedLoan.id, 'fundSecuredLoan', fundApprovalIntent);
  const fundLedgerIntent = nidhiPostingIntentRef(checkerActor, matrix, {
    sourceRef: 'fund-fd-loan-001',
    sequence: 1,
    businessDate: day,
    kind: 'loan_funded',
    subjectRef: sanctionedLoan.id,
    components: { principal: '50000.00' },
  });
  const fundLedgerDec = await makeDecision(sanctionedLoan.id, 'fundSecuredLoan', fundLedgerIntent);
  const fundedFdLoan = await runNidhiLedgerTransaction((tx) =>
    fundNidhiSecuredLoanInTx(tx, checkerActor, matrix, {
      loanId: sanctionedLoan.id,
      sourceRef: 'fund-fd-loan-001',
      sequence: 1,
      businessDate: day,
      fundingDecisionId: fundApprovalDec.id,
      ledgerDecisionId: fundLedgerDec.id,
      settlementLineId: fdLoanBankLine.id,
    }),
  );
  assert.equal(fundedFdLoan.loan.status, 'active');

  // Premature settlement blocked while balance & instalments remain
  const closureIntent = buildNidhiLoanClosureIntent(checkerActor, {
    loanId: sanctionedLoan.id,
    loanCode: sanctionedLoan.loanCode,
    collateralClass: 'FD_LIEN',
    collateralId: fdAccount.id,
    fundingEventId: fundedFdLoan.event.id,
    releasedById: checker.id,
  });
  const closureDec = await makeDecision(sanctionedLoan.id, 'recoverLoan', closureIntent);
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        settleNidhiSecuredLoanInTx(tx, checkerActor, {
          loanId: sanctionedLoan.id,
          closureDecisionId: closureDec.id,
          releasedById: checker.id,
        }),
      ),
    /NIDHI_LOAN_OUTSTANDING_PRINCIPAL_REMAINS/,
  );

  // Duplicate FD pledge for another loan code is rejected while reservation is active
  const dupFdIntent = buildNidhiLoanSanctionIntent(checkerActor, {
    loanCode: 'NL-FD-DUP',
    customerId: member.id,
    collateralClass: 'FD_LIEN',
    collateralId: fdAccount.id,
    requestedPrincipal: '10000.00',
    tenureMonths: 6,
    annualRatePct: 14.0,
    startDate: date,
    lendingTermsId: fdTerms.id,
    policyVersionId: version.id,
  });
  const dupFdDec = await makeDecision('NL-FD-DUP', 'sanctionSecuredLoan', dupFdIntent);
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        sanctionNidhiSecuredLoanInTx(tx, checkerActor, {
          loanCode: 'NL-FD-DUP',
          customerId: member.id,
          collateralClass: 'FD_LIEN',
          collateralId: fdAccount.id,
          requestedPrincipal: '10000.00',
          tenureMonths: 6,
          annualRatePct: 14.0,
          startDate: date,
          lendingTermsId: fdTerms.id,
          policyVersionId: version.id,
          decisionId: dupFdDec.id,
        }),
      ),
    /NIDHI_(DEPOSIT_ENCUMBERED|FD_ALREADY_LIENED_CONCURRENT_PLEDGE)/,
  );

  // Mark loan & instalments settled, verify unpaid penalty blocks closure, then close & verify replay + audit
  await prisma.loan.update({
    where: { id: sanctionedLoan.id },
    data: { outstandingPrincipal: '0.00' },
  });
  await prisma.instalment.updateMany({
    where: { loanId: sanctionedLoan.id },
    data: { status: 'paid', receivedAmount: '10000.00' },
  });
  const pendingPenalty = await prisma.penalty.create({
    data: {
      loanId: sanctionedLoan.id,
      customerId: member.id,
      missedDays: 5,
      grossPenalty: '250.00',
      status: 'pending',
    },
  });
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        settleNidhiSecuredLoanInTx(tx, checkerActor, {
          loanId: sanctionedLoan.id,
          closureDecisionId: closureDec.id,
          releasedById: checker.id,
        }),
      ),
    /NIDHI_LOAN_UNPAID_PENALTIES_REMAIN/,
  );
  await prisma.penalty.update({
    where: { id: pendingPenalty.id },
    data: { status: 'waived', waivedAmount: '250.00' },
  });

  const closedLoan = await runNidhiLedgerTransaction((tx) =>
    settleNidhiSecuredLoanInTx(tx, checkerActor, {
      loanId: sanctionedLoan.id,
      closureDecisionId: closureDec.id,
      releasedById: checker.id,
    }),
  );
  assert.equal(closedLoan.status, 'closed');
  // Idempotent closure replay succeeds; conflicting closure actor fails
  const replayedClose = await runNidhiLedgerTransaction((tx) =>
    settleNidhiSecuredLoanInTx(tx, checkerActor, {
      loanId: sanctionedLoan.id,
      closureDecisionId: closureDec.id,
      releasedById: checker.id,
    }),
  );
  assert.equal(replayedClose.status, 'closed');
  await assert.rejects(
    () =>
      runNidhiLedgerTransaction((tx) =>
        settleNidhiSecuredLoanInTx(tx, checkerActor, {
          loanId: sanctionedLoan.id,
          closureDecisionId: closureDec.id,
          releasedById: maker.id,
        }),
      ),
    /NIDHI_LOAN_CLOSURE_CONFLICT/,
  );
  const securedRecord = await prisma.nidhiSecuredLoan.findUniqueOrThrow({ where: { loanId: sanctionedLoan.id } });
  assert.equal(securedRecord.collateralReleaseStatus, 'RELEASED');
  const releasedRes = await prisma.nidhiDepositReservation.findFirst({
    where: { accountId: fdAccount.id, referenceId: sanctionedLoan.id },
  });
  assert.equal(releasedRes?.status, 'RELEASED');
  const loanAudits = await prisma.auditLog.findMany({
    where: { tenantId, entityType: 'loan', entityId: sanctionedLoan.id },
  });
  assert.ok(loanAudits.some((a) => a.action === 'nidhi_secured_loan_sanctioned'));
  assert.ok(loanAudits.some((a) => a.action === 'nidhi_secured_loan_funded'));
  assert.ok(loanAudits.some((a) => a.action === 'nidhi_secured_loan_settled'));
});
