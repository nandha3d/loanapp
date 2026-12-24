import assert from 'node:assert/strict';
import { disconnectTestDb, getPrisma, getRunId } from './helpers/testDb';
import { cleanupRunData } from './helpers/cleanup';
import { createCustomerFixture, createLoanFixture, seedZoloFundScenario, type ZoloFundScenario } from './helpers/seedZoloFund';
import { loginMobile } from './helpers/authTokens';
import { expectError, expectOk, routes, type Envelope } from './helpers/apiClient';
import { assertMoneyEqual } from './helpers/assertMoney';
import { mobileRequest, type MobileClient } from './helpers/mobileApiClient';
import { run, test } from './helpers/harness';

const runId = getRunId();
const prisma = getPrisma();

let scenario: ZoloFundScenario;
let agent: MobileClient;
let agentLoanId = '';
let otherBranchLoanId = '';
let otherTenantLoanId = '';
let agentCustomerId = '';
let collectionInstalmentId = '';

test('MOB-001 agent login returns bearer token and scoped mobile identity', async () => {
  const login = await loginMobile({
    username: scenario.users.agentA1.username,
    password: scenario.password,
    tenantSlug: scenario.tenantA.slug,
  });
  agent = {
    token: login.token,
    tenantSlug: scenario.tenantA.slug,
    appType: 'microlending',
    branchId: scenario.branchA1.id,
  };
  assert.equal(login.user.role, 'agent');
  assert.equal(login.user.branchId, scenario.branchA1.id);
});

test('MOB-002 dashboard/customer/loan lists respect agent branch and tenant scope', async () => {
  const ownCustomer = await createCustomerFixture(scenario, {
    key: 'mob-own',
    phoneOffset: 910,
    status: 'active',
  });
  const ownLoan = await createLoanFixture(scenario, {
    key: 'mob-own',
    customerId: ownCustomer.id,
    createdById: scenario.users.agentA1.id,
    principal: 5000,
    tenure: 5,
  });
  const branchCustomer = await createCustomerFixture(scenario, {
    key: 'mob-branch2',
    branchId: scenario.branchA2.id,
    routeId: scenario.routeA2.id,
    agentId: scenario.users.agentA2.id,
    phoneOffset: 911,
    status: 'active',
  });
  const branchLoan = await createLoanFixture(scenario, {
    key: 'mob-branch2',
    customerId: branchCustomer.id,
    branchId: scenario.branchA2.id,
    createdById: scenario.users.agentA2.id,
    principal: 5000,
    tenure: 5,
  });
  const tenantCustomer = await createCustomerFixture(scenario, {
    key: 'mob-tenant-b',
    tenantId: scenario.tenantB.id,
    branchId: scenario.branchB1.id,
    routeId: scenario.routeB1.id,
    agentId: scenario.users.agentB1.id,
    phoneOffset: 912,
    status: 'active',
  });
  const tenantLoan = await createLoanFixture(scenario, {
    key: 'mob-tenant-b',
    tenantId: scenario.tenantB.id,
    customerId: tenantCustomer.id,
    branchId: scenario.branchB1.id,
    createdById: scenario.users.agentB1.id,
    principal: 5000,
    tenure: 5,
  });
  agentLoanId = ownLoan.id;
  agentCustomerId = ownCustomer.id;
  collectionInstalmentId = ownLoan.instalments[0]!.id;
  otherBranchLoanId = branchLoan.id;
  otherTenantLoanId = tenantLoan.id;

  const dashboard = await mobileRequest<any>(agent, { importPath: routes.dashboard, method: 'GET', path: '/api/v1/dashboard' });
  const dash = expectOk(dashboard);
  assert.equal(Number(dash.totalCustomers) >= 1, true);

  const customers = await mobileRequest<Array<{ id: string }>>(agent, { importPath: routes.customers, method: 'GET', path: '/api/v1/customers?limit=100' });
  const customerRows = expectOk(customers);
  assert.equal(customerRows.some((row) => row.id === agentCustomerId), true);
  assert.equal(customerRows.some((row) => row.id === branchCustomer.id), false, 'agent must not see another branch customer');
  assert.equal(customerRows.some((row) => row.id === tenantCustomer.id), false, 'agent must not see another tenant customer');

  const loans = await mobileRequest<Array<{ id: string }>>(agent, { importPath: routes.loans, method: 'GET', path: '/api/v1/loans?limit=100' });
  const loanRows = expectOk(loans);
  assert.equal(loanRows.some((row) => row.id === agentLoanId), true);
  assert.equal(loanRows.some((row) => row.id === otherBranchLoanId), false, 'agent must not see another branch loan');
  assert.equal(loanRows.some((row) => row.id === otherTenantLoanId), false, 'agent must not see another tenant loan');
});

test('MOB-003 branch/tenant ID tampering is blocked on detail routes', async () => {
  const branchLoan = await mobileRequest<Envelope<unknown>>(
    agent,
    { importPath: routes.loanById, method: 'GET', path: `/api/v1/loans/${otherBranchLoanId}`, params: { id: otherBranchLoanId } },
  );
  assert.equal([403, 404].includes(branchLoan.status), true, branchLoan.text);

  const tenantLoan = await mobileRequest<Envelope<unknown>>(
    agent,
    { importPath: routes.loanById, method: 'GET', path: `/api/v1/loans/${otherTenantLoanId}`, params: { id: otherTenantLoanId } },
  );
  assert.equal([403, 404].includes(tenantLoan.status), true, tenantLoan.text);
});

test('MOB-004 mobile/offline collection duplicate payload is accepted once only', async () => {
  const idempotencyKey = `${runId}-offline-sync-1`;
  const beforeEntries = await prisma.collectionEntry.count({ where: { loanId: agentLoanId } });
  const beforeWallet = await prisma.agentAccount.findFirst({
    where: { tenantId: scenario.tenantA.id, appType: 'microlending', agentId: scenario.users.agentA1.id },
  });

  const body = {
    instalmentId: collectionInstalmentId,
    receivedAmount: 1000,
    paymentMode: 'cash',
    remarks: `${runId} offline sync`,
    collectionDate: new Date().toISOString(),
    idempotencyKey,
  };
  const first = await mobileRequest<{ id: string }>(agent, { importPath: routes.collectionEntry, method: 'POST', path: '/api/v1/collection/entry', body });
  const entry = expectOk(first);
  assert.equal(Boolean(entry.id), true);
  const afterFirstEntries = await prisma.collectionEntry.count({ where: { loanId: agentLoanId } });
  assert.equal(afterFirstEntries, beforeEntries + 1);

  const replay = await mobileRequest<unknown>(agent, { importPath: routes.collectionEntry, method: 'POST', path: '/api/v1/collection/entry', body });
  assert.equal([200, 409].includes(replay.status), true, replay.text);
  assert.equal(await prisma.collectionEntry.count({ where: { loanId: agentLoanId } }), afterFirstEntries);

  const instalment = await prisma.instalment.findUniqueOrThrow({ where: { id: collectionInstalmentId } });
  assertMoneyEqual(instalment.receivedAmount, 1000, 'duplicate offline sync does not double-count instalment received amount');
  const afterWallet = await prisma.agentAccount.findFirst({
    where: { tenantId: scenario.tenantA.id, appType: 'microlending', agentId: scenario.users.agentA1.id },
  });
  if (beforeWallet && afterWallet) {
    assertMoneyEqual(Number(afterWallet.balance) - Number(beforeWallet.balance), 1000, 'agent wallet increases once only');
  }
});

test('MOB-005 GPS ping and wallet endpoints work through mobile bearer token', async () => {
  const gps = await mobileRequest<{ accepted: number }>(agent, { importPath: routes.gpsPing, method: 'POST', path: '/api/v1/gps/ping',
    body: {
      lat: 12.9716,
      lng: 77.5946,
      accuracyM: 10,
      routeId: scenario.routeA1.id,
      capturedAt: new Date().toISOString(),
      isMocked: false,
    },
  });
  assert.equal(expectOk(gps).accepted, 1);
  const ping = await prisma.agentLocationPing.findFirstOrThrow({
    where: { tenantId: scenario.tenantA.id, agentId: scenario.users.agentA1.id, routeId: scenario.routeA1.id },
    orderBy: { capturedAt: 'desc' },
  });
  assert.equal(ping.isMocked, false);

  const wallet = await mobileRequest<{ balance: unknown; transactions: unknown[] }>(agent, { importPath: routes.walletMe, method: 'GET', path: '/api/v1/wallet/me' });
  const walletData = expectOk(wallet);
  assert.equal(Number(walletData.balance) >= 0, true);
});

test('GPS-01 rejects disabled tracking and account switches, and acknowledges a retry once', async () => {
  const route = { importPath: routes.gpsPing, path: '/api/v1/gps/ping' };
  const tenantId = scenario.tenantA.id;
  const agentId = scenario.users.agentA1.id;
  const permission = expectOk(await mobileRequest<{ owner: string; leaseMs: number }>(agent, {
    ...route, method: 'GET',
  }));
  assert.ok(permission.leaseMs > 0);
  const capturedAt = new Date(Date.now() - 60000);
  const pings = [{ lat: 10, lng: 12, capturedAt: capturedAt.toISOString() }, { lat: 95, lng: 1 }];
  const submit = (owner: string) => mobileRequest(agent, { ...route, method: 'POST', body: { owner, pings } });
  const count = () => prisma.agentLocationPing.count({ where: { tenantId, agentId, capturedAt } });
  expectError(await submit('different-account'), [403], 'wrong queue owner');
  await prisma.tenantSubscription.update({ where: { tenantId }, data: { gpsTrackingEnabled: false } });
  try {
    expectError(await submit(permission.owner), [403], 'disabled GPS');
    assert.equal(await count(), 0);
  } finally {
    await prisma.tenantSubscription.update({ where: { tenantId }, data: { gpsTrackingEnabled: true } });
  }
  const replies = await Promise.all([submit(permission.owner), submit(permission.owner)]);
  for (const reply of replies) assert.deepEqual(expectOk(reply), { accepted: 1, rejected: [1] });
  assert.equal(await count(), 1);
  const row = await prisma.agentLocationPing.findFirstOrThrow({ where: { tenantId, agentId, capturedAt } });
  assert.equal(row.branchId, scenario.branchA1.id);
});

test('GPS-04 simultaneous checks need a full interval and send one scoped alert', async () => {
  const tenantId = scenario.tenantA.id;
  const agentId = scenario.users.agentA2.id;
  const branchId = scenario.branchA2.id;
  const { token } = await loginMobile({
    username: scenario.users.adminA2.username, password: scenario.password, tenantSlug: scenario.tenantA.slug,
  });
  const check = async () => expectOk(await mobileRequest({ ...agent, branchId, token }, {
    method: 'GET', importPath: '../../../app/api/v1/gps/idle-check/route.ts', path: '/api/v1/gps/idle-check',
  }));
  const add = (minutes: number[]) => prisma.agentLocationPing.createMany({
    data: minutes.map(m => ({ tenantId, branchId, agentId, lat: 10, lng: 12, isOnDuty: true,
      capturedAt: new Date(Date.now() - m * 60000) })),
  });
  const alerts = () => prisma.systemNotification.count({ where: {
    tenantId, branchId, appType: 'microlending', dedupeKey: `agent_stationary:${agentId}`,
  } });
  await add([1, 0]);
  await check();
  assert.equal(await alerts(), 0);
  await add([31, 20, 10]);
  await Promise.all([check(), check()]);
  assert.equal(await alerts(), 1);
});

test('MOB-007 loan-level collection replay leaves the receipt, loan, and wallet unchanged', async () => {
  const collect = () => mobileRequest<{ entryId: string | null; applied: number }>(agent, {
    importPath: routes.collectionCollect,
    method: 'POST',
    path: '/api/v1/collection/collect',
    body: { loanId: agentLoanId, amount: 1000, paymentMode: 'cash', idempotencyKey: `${runId}-loan-collection` },
  });
  const loanWhere = { loanId: agentLoanId };
  const walletWhere = { tenantId: scenario.tenantA.id, appType: 'microlending', agentId: scenario.users.agentA1.id };
  const readState = async () => {
    const [entries, payments, allocations, loan, wallet] = await Promise.all([
      prisma.collectionEntry.count({ where: loanWhere }),
      prisma.payment.count({ where: loanWhere }),
      prisma.paymentAllocation.count({ where: { payment: loanWhere } }),
      prisma.loan.findUniqueOrThrow({ where: { id: agentLoanId }, select: { totalCollected: true } }),
      prisma.agentAccount.findFirstOrThrow({ where: walletWhere, select: { balance: true } }),
    ]);
    return { entries, payments, allocations, totalCollected: loan.totalCollected, balance: wallet.balance };
  };

  const first = expectOk(await collect());
  assert.ok(first.entryId);
  assertMoneyEqual(first.applied, 1000, 'first loan-level collection posts the requested amount');
  const afterFirst = await readState();

  const replay = expectOk(await collect());
  assert.equal(replay.entryId, first.entryId);
  assertMoneyEqual(replay.applied, first.applied, 'replay returns the original amount');
  assert.deepEqual(await readState(), afterFirst);
});

test('ML-01 offline replay checks owner and stale book without duplicating receipts', async () => {
  const loan = await prisma.loan.findUniqueOrThrow({ where: { id: agentLoanId } });
  const send = (key: string, actor = scenario.users.agentA1.id) => mobileRequest<Envelope<any>>(agent, {
    importPath: routes.collectionCollect, method: 'POST', path: '/api/v1/collection/collect',
    body: { loanId: loan.id, amount: 200, paymentMode: 'cash', idempotencyKey: runId + key,
      expectedLoanVersion: loan.updatedAt.toISOString(), expectedCollectorId: actor },
  });
  assert.equal((await send('-wrong-owner', scenario.users.agentA2.id)).status, 403);
  const before = await prisma.collectionEntry.count({ where: { loanId: loan.id } });
  const first = expectOk(await send('-accepted'));
  assert.deepEqual(expectOk(await send('-accepted')), { ...first, replayed: true });
  assert.equal((await send('-stale')).status, 409);
  await prisma.customer.update({ where: { id: loan.customerId },
    data: { routeId: scenario.routeA2.id, agentId: scenario.users.agentA2.id } });
  assert.equal((await send('-reassigned')).status, 403);
  assert.equal(await prisma.collectionEntry.count({ where: { loanId: loan.id } }), before + 1);
});

test('MOB-006 logout revokes the current mobile access token', async () => {
  const me = () => mobileRequest<unknown>(agent, { importPath: routes.authMe, method: 'GET', path: '/api/v1/auth/me' });
  expectOk(await me());

  const logout = await mobileRequest<{ ok: boolean }>(agent, { importPath: routes.authLogout, method: 'POST', path: '/api/v1/auth/logout' });
  assert.equal(expectOk(logout).ok, true);
  expectError(await me(), [401], 'logged-out mobile token');
});

async function main() {
  try {
    scenario = await seedZoloFundScenario(runId);
    await run();
  } finally {
    await cleanupRunData(runId);
    await disconnectTestDb();
  }
}

main().catch(async (error) => {
  console.error(error);
  process.exitCode = 1;
  await disconnectTestDb();
});
