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
  creditSavingsInterest,
  freezeOrCloseSavingsAccount,
  listSavingsAccounts,
  openSavingsAccount,
  postSavingsDeposit,
  withdrawSavings,
} from '../../lib/nidhi/deposits/savingsAccount';
import { getNidhiEdition, NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import {
  getMemberPortalOverview,
  initiateMemberSandboxPayment,
  isMemberPortalSessionRevoked,
  revokeMemberPortalSession,
  submitMemberGrievance,
  submitMemberServiceRequest,
} from '../../lib/nidhi/memberPortal';

test('WP23 SAV & PORT migrated MySQL suite: savings lifecycle, interest cap, freeze/close, member portal scoping & requests', async (t) => {
  const edition = getNidhiEdition();
  assert.ok(edition);
  t.after(() => prisma.$disconnect());
  assert.equal(await prisma.tenant.count(), 0, 'The sandbox must be empty before seeding.');

  const tenantId = edition.tenantId;
  const appType = NIDHI_APP_TYPE;
  await prisma.tenant.create({ data: { id: tenantId, name: 'WP23 Nidhi Co', slug: 'wp23-nidhi' } });
  await prisma.tenantSubscription.create({
    data: { tenantId, enabledModules: '["microlending"]', premiumAccountingEnabled: true },
  });
  const checker = await prisma.user.create({
    data: { tenantId, appType, role: 'superadmin', name: 'WP23 Checker', username: 'wp23-checker', phone: '0000001301' },
  });
  const branchA = await prisma.branch.create({
    data: { tenantId, name: 'Branch A', code: 'BR-A', superadminId: checker.id, enabledModules: '["microlending"]' },
  });
  const scope = { tenantId, appType, branchId: branchA.id };
  const maker = await prisma.user.create({
    data: { ...scope, role: 'admin', name: 'WP23 Maker', username: 'wp23-maker', phone: '0000001302' },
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
      customerCode: 'CUST-WP23-1',
      name: 'WP23 Member',
      phone: '9999900023',
      address: 'Chennai',
      status: 'active',
    },
  });
  const member = await prisma.nidhiMemberProfile.create({
    data: {
      ...scope,
      customerId: customer.id,
      memberNumber: 'MEM-WP23-01',
      membershipStatus: 'approved',
      dateOfBirth: new Date('1990-01-01T00:00:00.000Z'),
      evidenceHash: 'c'.repeat(64),
      makerId: maker.id,
      checkerId: checker.id,
      joinedAt: today,
    },
  });

  await t.test('SAV-001..005: cheque-facility prohibition, uncleared deposit block, withdrawal cap, capped interest, freeze & close', async () => {
    await assert.rejects(
      () =>
        openSavingsAccount(makerActor, {
          memberProfileId: member.id,
          accountNumber: 'SAV-BAD-01',
          chequeFacilityRequested: true,
        }),
      /NIDHI_SAVINGS_CHEQUE_FACILITY_PROHIBITED/,
    );

    const sav = await openSavingsAccount(makerActor, {
      memberProfileId: member.id,
      accountNumber: 'SAV-2301',
      initialDeposit: '5000.00',
      chequeFacilityRequested: false,
    });
    assert.equal(sav.availableBalance, '5000.00');

    const withUncleared = await postSavingsDeposit(makerActor, {
      accountNumber: 'SAV-2301',
      amount: '3000.00',
      mode: 'CHEQUE',
      cleared: false,
    });
    assert.equal(withUncleared.availableBalance, '5000.00');
    assert.equal(withUncleared.unclearedBalance, '3000.00');

    await assert.rejects(
      () =>
        withdrawSavings(checkerActor, {
          accountNumber: 'SAV-2301',
          amount: '6000.00',
          mode: 'CASH',
        }),
      /NIDHI_SAVINGS_INSUFFICIENT_AVAILABLE_BALANCE/,
    );

    const int1 = await creditSavingsInterest(checkerActor, {
      accountNumber: 'SAV-2301',
      businessDate: todayIso,
      qualifyingCap: '4000.00',
      annualRatePct: '4.00',
      days: 365,
    });
    assert.equal(int1.interestCredited, '160.00');
    assert.equal(int1.replayed, false);

    const intReplay = await creditSavingsInterest(checkerActor, {
      accountNumber: 'SAV-2301',
      businessDate: todayIso,
      qualifyingCap: '4000.00',
      annualRatePct: '4.00',
      days: 365,
    });
    assert.equal(intReplay.replayed, true);

    const frozen = await freezeOrCloseSavingsAccount(checkerActor, {
      accountNumber: 'SAV-2301',
      action: 'FREEZE',
      reason: 'KYC refresh pending',
      scope: 'DEBIT_ONLY',
    });
    assert.equal(frozen.status, 'FROZEN');

    await assert.rejects(
      () =>
        withdrawSavings(checkerActor, {
          accountNumber: 'SAV-2301',
          amount: '1000.00',
          mode: 'CASH',
        }),
      /NIDHI_SAVINGS_ACCOUNT_FROZEN/,
    );

    const listed = await listSavingsAccounts(tenantId);
    assert.equal(listed.length, 1);
  });

  await t.test('PORT-001..005: member scope denial, overview, requests, sandbox payment, grievance & session revocation', async () => {
    await assert.rejects(
      () => getMemberPortalOverview(tenantId, member.id, 'other_member_id'),
      /NIDHI_MEMBER_SCOPE_DENIED/,
    );

    await submitMemberServiceRequest(tenantId, member.id, {
      requestId: 'REQ-2301',
      kind: 'STATEMENT_COPY',
      details: 'Email Q4 savings statement',
    });
    const pay = await initiateMemberSandboxPayment(tenantId, member.id, {
      paymentRef: 'PAY-2301',
      targetRef: 'SAV-2301',
      amount: '500.00',
      channelApproved: true,
    });
    assert.equal(pay.status, 'CONFIRMED_SANDBOX');

    await submitMemberGrievance(tenantId, member.id, {
      caseId: 'GRV-2301',
      category: 'SERVICE',
      description: 'Requested passbook copy',
      consentGiven: true,
    });

    const overview = await getMemberPortalOverview(tenantId, member.id);
    assert.equal(overview.savingsAccounts.length, 1);
    assert.equal(overview.serviceRequests.length, 1);
    assert.equal(overview.payments.length, 1);
    assert.equal(overview.grievances.length, 1);

    await revokeMemberPortalSession(tenantId, 'sess_wp23_1');
    assert.equal(await isMemberPortalSessionRevoked(tenantId, 'sess_wp23_1'), true);
  });
});
