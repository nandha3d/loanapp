import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers/apiClient';
import prisma from '../../lib/db';
import { startOfBusinessDayUtc } from '../../lib/businessTime';
import {
  buildSandboxLedgerMatrixSummary,
  ensureNidhiSandboxCoaAndPeriodInTx,
} from '../../lib/nidhi/activation';
import {
  acceptCollateralDualCustody,
  approveCollateralDisposal,
  approveCollateralRelease,
  intakeGoldOrSilverAppraisal,
  intakePropertyCollateral,
  listCollateralCustodyRecords,
  moveCollateralPacket,
  proposeCollateralDisposal,
  proposeCollateralRelease,
  reportCustodyDiscrepancy,
  revalueCollateral,
} from '../../lib/nidhi/collateralCustody';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import {
  approveLoanWriteOff,
  executeLoanForeclosureQuote,
  generateLoanClosureCertificate,
  proposeLoanWriteOff,
  quoteLoanForeclosure,
} from '../../lib/nidhi/lending';

test('WP19 LON & COL migrated MySQL suite: collateral custody lifecycle, foreclosure, closure cert, write-off, release & disposal', async (t) => {
  const edition = getNidhiEdition();
  assert.ok(edition);
  t.after(() => prisma.$disconnect());
  assert.equal(await prisma.tenant.count(), 0, 'The sandbox must be empty before seeding.');

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  await prisma.tenant.create({ data: { id: tenantId, name: 'WP19 Nidhi Co', slug: 'wp19-nidhi' } });
  await prisma.tenantSubscription.create({
    data: { tenantId, enabledModules: '["microlending"]', premiumAccountingEnabled: true },
  });
  const checker = await prisma.user.create({
    data: { tenantId, appType, role: 'superadmin', name: 'WP19 Checker', username: 'wp19-checker', phone: '0000000901' },
  });
  const branchA = await prisma.branch.create({
    data: { tenantId, name: 'Branch A', code: 'BR-A', superadminId: checker.id, enabledModules: '["microlending"]' },
  });
  const scope = { tenantId, appType, branchId: branchA.id };
  const maker = await prisma.user.create({
    data: { ...scope, role: 'admin', name: 'WP19 Maker', username: 'wp19-maker', phone: '0000000902' },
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
      customerCode: 'CUST-WP19-1',
      name: 'WP19 Member',
      phone: '9999900019',
      address: 'Chennai',
      status: 'active',
    },
  });

  await t.test('COL-001/002/004/005: gold intake, duplicate barcode block, dual custody, move, discrepancy lock, revaluation breach', async () => {
    const gold = await intakeGoldOrSilverAppraisal(makerActor, {
      customerId: customer.id,
      metalType: 'GOLD',
      packetBarcode: 'PKT-GOLD-1901',
      grossWeightGrams: '22.500',
      netWeightGrams: '20.000',
      purityKarat: 22,
      marketRatePerGram: '6500.00',
      rateSource: 'IBJA_DAILY',
      vaultLocation: 'VAULT-A1',
      itemSummary: '22K Gold Bangles',
    });
    assert.equal(gold.marketValue, '130000.00');
    assert.equal(gold.maxLoanable, '104000.00');

    await assert.rejects(
      () =>
        intakeGoldOrSilverAppraisal(makerActor, {
          customerId: customer.id,
          metalType: 'GOLD',
          packetBarcode: 'PKT-GOLD-1901',
          grossWeightGrams: '10.000',
          netWeightGrams: '10.000',
          purityKarat: 22,
          marketRatePerGram: '6500.00',
          rateSource: 'IBJA_DAILY',
          vaultLocation: 'VAULT-A1',
          itemSummary: 'Dup',
        }),
      /NIDHI_PACKET_BARCODE_DUPLICATE/,
    );

    await assert.rejects(
      () => acceptCollateralDualCustody(makerActor, 'PKT-GOLD-1901'),
      /NIDHI_POLICY_AUTHORITY_DENIED/,
    );

    const verified = await acceptCollateralDualCustody(checkerActor, 'PKT-GOLD-1901');
    assert.equal(verified.custodyVerified, true);
    assert.equal(verified.status, 'IN_CUSTODY');

    const moved = await moveCollateralPacket(checkerActor, {
      barcode: 'PKT-GOLD-1901',
      fromLocation: 'VAULT-A1',
      toLocation: 'VAULT-B2',
      reason: 'Shelf reorganization',
    });
    assert.equal(moved.vaultLocation, 'VAULT-B2');
    assert.equal(moved.movements.length, 1);

    const breached = await revalueCollateral(checkerActor, {
      barcode: 'PKT-GOLD-1901',
      newMarketValue: '100000.00',
      loanOutstandingPrincipal: '90000.00',
      source: 'IBJA_MARK_TO_MARKET',
    });
    assert.equal(breached.coverageBreach, true);
    assert.equal(breached.maxLoanable, '80000.00');

    const flagged = await reportCustodyDiscrepancy(checkerActor, {
      barcode: 'PKT-GOLD-1901',
      expectedLocation: 'VAULT-B2',
      actualLocation: 'VAULT-C9',
      details: 'Seal verification mismatch during audit',
    });
    assert.equal(flagged.status, 'DISCREPANCY_LOCKED');

    await assert.rejects(
      () =>
        moveCollateralPacket(checkerActor, {
          barcode: 'PKT-GOLD-1901',
          fromLocation: 'VAULT-B2',
          toLocation: 'VAULT-A1',
          reason: 'Should fail while locked',
        }),
      /NIDHI_COLLATERAL_MOVEMENT_BLOCKED/,
    );
  });

  await t.test('COL-003: property encumbrance gate and duplicate title deed block', async () => {
    await assert.rejects(
      () =>
        intakePropertyCollateral(makerActor, {
          customerId: customer.id,
          packetBarcode: 'PKT-PROP-BAD',
          propertyType: 'RESIDENTIAL',
          titleNumber: 'DOC-ENC-001',
          address: '12 Anna Nagar Chennai',
          ownerName: 'WP19 Member',
          valuationAmount: '1500000.00',
          valuationDate: todayIso,
          encumbranceClear: false,
          vaultLocation: 'SAFE-01',
          evidenceHash: 'c'.repeat(64),
        }),
      /NIDHI_PROPERTY_ENCUMBRANCE_NOT_CLEAR/,
    );

    const prop = await intakePropertyCollateral(makerActor, {
      customerId: customer.id,
      packetBarcode: 'PKT-PROP-1901',
      propertyType: 'RESIDENTIAL',
      titleNumber: 'DOC-1901-OK',
      address: '12 Anna Nagar Chennai',
      ownerName: 'WP19 Member',
      valuationAmount: '1500000.00',
      valuationDate: todayIso,
      encumbranceClear: true,
      vaultLocation: 'SAFE-01',
      evidenceHash: 'd'.repeat(64),
    });
    assert.equal(prop.maxLoanable, '750000.00');

    await assert.rejects(
      () =>
        intakePropertyCollateral(makerActor, {
          customerId: customer.id,
          packetBarcode: 'PKT-PROP-1902',
          propertyType: 'RESIDENTIAL',
          titleNumber: 'DOC-1901-OK',
          address: '12 Anna Nagar Chennai',
          ownerName: 'WP19 Member',
          valuationAmount: '1500000.00',
          valuationDate: todayIso,
          encumbranceClear: true,
          vaultLocation: 'SAFE-02',
          evidenceHash: 'e'.repeat(64),
        }),
      /NIDHI_DUPLICATE_COLLATERAL_PLEDGE/,
    );
  });

  await t.test('LON-005/006/007 & COL-006/007: foreclosure + unsettled cheque block, closure cert, write-off, release, and disposal', async () => {
    const loan1 = await prisma.loan.create({
      data: {
        ...scope,
        loanCode: 'LON-WP19-001',
        customerId: customer.id,
        principal: 50000,
        deduction: 0,
        disbursed: 50000,
        totalPayable: 50000,
        outstandingPrincipal: 50000,
        frequency: 'monthly',
        tenure: 12,
        totalInstalments: 12,
        perInstalment: 4500,
        totalCollected: 0,
        penaltyRate: 0,
        startDate: today,
        status: 'active',
        createdById: maker.id,
      },
    });

    const cheque = await prisma.nidhiChequeInstrument.create({
      data: {
        ...scope,
        chequeNumber: 'CHQ-1901',
        bankName: 'HDFC Bank',
        chequeDate: today,
        targetType: 'LOAN',
        targetId: loan1.id,
        memberProfileId: customer.id,
        amount: 50000,
        principalAmt: 50000,
        interestAmt: 0,
        status: 'RECEIVED',
        createdById: maker.id,
      },
    });

    const fq = await quoteLoanForeclosure(makerActor, {
      loanId: loan1.id,
      asOfDate: todayIso,
      accruedInterest: '500.00',
      permittedCharges: '200.00',
    });
    assert.equal(fq.totalPayable, '50700.00');

    await assert.rejects(
      () =>
        executeLoanForeclosureQuote(checkerActor, {
          loanId: loan1.id,
          asOfDate: todayIso,
          accruedInterest: '500.00',
          permittedCharges: '200.00',
          quoteHash: fq.quoteHash,
          paymentMode: 'BANK_TRANSFER',
        }),
      /NIDHI_LOAN_UNSETTLED_CHEQUES_REMAIN/,
    );

    await prisma.nidhiChequeInstrument.update({
      where: { id: cheque.id },
      data: { status: 'CLEARED', clearedAt: new Date() },
    });

    const settled = await executeLoanForeclosureQuote(checkerActor, {
      loanId: loan1.id,
      asOfDate: todayIso,
      accruedInterest: '500.00',
      permittedCharges: '200.00',
      quoteHash: fq.quoteHash,
      paymentMode: 'BANK_TRANSFER',
    });
    assert.equal(settled.status, 'closed');
    assert.equal(settled.closureType, 'foreclosed');

    const cert = await generateLoanClosureCertificate(makerActor, loan1.id);
    assert.equal(cert.loanCode, 'LON-WP19-001');
    assert.equal(cert.certificateHash.length, 64);

    // Collateral release + double release guard
    const relApp = await proposeCollateralRelease(makerActor, {
      barcode: 'PKT-GOLD-1901',
      loanId: loan1.id,
      recipientName: 'WP19 Member',
      recipientIdProof: 'AADHAAR-XXXX-1234',
      evidenceHash: 'f'.repeat(64),
    });
    const relDone = await approveCollateralRelease(checkerActor, relApp.id);
    assert.equal(relDone.status, 'RELEASED');

    await assert.rejects(
      () =>
        proposeCollateralRelease(makerActor, {
          barcode: 'PKT-GOLD-1901',
          loanId: loan1.id,
          recipientName: 'WP19 Member',
          recipientIdProof: 'AADHAAR-XXXX-1234',
          evidenceHash: 'f'.repeat(64),
        }),
      /NIDHI_COLLATERAL_ALREADY_RELEASED/,
    );

    // Loan 2: write-off
    const loan2 = await prisma.loan.create({
      data: {
        ...scope,
        loanCode: 'LON-WP19-002',
        customerId: customer.id,
        principal: 30000,
        deduction: 0,
        disbursed: 30000,
        totalPayable: 30000,
        frequency: 'monthly',
        tenure: 12,
        totalInstalments: 12,
        perInstalment: 2800,
        totalCollected: 0,
        penaltyRate: 0,
        startDate: today,
        status: 'overdue',
        createdById: maker.id,
      },
    });
    const woApp = await proposeLoanWriteOff(makerActor, {
      loanId: loan2.id,
      reason: 'Board approved NPA write-off after recovery failure',
      boardResolutionRef: 'BR-RES-2026-19',
      evidenceHash: '1'.repeat(64),
    });
    const woDone = await approveLoanWriteOff(checkerActor, woApp.id);
    assert.equal(woDone.closureType, 'written_off');

    // Loan 3: disposal waiting period guard & waterfall allocation
    const loan3 = await prisma.loan.create({
      data: {
        ...scope,
        loanCode: 'LON-WP19-003',
        customerId: customer.id,
        principal: 400000,
        deduction: 0,
        disbursed: 400000,
        totalPayable: 400000,
        outstandingPrincipal: 400000,
        frequency: 'monthly',
        tenure: 24,
        totalInstalments: 24,
        perInstalment: 20000,
        totalCollected: 0,
        penaltyRate: 0,
        startDate: today,
        status: 'overdue',
        createdById: maker.id,
      },
    });

    await assert.rejects(
      () =>
        proposeCollateralDisposal(makerActor, {
          barcode: 'PKT-PROP-1901',
          loanId: loan3.id,
          noticeEvidenceHash: '2'.repeat(64),
          noticeDate: '2026-12-01',
          disposalDate: '2026-12-05',
          minimumWaitingDays: 14,
          auctionProceeds: '450000.00',
          disposalCharges: '15000.00',
          reason: 'Premature auction',
        }),
      /NIDHI_DISPOSAL_WAITING_PERIOD_ACTIVE/,
    );

    const dispApp = await proposeCollateralDisposal(makerActor, {
      barcode: 'PKT-PROP-1901',
      loanId: loan3.id,
      noticeEvidenceHash: '2'.repeat(64),
      noticeDate: '2026-11-01',
      disposalDate: '2026-12-01',
      minimumWaitingDays: 14,
      auctionProceeds: '450000.00',
      disposalCharges: '15000.00',
      reason: 'Statutory auction after 30-day notice',
    });
    const dispDone = await approveCollateralDisposal(checkerActor, dispApp.id);
    assert.equal(dispDone.status, 'DISPOSED');
    assert.equal(dispDone.disposalSummary?.surplusRefund, '35000.00');

    const records = await listCollateralCustodyRecords(tenantId);
    assert.equal(records.length, 2);
  });
});
