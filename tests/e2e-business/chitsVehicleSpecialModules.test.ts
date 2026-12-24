import assert from 'node:assert/strict';
import { disconnectTestDb, getPrisma, getRunId } from './helpers/testDb';
import { cleanupRunData } from './helpers/cleanup';
import { createCustomerFixture, createLoanFixture, seedZoloFundScenario, type ZoloFundScenario } from './helpers/seedZoloFund';
import { issueMobileTokenForSetup } from './helpers/authTokens';
import { routeRequest, expectOk, routes, type Envelope } from './helpers/apiClient';
import { assertMoneyEqual } from './helpers/assertMoney';
import { run, test } from './helpers/harness';
import { writeKnownGapEvidence } from './helpers/evidenceWriter';

const runId = getRunId();
const prisma = getPrisma();

let scenario: ZoloFundScenario;
let chitAdminToken = '';
let vehicleAdminToken = '';
let chitCustomerIds: string[] = [];
let chitGroupId = '';
let firstMemberId = '';
let firstSubscriptionId = '';
let vehicleCustomerId = '';
let vehicleId = '';
let productLoanId = '';

async function createSpecialCustomer(key: string, appType: string, offset: number) {
  return createCustomerFixture(scenario, { key, phoneOffset: offset, status: 'active', appType });
}

test('MOD-001 chits group creation uses actual v1 route and creates member schedules', async () => {
  const customers = await Promise.all([
    createSpecialCustomer('chit-1', 'chitfunds', 1010),
    createSpecialCustomer('chit-2', 'chitfunds', 1011),
  ]);
  chitCustomerIds = customers.map((customer) => customer.id);

  const created = await routeRequest<Envelope<{ id: string; status: string }>>({
    importPath: routes.chits,
    method: 'POST',
    path: '/api/v1/chits',
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    body: {
      name: `${runId}-Chit`,
      chitValue: 100000,
      monthlyContrib: 5000,
      totalMembers: 2,
      durationMonths: 2,
      commissionPct: 5,
      startDate: '2026-01-01',
      memberIds: chitCustomerIds,
      auctionType: 'fixed_rotation', fixedDiscountPct: 10,
    },
  });
  const group = expectOk(created);
  chitGroupId = group.id;
  assert.equal(group.status, 'draft');
  const scope = { token: chitAdminToken, tenantSlug: scenario.tenantA.slug, appType: 'chitfunds' };
  const enrolled = await prisma.chitMember.findMany({ where: { chitGroupId } });
  for (const member of enrolled) {
    expectOk(await routeRequest<Envelope<unknown>>({
      ...scope, importPath: routes.chitMemberAgreement, method: 'POST',
      path: `/api/v1/chits/${chitGroupId}/members/${member.id}/agreement`,
      params: { id: chitGroupId, memberId: member.id }, body: { status: 'verified' },
    }));
  }
  const activation = await routeRequest<Envelope<{status: string}>>({
    ...scope, importPath: routes.chitActivate, method: 'POST',
    path: `/api/v1/chits/${chitGroupId}/activate`, params: { id: chitGroupId },
  });
  assert.equal(expectOk(activation).status, 'active');

  const members = await routeRequest<Envelope<Array<{ id: string; subscriptions: Array<{ id: string; periodNumber: number }> }>>>({
    importPath: routes.chitMembers,
    method: 'GET',
    path: `/api/v1/chits/${chitGroupId}/members`,
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    params: { id: chitGroupId },
  });
  const rows = expectOk(members);
  assert.equal(rows.length, 2);
  firstMemberId = rows[0]!.id;
  firstSubscriptionId = rows[0]!.subscriptions[0]!.id;
});

test('MOD-002 chit auction/payment/miss/cancel routes update DB and money rows', async () => {
  const auction = await routeRequest<Envelope<{ id: string; status: string; prizeAmount: unknown }>>({
    importPath: routes.chitAuctions,
    method: 'POST',
    path: `/api/v1/chits/${chitGroupId}/auctions`,
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    params: { id: chitGroupId },
    body: {
      periodNumber: 1,
      winnerMemberId: firstMemberId,
      prizeAmount: 90000,
      bidDiscount: 10000,
    },
  });
  assert.equal(auction.status, 410, 'retired direct winner path');
  const first = await prisma.chitAuction.findFirstOrThrow({ where: { chitGroupId, periodNumber: 1 } });
  const draw = await routeRequest<Envelope<{auctionId: string}>>({
    importPath: routes.chitAuctionDraw, method: 'POST', token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug, appType: 'chitfunds',
    path: `/api/v1/chits/${chitGroupId}/auctions/${first.id}/draw`,
    params: { id: chitGroupId, auctionId: first.id },
  });
  assert.equal(expectOk(draw).auctionId, first.id);
  const finalized = await prisma.chitAuction.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(finalized.status, 'confirmed');
  assertMoneyEqual(finalized.prizeAmount, 90000, 'fixed rotation prize');

  const payment = await routeRequest<Envelope<{ id: string; status: string; paidAmount: number; receivedDelta: number }>>({
    importPath: routes.chitPayments,
    method: 'POST',
    path: `/api/v1/chits/${chitGroupId}/payments`,
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    params: { id: chitGroupId },
    body: {
      memberId: firstMemberId,
      periodNumber: 1,
      paidAmount: 5000,
    },
  });
  const paymentData = expectOk(payment);
  assert.equal(paymentData.status, 'paid');
  assert.equal(paymentData.id, firstSubscriptionId);
  assertMoneyEqual(paymentData.receivedDelta, 5000, 'first chit payment delta');
  const sub = await prisma.chitSubscription.findUniqueOrThrow({ where: { id: paymentData.id } });
  assert.equal(sub.status, 'paid');

  const secondMember = await prisma.chitMember.findFirstOrThrow({
    where: { chitGroupId, id: { not: firstMemberId } },
    include: { subscriptions: { orderBy: { periodNumber: 'asc' } } },
  });
  const miss = await routeRequest<Envelope<{ id: string; status: string }>>({
    importPath: routes.chitMiss,
    method: 'POST',
    path: `/api/v1/chits/subscriptions/${secondMember.subscriptions[0]!.id}/miss`,
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    params: { id: secondMember.subscriptions[0]!.id },
  });
  assert.equal(expectOk(miss).status, 'missed');

  const cancel = await routeRequest<Envelope<{ id: string; status: string }>>({
    importPath: routes.chitCancel,
    method: 'POST',
    path: `/api/v1/chits/${chitGroupId}/cancel`,
    token: chitAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'chitfunds',
    params: { id: chitGroupId },
  });
  assert.equal(expectOk(cancel).status, 'cancelled');
});

test('MOD-003 vehicle create/detail/edit routes work for autofinance app type', async () => {
  const customer = await createSpecialCustomer('vehicle', 'autofinance', 1020);
  vehicleCustomerId = customer.id;
  const created = await routeRequest<Envelope<{ id: string; registrationNo: string; status: string }>>({
    importPath: routes.vehicles,
    method: 'POST',
    path: '/api/v1/vehicles',
    token: vehicleAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'autofinance',
    body: {
      customerId: vehicleCustomerId,
      registrationNo: `${runId}-TN01AA01`.toUpperCase().slice(0, 20),
      make: 'TestMake',
      model: 'TestModel',
      year: 2026,
      color: 'white',
      vehicleType: 'two_wheeler',
    },
  });
  const vehicle = expectOk(created);
  vehicleId = vehicle.id;
  assert.equal(vehicle.status, 'active');

  const detail = await routeRequest<Envelope<{ id: string; customer: { id: string } }>>({
    importPath: routes.vehicleById,
    method: 'GET',
    path: `/api/v1/vehicles/${vehicleId}`,
    token: vehicleAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'autofinance',
    params: { id: vehicleId },
  });
  assert.equal(expectOk(detail).customer.id, vehicleCustomerId);

  const patched = await routeRequest<Envelope<{ id: string; color: string }>>({
    importPath: routes.vehicleById,
    method: 'PATCH',
    path: `/api/v1/vehicles/${vehicleId}`,
    token: vehicleAdminToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'autofinance',
    params: { id: vehicleId },
    body: { color: 'blue' },
  });
  assert.equal(expectOk(patched).color, 'blue');
});

test('MOD-004 product repossession/reactivation route updates product-finance item', async () => {
  const loan = await createLoanFixture(scenario, {
    key: 'product',
    customerId: vehicleCustomerId,
    principal: 40000,
    tenure: 8,
  });
  productLoanId = loan.id;
  await prisma.loan.update({
    where: { id: loan.id },
    data: { appType: 'autofinance', loanType: 'product_finance' },
  });
  await prisma.productFinanceItem.create({
    data: {
      tenantId: scenario.tenantA.id,
      branchId: scenario.branchA1.id,
      loanId: loan.id,
      customerId: vehicleCustomerId,
      category: `${runId}-Appliance`,
      productName: `${runId}-Product`,
      brand: 'Brand',
      modelNo: 'Model',
      serialNo: `${runId}-SERIAL`,
      invoiceNo: `${runId}-INV`,
      invoiceAmount: 50000,
      downPayment: 10000,
      financedAmount: 40000,
      tenureMonths: 8,
    },
  });

  const invalid = await routeRequest<Envelope<unknown>>({
    importPath: routes.productRepossession, method: 'POST',
    path: `/api/v1/loans/${loan.id}/product-repossession`, params: { id: loan.id },
    token: vehicleAdminToken, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
    body: { status: 'typo' },
  });
  assert.equal(invalid.status, 400);
  for (const status of ['repossessed', 'active']) {
    const response = await routeRequest<Envelope<{ success: boolean; status: string }>>({
      importPath: routes.productRepossession,
      method: 'POST',
      path: `/api/v1/loans/${productLoanId}/product-repossession`,
      token: vehicleAdminToken,
      tenantSlug: scenario.tenantA.slug,
      appType: 'autofinance',
      params: { id: productLoanId },
      body: { status, reason: `${runId} ${status}` },
    });
    assert.equal(expectOk(response).status, status);
    const item = await prisma.productFinanceItem.findUniqueOrThrow({ where: { loanId: productLoanId } });
    assert.equal(item.repossessionStatus, status);
    assert.equal(item.repossessionReason, `${runId} repossessed`);
  }
});

test('MOD-005 optional module route rejects wrong tenant data tampering', async () => {
  const wrongToken = await issueMobileTokenForSetup({ ...scenario.users.adminB1, appType: 'autofinance' });
  const response = await routeRequest<Envelope<unknown>>({
    importPath: routes.vehicleById,
    method: 'GET',
    path: `/api/v1/vehicles/${vehicleId}`,
    token: wrongToken,
    tenantSlug: scenario.tenantB.slug,
    appType: 'autofinance',
    params: { id: vehicleId },
  });
  assert.equal([403, 404].includes(response.status), true, response.text);
});

test('MOD-007 disabled modules deny list access', async () => {
  for (const [appType, importPath, path] of [
    ['autofinance', routes.vehicles, '/api/v1/vehicles'],
    ['chitfunds', routes.chits, '/api/v1/chits'],
  ]) {
    const token = await issueMobileTokenForSetup({ ...scenario.users.adminB1, appType });
    const response = await routeRequest({ importPath, method: 'GET', path, token, appType, tenantSlug: scenario.tenantB.slug });
    assert.equal(response.status, 403);
  }
});

test('MOD-006 product repossession is isolated by module and branch', async () => {
  for (const [user, appType] of [
    [scenario.users.adminA1, 'microlending'], [scenario.users.adminA2, 'autofinance'],
  ] as const) {
    const response = await routeRequest<Envelope<unknown>>({
      importPath: routes.productRepossession, method: 'POST',
      path: `/api/v1/loans/${productLoanId}/product-repossession`,
      token: await issueMobileTokenForSetup({ ...user, appType }), tenantSlug: scenario.tenantA.slug,
      appType, params: { id: productLoanId }, body: { status: 'repossessed' },
    });
    assert.equal(response.status, 404);
    const item = await prisma.productFinanceItem.findUniqueOrThrow({ where: { loanId: productLoanId } });
    assert.equal(item.repossessionStatus, 'active');
  }
});

test('PF-01 release requires closure, authorized staff and one durable handover', async () => {
  const customer = await createSpecialCustomer('property', 'property', 1030);
  const loan = await createLoanFixture(scenario, { key: 'property', customerId: customer.id });
  const tenantId = scenario.tenantA.id;
  await prisma.loan.update({ where: { id: loan.id }, data: { appType: 'property' } });
  await prisma.propertyCollateral.create({ data: {
    tenantId, loanId: loan.id, branchId: scenario.branchA1.id, customerId: customer.id,
  } });
  const release = async (user: typeof scenario.users.adminA1) => routeRequest<Envelope<unknown>>({
    importPath: '../../../app/api/v1/loans/[id]/property-release/route.ts', method: 'POST',
    path: `/api/v1/loans/${loan.id}/property-release`, params: { id: loan.id },
    token: await issueMobileTokenForSetup({ ...user, appType: 'property' }),
    tenantSlug: scenario.tenantA.slug, appType: 'property',
  });
  assert.equal((await release(scenario.users.agentA1)).status, 403);
  assert.equal((await release(scenario.users.adminA2)).status, 404);
  const owner = scenario.users.adminA1;
  assert.equal((await release(owner)).status, 409);
  await prisma.loan.update({ where: { id: loan.id }, data: {
    status: 'closed', closedAt: new Date(), totalCollected: loan.totalPayable,
  } });
  const results = await Promise.all([release(owner), release(owner)]);
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
  const released = await prisma.propertyCollateral.findUniqueOrThrow({ where: { loanId: loan.id } });
  assert.ok(released.releasedAt);
  assert.equal(released.releasedBy, owner.id);
  assert.equal(await prisma.auditLog.count({ where: { tenantId, entityId: loan.id, action: 'property_release' } }), 1);
});

test('AF-01 partner and follow-up updates use the active branch and reject stale revisions', async () => {
  const { setSetting } = await import('../../lib/tenant');
  const tenantId = scenario.tenantA.id;
  const call = (kind: string, body?: Record<string, unknown>, token = vehicleAdminToken) =>
    routeRequest<Envelope<any>>({ importPath: '../../../app/api/v1/vehicles/office/route.ts',
      method: body ? 'POST' : 'GET', token, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
      path: '/api/v1/vehicles/office?kind=' + kind, body });
  assert.equal((await call('documents')).status, 403);
  await setSetting(tenantId, 'mobile_auto_office', '1');
  const other = await issueMobileTokenForSetup({ ...scenario.users.adminA2, appType: 'autofinance' });
  const agent = await issueMobileTokenForSetup({ ...scenario.users.agentA1, appType: 'autofinance' });
  assert.equal((await call('documents', undefined, agent)).status, 403);
  const partner = expectOk(await call('partners', { action: 'partner', type: 'dealer', name: runId + '-dealer' }));
  try {
    const original = expectOk(await call('partners')).rows.find((r: any) => r.id === partner.id);
    assert.ok(original);
    const rename = { action: 'rename', id: partner.id, updatedAt: original.updatedAt, name: runId + '-renamed' };
    assert.equal((await call('partners', rename, other)).status, 404);
    assert.equal((await call('partners', rename, agent)).status, 403);
    expectOk(await call('partners', rename));
    assert.equal((await call('partners', rename)).status, 409);
    assert.equal(expectOk(await call('partners')).rows.find((r: any) => r.id === partner.id).name, rename.name);
    assert.equal(expectOk(await call('partners', undefined, other)).rows.length, 0);
    const edited = expectOk(await call('partners')).rows.find((r: any) => r.id === partner.id);
    expectOk(await call('partners', { ...rename, updatedAt: edited.updatedAt, commissionRate: 2.25, status: 'inactive' }));
    const inactive = expectOk(await call('partners')).rows.find((r: any) => r.id === partner.id);
    assert.equal(inactive.status, 'inactive');
    assert.equal(Number(inactive.commissionRate), 2.25);
    expectOk(await call('partners', { action: 'archive', id: partner.id, updatedAt: inactive.updatedAt }));
    assert.ok(!expectOk(await call('partners')).rows.some((r: any) => r.id === partner.id));
    const loan = await createLoanFixture(scenario, { key: 'auto-follow', customerId: vehicleCustomerId });
    await prisma.loan.update({ where: { id: loan.id }, data: { appType: 'autofinance' } });
    const change = { action: 'follow', kind: 'documents', subjectId: loan.id, done: false,
      due: '2027-01-02', revision: 0 };
    const attempts = await Promise.all([call('documents', change), call('documents', change)]);
    assert.deepEqual(attempts.map(r => r.status).sort(), [200, 409]);
    const item = expectOk(await call('documents')).rows.find((r: any) => r.id === loan.id);
    assert.equal(item.task.ownerId, scenario.users.adminA1.id);
    assert.equal(item.task.due, change.due);
    assert.equal(expectOk(await call('documents', undefined, other)).rows.length, 0);
    const finish = { ...change, done: true, revision: 1 };
    assert.equal((await call('documents', finish)).status, 200);
    assert.equal((await call('documents', finish)).status, 409);
    const { followUps } = await import('../../lib/autofinance/followUps');
    const book = await followUps({ tenantId, appType: 'autofinance', branchId: scenario.branchA1.id }, 'documents', [loan.id]);
    assert.equal(book.get(loan.id)?.done, true);
  } finally {
    await prisma.financePartner.deleteMany({ where: { tenantId, id: partner.id } });
  }
});

test('AF-REC recovery checks scope, stale revisions and concurrent charges', async () => {
  const loan = await createLoanFixture(scenario, { key: 'native-recovery', customerId: vehicleCustomerId });
  await prisma.loan.update({ where: { id: loan.id }, data: { appType: 'autofinance', status: 'active' } });
  const call = (body?: Record<string, unknown>, token = vehicleAdminToken) =>
    routeRequest<Envelope<any>>({ importPath: '../../../app/api/v1/vehicles/[id]/recovery/route.ts',
      method: body ? 'POST' : 'GET', token, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
      path: '/api/v1/vehicles/' + vehicleId + '/recovery', params: { id: vehicleId }, body });
  const other = await issueMobileTokenForSetup({ ...scenario.users.adminA2, appType: 'autofinance' });
  const agent = await issueMobileTokenForSetup({ ...scenario.users.agentA1, appType: 'autofinance' });
  assert.equal((await call(undefined, other)).status, 404);
  assert.equal((await call(undefined, agent)).status, 403);
  const state = async () => expectOk(await call());
  const change = async (data: Record<string, unknown>) => expectOk(await call({ ...data, updatedAt: (await state()).updatedAt }));
  const preview = (body: object) => routeRequest<Envelope<any>>({
    importPath: '../../../app/api/v1/loans/terms-preview/route.ts', method: 'POST',
    path: '/api/v1/loans/terms-preview', appType: 'autofinance', token: vehicleAdminToken, tenantSlug: scenario.tenantA.slug, body });
  const terms = { vehicleValue: 100000, downPayment: 10000, tenureMonths: 12, interestRate: 10,
    interestMethod: 'flat', roundOffEmi: false, startDate: '2026-01-31', documentCharge: 1000 };
  const quote = expectOk(await preview(terms));
  assert.equal(quote.principal, 90000);
  assert.equal(quote.netPayout, 89000);
  assert.equal(quote.schedule.length, 12);
  assert.equal((await preview({ ...terms, payoutMode1: 'cash', payoutAmount1: 50 })).status, 400);
  const options = expectOk(await routeRequest<Envelope<any>>({ importPath: routes.vehicles,
    method: 'GET', token: vehicleAdminToken, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
    path: '/api/v1/vehicles?unlinkedFor=' + vehicleCustomerId }));
  assert.ok(options.some((row: any) => row.id === loan.id));
  await change({ action: 'link', loanId: loan.id });
  await change({ action: 'flag', reason: 'Review' });
  assert.equal((await state()).repoFlag, true);
  await change({ action: 'clear' });
  const print = (doc: string, token = vehicleAdminToken) => routeRequest<Envelope<any>>({
    importPath: '../../../app/api/v1/loans/[id]/print/[doc]/route.ts', method: 'GET', token,
    path: '/api/v1/loans/' + loan.id + '/print/' + doc, tenantSlug: scenario.tenantA.slug,
    appType: 'autofinance', params: { id: loan.id, doc } });
  assert.equal(expectOk(await print('account')).vehicleId, vehicleId);
  assert.equal((await print('account', other)).status, 404);
  for (const doc of ['ledger-sheet','due-card','noc','seizing-letter']) {
    const file = await print(doc);
    assert.equal(file.status, 200);
    assert.match(file.text, /<html/i);
    assert.doesNotMatch(file.text, /window.print/);
  }
  const { updatedAt, today } = await state();
  const seize = { updatedAt, action: 'seize', seizedAt: today, yardLocation: 'Yard 1', seizingCharges: '123.45' };
  assert.equal((await call({ ...seize, seizedById: scenario.users.adminA2.id })).status, 400);
  assert.equal((await call({ ...seize, seizingCharges: '-1' })).status, 400);
  const attempts = await Promise.all([call(seize), call(seize)]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [200,409]);
  const current = await state();
  assert.equal(current.episodes.length, 1);
  assert.equal(current.loan.status, 'seized');
  const flagged = expectOk(await routeRequest<Envelope<any>>({ importPath: routes.vehicles,
    method: 'GET', token: vehicleAdminToken, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
    path: '/api/v1/vehicles?filter=repo' }));
  assert.ok(flagged.some((row: any) => row.id === vehicleId));
  assert.equal((await routeRequest({ importPath: routes.vehicleById, method: 'PATCH',
    token: vehicleAdminToken, tenantSlug: scenario.tenantA.slug, appType: 'autofinance',
    path: '/api/v1/vehicles/' + vehicleId, params: { id: vehicleId }, body: { status: 'active' } })).status, 409);
  const release = { updatedAt: current.updatedAt, action: 'release', recoveryId: current.episodes[0].id,
    chargesCollected: '99.50', paymentMode: 'upi', releasedAt: today };
  assert.equal((await call({ ...release, releasedAt: '2020-01-01' })).status, 400);
  const releases = await Promise.all([call(release), call(release)]);
  assert.deepEqual(releases.map(r => r.status).sort(), [200,409]);
  const final = await state();
  assert.equal(final.loan.status, 'active');
  assert.equal(final.repoFlag, false);
  assert.equal(final.episodes[0].status, 'released');
  assert.equal(Number(final.episodes[0].payment.amount), 99.5);
  assert.equal(await prisma.payment.count({ where: { loanId: loan.id, paymentType: 'charges' } }), 1);
});

async function main() {
  try {
    scenario = await seedZoloFundScenario(runId);
    const enabledModules = JSON.stringify(['microlending', 'chitfunds', 'autofinance', 'property', 'productfinance']);
    await prisma.tenantSubscription.update({ where: { tenantId: scenario.tenantA.id }, data: { enabledModules } });
    await prisma.branch.updateMany({ where: { tenantId: scenario.tenantA.id }, data: { enabledModules } });
    chitAdminToken = await issueMobileTokenForSetup({ ...scenario.users.adminA1, appType: 'chitfunds' });
    vehicleAdminToken = await issueMobileTokenForSetup({ ...scenario.users.adminA1, appType: 'autofinance' });
    const summary = await run();
    await writeKnownGapEvidence(runId, summary, 'tests/e2e-business/chitsVehicleSpecialModules.test.ts');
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
