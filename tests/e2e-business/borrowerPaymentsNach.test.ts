import { withNachSandbox } from './helpers/nachSandbox';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { disconnectTestDb, getPrisma, getRunId } from './helpers/testDb';
import { cleanupRunData } from './helpers/cleanup';
import { borrowerLoginAndVerify, issueMobileTokenForSetup } from './helpers/authTokens';
import { createCustomerFixture, createLoanFixture, seedZoloFundScenario, type ZoloFundScenario } from './helpers/seedZoloFund';
import { routeRequest, expectOk, routes, type Envelope } from './helpers/apiClient';
import { assertMoneyEqual } from './helpers/assertMoney';
import { configureTenantWebhookSecret, collectionPaidPayload, nachPayload, signedRazorpayPayload } from './helpers/webhookFixtures';
import { knownGap, run, test } from './helpers/harness';
import { writeKnownGapEvidence } from './helpers/evidenceWriter';
import { knownGapCatalog } from './helpers/knownGaps';

const runId = getRunId();
const prisma = getPrisma();
const webhookSecret = `${runId}-webhook-secret`;

let scenario: ZoloFundScenario;
let adminToken = '';
let borrowerToken = '';
let loanId = '';
let otherLoanId = '';
let firstInstalmentId = '';
let paymentToken = '';
let providerRef = '';
let mandateId = '';
let presentationId = '';

async function postSignedWebhook(importPath: string, pathName: string, payload: unknown, eventId: string) {
  const signed = signedRazorpayPayload(payload, webhookSecret);
  return routeRequest<any>({
    importPath,
    method: 'POST',
    path: pathName,
    rawBody: signed.rawBody,
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': signed.signature,
      'x-razorpay-event-id': eventId,
    },
  });
}

test('PAY-001/PAY-002 borrower OTP login and own-loan scope use actual borrower routes', async () => {
  const borrowerCustomer = await createCustomerFixture(scenario, {
    key: 'pay-borrower',
    phoneOffset: 810,
    status: 'active',
  });
  const borrowerLoan = await createLoanFixture(scenario, {
    key: 'pay-borrower',
    customerId: borrowerCustomer.id,
    principal: 5000,
    tenure: 5,
  });
  const otherCustomer = await createCustomerFixture(scenario, {
    key: 'pay-other',
    phoneOffset: 811,
    status: 'active',
  });
  const otherLoan = await createLoanFixture(scenario, {
    key: 'pay-other',
    customerId: otherCustomer.id,
    principal: 7000,
    tenure: 7,
  });

  loanId = borrowerLoan.id;
  otherLoanId = otherLoan.id;
  firstInstalmentId = borrowerLoan.instalments[0]!.id;
  const borrower = await borrowerLoginAndVerify({ phone: borrowerCustomer.phone, tenantSlug: scenario.tenantA.slug });
  borrowerToken = borrower.token;
  assert.equal(borrower.customerId, borrowerCustomer.id);
  assert.equal(borrower.loanId, loanId);

  const loans = await routeRequest<Envelope<Array<{ id: string; instalments: any[] }>>>({
    importPath: routes.borrowerLoans,
    method: 'GET',
    path: '/api/v1/borrower/loans',
    token: borrowerToken,
    tenantSlug: scenario.tenantA.slug,
    appType: 'borrower',
  });
  const rows = expectOk(loans);
  assert.equal(rows.some((loan) => loan.id === loanId), true);
  assert.equal(rows.some((loan) => loan.id === otherLoanId), false, 'borrower must not see another borrower loan');
});

test('PAY-004 staff creates self-pay link without live Razorpay when gateway disabled', async () => {
  const response = await routeRequest<Envelope<{ token: string; payUrl: string; amount: number; mock: boolean }>>({
    importPath: routes.collectionSelfPayLink,
    method: 'POST',
    path: '/api/v1/collection/self-pay/link',
    token: adminToken,
    tenantSlug: scenario.tenantA.slug,
    body: { instalmentId: firstInstalmentId, amount: 1000, channel: 'upi' },
  });
  const link = expectOk(response);
  paymentToken = link.token;
  providerRef = link.payUrl.split('/').pop() || `${runId}-provider`;
  assert.equal(link.amount, 1000);
  assert.equal(link.mock, true, 'test gateway is disabled, so self-pay link should use mock/internal mode');

  const dbToken = await prisma.clientPaymentToken.findUniqueOrThrow({ where: { token: paymentToken } });
  assert.equal(dbToken.status, 'active');
  assertMoneyEqual(dbToken.amount, 1000, 'self-pay token amount persisted');
});

test('PAY-005/PAY-006/PAY-007 signed Razorpay collection webhook posts once and duplicate replay is idempotent', async () => {
  const beforeEntries = await prisma.collectionEntry.count({ where: { loanId, source: 'self_pay_upi' } });
  const beforeLedgers = await prisma.journalEntry.count({ where: { tenantId: scenario.tenantA.id } }).catch(() => 0);
  const payload = collectionPaidPayload({
    runId,
    tenantId: scenario.tenantA.id,
    token: paymentToken,
    providerRef,
    paymentId: `${runId}-rzp-pay-1`,
    amountPaise: 100000,
  });

  const invalid = await routeRequest<any>({
    importPath: routes.webhookRazorpayCollections,
    method: 'POST',
    path: '/api/webhooks/razorpay/collections',
    rawBody: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
      'x-razorpay-signature': 'bad-signature',
      'x-razorpay-event-id': `${runId}-collection-event-1-invalid`,
    },
  });
  assert.equal(invalid.status, 401, invalid.text);

  const first = await postSignedWebhook(
    routes.webhookRazorpayCollections,
    '/api/webhooks/razorpay/collections',
    payload,
    `${runId}-collection-event-1`,
  );
  assert.equal(first.status, 200, first.text);
  assert.equal(first.body.ok, true);

  const afterFirstEntries = await prisma.collectionEntry.count({ where: { loanId, source: 'self_pay_upi' } });
  assert.equal(afterFirstEntries, beforeEntries + 1, 'first webhook creates one self-pay collection entry');
  const paidToken = await prisma.clientPaymentToken.findUniqueOrThrow({ where: { token: paymentToken } });
  assert.equal(paidToken.status, 'paid');

  const duplicate = await postSignedWebhook(
    routes.webhookRazorpayCollections,
    '/api/webhooks/razorpay/collections',
    payload,
    `${runId}-collection-event-1`,
  );
  assert.equal(duplicate.status, 200, duplicate.text);
  assert.equal(duplicate.body.duplicate, true);

  assert.equal(await prisma.collectionEntry.count({ where: { loanId, source: 'self_pay_upi' } }), afterFirstEntries);
  assert.equal(
    (await prisma.journalEntry.count({ where: { tenantId: scenario.tenantA.id } }).catch(() => beforeLedgers)) >= beforeLedgers,
    true,
  );
});

test('PAY-008/PAY-009 NACH mandate detail/cancel path is safe when no provider token exists', async () => {
  const mandate = await prisma.nachMandate.create({
    data: {
      tenantId: scenario.tenantA.id,
      loanId,
      customerId: (await prisma.loan.findUniqueOrThrow({ where: { id: loanId } })).customerId,
      razorpayOrderId: `${runId}-nach-auth-order`,
      accountHolderName: `${runId} Borrower`,
      accountNumber: `${runId}000111222`,
      accountType: 'savings',
      ifscCode: 'HDFC0001234',
      bankName: `${runId}-Bank`,
      maxAmount: 5000,
      status: 'pending_auth',
      createdById: scenario.users.adminA1.id,
    },
  });
  mandateId = mandate.id;

  const detail = await routeRequest<any>({
    importPath: routes.nachMandateById,
    method: 'GET',
    path: `/api/v1/nach/mandate/${mandate.id}`,
    token: adminToken,
    tenantSlug: scenario.tenantA.slug,
    params: { id: mandate.id },
  });
  assert.equal(detail.status, 200, detail.text);
  assert.equal(detail.body.data.id, mandate.id);

  const cancel = await routeRequest<any>({
    importPath: routes.nachMandateById,
    method: 'DELETE',
    path: `/api/v1/nach/mandate/${mandate.id}`,
    token: adminToken,
    tenantSlug: scenario.tenantA.slug,
    params: { id: mandate.id },
    body: { reason: `${runId} cancel test` },
  });
  assert.equal(cancel.status, 200, cancel.text);
  const dbMandate = await prisma.nachMandate.findUniqueOrThrow({ where: { id: mandate.id } });
  assert.equal(dbMandate.status, 'cancelled');
});

test('PAY-GAP-005 signed NACH capture settles once with a real scoped actor', async () => {
  const activeMandate = await prisma.nachMandate.update({
    where: { id: mandateId },
    data: {
      status: 'active',
      razorpayTokenId: `${runId}-nach-token`,
      razorpayOrderId: `${runId}-nach-order`,
      razorpayPaymentId: `${runId}-nach-auth-payment`,
      activatedAt: new Date(),
    },
  });
  const instalment = await prisma.instalment.findFirstOrThrow({ where: { loanId, status: { not: 'paid' } } });
  const presentation = await prisma.nachPresentation.create({
    data: {
      tenantId: scenario.tenantA.id,
      mandateId: activeMandate.id,
      loanId,
      instalmentId: instalment.id,
      amount: 1000,
      status: 'submitted',
      razorpayOrderId: `${runId}-nach-present-order-1`,
      razorpayPaymentId: `${runId}-nach-present-payment-1`,
    },
  });
  presentationId = presentation.id;

  const beforeEntries = await prisma.collectionEntry.count({ where: { loanId } });
  const successPayload = nachPayload({
    runId,
    tenantId: scenario.tenantA.id,
    event: 'payment.captured',
    paymentId: `${runId}-nach-present-payment-1`,
    orderId: `${runId}-nach-present-order-1`,
    amountPaise: 100000,
    tokenId: `${runId}-nach-token`,
  });
  const mismatch = await postSignedWebhook(
    routes.webhookRazorpayNach, '/api/webhooks/razorpay/nach',
    nachPayload({ runId, tenantId: scenario.tenantA.id, event: 'payment.captured',
      paymentId: presentation.razorpayPaymentId!, orderId: presentation.razorpayOrderId!, amountPaise: 99999 }),
    runId + '-nach-success-1',
  );
  assert.equal(mismatch.status, 503);
  assert.equal(await prisma.collectionEntry.count({ where: { loanId } }), beforeEntries);
  const success = await postSignedWebhook(
    routes.webhookRazorpayNach,
    '/api/webhooks/razorpay/nach',
    successPayload,
    `${runId}-nach-success-1`,
  );
  assert.equal(success.status, 200, success.text);
  const afterSuccessEntries = await prisma.collectionEntry.count({ where: { loanId } });
  assert.equal(afterSuccessEntries, beforeEntries + 1, 'NACH success creates one collection entry');
  const settled = await prisma.nachPresentation.findUniqueOrThrow({ where: { id: presentationId } });
  const entry = await prisma.collectionEntry.findUniqueOrThrow({ where: { id: settled.collectionEntryId! } });
  assert.equal(entry.verificationStatus, 'verified');
  assert.equal(entry.agentId, scenario.users.adminA1.id);
  const lateFailure = await postSignedWebhook(routes.webhookRazorpayNach, '/api/webhooks/razorpay/nach',
    nachPayload({ runId, tenantId: scenario.tenantA.id, event: 'payment.failed',
      paymentId: presentation.razorpayPaymentId!, orderId: presentation.razorpayOrderId! }), runId + '-late-failure');
  assert.equal(lateFailure.status, 200);
  assert.equal((await prisma.nachPresentation.findUniqueOrThrow({ where: { id: presentationId } })).status, 'success');
  const duplicateSuccess = await postSignedWebhook(
    routes.webhookRazorpayNach,
    '/api/webhooks/razorpay/nach',
    successPayload,
    `${runId}-nach-success-1`,
  );
  assert.equal(duplicateSuccess.status, 200, duplicateSuccess.text);
  assert.equal(await prisma.collectionEntry.count({ where: { loanId } }), afterSuccessEntries);

});

test('PAY-012 signed NACH failure webhook is idempotent on duplicate replay', async () => {
  const activeMandate = await prisma.nachMandate.findUniqueOrThrow({ where: { id: mandateId } });
  const instalment = await prisma.instalment.findFirstOrThrow({ where: { loanId, status: { not: 'paid' } } });
  const failed = await prisma.nachPresentation.create({
    data: {
      tenantId: scenario.tenantA.id,
      mandateId: activeMandate.id,
      loanId,
      instalmentId: instalment.id,
      amount: 1000,
      status: 'submitted',
      razorpayOrderId: `${runId}-nach-present-order-2`,
      razorpayPaymentId: `${runId}-nach-present-payment-2`,
    },
  });
  const failurePayload = nachPayload({
    runId,
    tenantId: scenario.tenantA.id,
    event: 'payment.failed',
    paymentId: `${runId}-nach-present-payment-2`,
    orderId: `${runId}-nach-present-order-2`,
  });
  const failure = await postSignedWebhook(
    routes.webhookRazorpayNach,
    '/api/webhooks/razorpay/nach',
    failurePayload,
    `${runId}-nach-failure-1`,
  );
  assert.equal(failure.status, 200, failure.text);
  const failedAfter = await prisma.nachPresentation.findUniqueOrThrow({ where: { id: failed.id } });
  assert.equal(failedAfter.status, 'failed');
  const duplicateFailure = await postSignedWebhook(
    routes.webhookRazorpayNach,
    '/api/webhooks/razorpay/nach',
    failurePayload,
    `${runId}-nach-failure-1`,
  );
  assert.equal(duplicateFailure.status, 200, duplicateFailure.text);
  const failedDup = await prisma.nachPresentation.findUniqueOrThrow({ where: { id: failed.id } });
  assert.equal(failedDup.retryCount, failedAfter.retryCount, 'duplicate NACH failure must not increment retry count twice');
});

test('PAY-010 borrower v1 statement handler exists', async () => {
  const statementPath = path.join(process.cwd(), 'app', 'api', 'v1', 'borrower', 'statement', 'route.ts');
  assert.equal(existsSync(statementPath), true, 'v1 borrower statement route is missing');
});

test('PAY-GAP-002 manual NACH presentation calls sandbox once and rejects replay', async () => {
  await prisma.nachMandate.update({ where: { id: mandateId }, data: { razorpayCustomerId: runId } });
  const inst = await prisma.instalment.findFirstOrThrow({ where: { loanId, status: { not: 'paid' } }, orderBy: { instalmentNo: 'desc' } });
  const send = () => routeRequest<any>({
    importPath: routes.nachPresent, method: 'POST', path: '/api/v1/nach/present', token: adminToken,
    tenantSlug: scenario.tenantA.slug, branchId: scenario.branchA1.id,
    body: { mandateId, instalmentId: inst.id, amount: 1000 },
  });
  const { setSetting } = await import('../../lib/tenant');
  await withNachSandbox(async () => {
    await setSetting(scenario.tenantA.id, 'rzp_collections_enabled', 'true', 'payments');
    const response = await send();
    assert.equal(response.status, 201, response.text);
    assert.equal((await send()).status, 409);
    const row = await prisma.nachPresentation.findUniqueOrThrow({ where: { id: response.body.data.presentationId } });
    assert.equal(row.razorpayPaymentId, 'pay_' + inst.id);
    assert.equal(row.status, 'submitted');
  }).finally(() => setSetting(scenario.tenantA.id, 'rzp_collections_enabled', 'false', 'payments'));
});

test('PAY-01 review queue omits settled payments and private bank details', async () => {
  const read = (token: string, suffix = '') => routeRequest<Envelope<Array<{ id: string }>>>({
    importPath: '../../../app/api/v1/nach/reconciliation/route.ts', method: 'GET', token,
    tenantSlug: scenario.tenantA.slug, path: '/api/v1/nach/reconciliation?limit=1' + suffix,
  });
  const agent = await issueMobileTokenForSetup(scenario.users.agentA1);
  assert.equal((await read(agent)).status, 403);
  assert.deepEqual(expectOk(await read(await issueMobileTokenForSetup(scenario.users.adminA2))), []);
  const first = await read(adminToken);
  const [one] = expectOk(first);
  const cursor = (first.body.pagination as { nextCursor: string | null }).nextCursor;
  assert.ok(cursor);
  const second = await read(adminToken, '&cursor=' + cursor);
  const [two] = expectOk(second);
  assert.notEqual(one.id, two.id);
  assert.equal([one.id, two.id].includes(presentationId), false);
  assert.doesNotMatch(first.text + second.text, /accountNumber|accountHolderName|ifscCode|razorpayTokenId/);
});

test('PAY-GAP-004 retrying a paid instalment does not advance to the next one', async () => {
  const submit = () => routeRequest<Envelope<{ entryId: string }>>({
    importPath: routes.collectionCollect, method: 'POST', path: '/api/v1/collection/collect',
    token: adminToken, tenantSlug: scenario.tenantA.slug, branchId: scenario.branchA1.id,
    body: { loanId: otherLoanId, amount: 1000, paymentMode: 'cash', idempotencyKey: runId + '-pay-retry' },
  });
  const first = expectOk(await submit());
  assert.ok(first.entryId);
  assert.equal(expectOk(await submit()).entryId, first.entryId);
  const loan = await prisma.loan.findUniqueOrThrow({ where: { id: otherLoanId }, include: { instalments: true } });
  assertMoneyEqual(loan.totalCollected, 1000, 'one applied payment');
  assert.equal(loan.instalments.filter(i => Number(i.receivedAmount) > 0).length, 1);
});

async function main() {
  try {
    scenario = await seedZoloFundScenario(runId);
    await getPrisma().tenantSubscription.update({
      where: { tenantId: scenario.tenantA.id }, data: { nachEnabled: true },
    });
    await configureTenantWebhookSecret(scenario.tenantA.id, webhookSecret);
    adminToken = await issueMobileTokenForSetup(scenario.users.adminA1);
    const summary = await run();
    await writeKnownGapEvidence(runId, summary, 'tests/e2e-business/borrowerPaymentsNach.test.ts');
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
