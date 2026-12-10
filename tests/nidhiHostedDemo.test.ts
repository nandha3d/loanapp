import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy';
import {
  clearRecentDemoEgressEvents,
  listRecentDemoEgressEvents,
  recordNidhiDemoEgressSuppressed,
  shouldSuppressLiveEgress,
} from '../lib/nidhi/demoEgressSink';
import {
  formatCsvRows,
  isNidhiDemoMutationPermitted,
  NIDHI_SAFE_READ_POST_ACTIONS,
  withNidhiDemoCsvWatermark,
} from '../lib/nidhi/demoGuards';
import {
  getNidhiCustomerProfile,
  getNidhiEdition,
  getNidhiHostedProfile,
  isNidhiCustomerHttpRoute,
  isNidhiSandboxLedgerWriteAllowed,
  isNidhiSandboxRoute,
  isNidhiSandboxRuntimeAllowed,
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_MEMBERS_API_PATH,
  NIDHI_HEALTH_PATH,
} from '../lib/nidhi/edition';

const hostedBase: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  DEPLOYMENT_EDITION: 'NIDHI_CORE',
  NIDHI_ENVIRONMENT: 'sandbox',
  NIDHI_TENANT_ID: 'hosted-synthetic-nidhi',
  NIDHI_CUSTOMER_WORKSPACE: 'hosted_demo',
  NIDHI_HOSTED_ORIGIN: 'https://demo.nidhicore.synthetic.test',
  NIDHI_ORIGIN: 'https://demo.nidhicore.synthetic.test',
  NIDHI_HOSTED_DB_HOST_ALLOWLIST: 'db,db-ro',
  NIDHI_DEMO_MODE: 'read_only',
  DATABASE_URL: 'mysql://nidhi_demo:secret@db:3306/nidhi_sandbox_hosted',
  NIDHI_HEALTH_TOKEN: 'health-probe-token-fixture',
};

test('DEMO-001: hosted_demo profile validates strict HTTPS, DB allowlist, and fails closed', () => {
  const ro = getNidhiHostedProfile(hostedBase);
  assert.ok(ro);
  assert.equal(ro.workspace, 'hosted_demo');
  assert.equal(ro.demoMode, 'read_only');
  assert.equal(ro.productionExecutionDisabled, true);
  assert.equal(getNidhiEdition(hostedBase)?.tenantId, 'hosted-synthetic-nidhi');
  assert.equal(getNidhiCustomerProfile(hostedBase)?.workspace, 'hosted_demo');

  const interactive = getNidhiHostedProfile({ ...hostedBase, NIDHI_DEMO_MODE: 'interactive' });
  assert.equal(interactive?.demoMode, 'interactive');

  assert.equal(isNidhiSandboxRuntimeAllowed(hostedBase), true);
  assert.equal(isNidhiSandboxLedgerWriteAllowed(hostedBase), false);
  assert.equal(isNidhiSandboxLedgerWriteAllowed({ ...hostedBase, NIDHI_DEMO_MODE: 'interactive' }), true);

  // Local profile continues to reject NODE_ENV=production
  assert.equal(getNidhiCustomerProfile({
    NODE_ENV: 'production',
    DEPLOYMENT_EDITION: 'NIDHI_CORE',
    NIDHI_ENVIRONMENT: 'sandbox',
    NIDHI_TENANT_ID: 'local-t',
    NIDHI_CUSTOMER_WORKSPACE: 'local_demo',
    NIDHI_ORIGIN: 'http://127.0.0.1:3000',
    DATABASE_URL: 'mysql://root@127.0.0.1:3307/nidhi_sandbox_local',
  }), null);

  for (const invalid of [
    { DEPLOYMENT_EDITION: 'ZOLOFUND' },
    { DEPLOYMENT_EDITION: undefined },
    { NIDHI_ENVIRONMENT: 'production' },
    { NIDHI_TENANT_ID: '' },
    { NIDHI_TENANT_ID: '  bad-space  ' },
    { NIDHI_HOSTED_ORIGIN: 'http://demo.nidhicore.synthetic.test' },
    { NIDHI_HOSTED_ORIGIN: 'https://demo.nidhicore.synthetic.test/subpath' },
    { NIDHI_ORIGIN: 'https://other.synthetic.test' },
    { NIDHI_HOSTED_DB_HOST_ALLOWLIST: '*' },
    { NIDHI_HOSTED_DB_HOST_ALLOWLIST: 'other-db' },
    { DATABASE_URL: 'mysql://nidhi_demo:secret@db:3306/zolofund_prod' },
    { DATABASE_URL: 'postgres://nidhi_demo:secret@db:3306/nidhi_sandbox_hosted' },
    { NIDHI_DEMO_MODE: 'production' },
    { NIDHI_DEMO_MODE: undefined },
  ]) {
    assert.throws(() => getNidhiHostedProfile({ ...hostedBase, ...invalid }), /NIDHI_EDITION_CONFIG_INVALID/);
    assert.throws(() => getNidhiEdition({ ...hostedBase, ...invalid }), /NIDHI_EDITION_CONFIG_INVALID/);
  }
});

test('DEMO-001/004: hosted proxy enforces origin, health check privacy, and blocks engineering routes', async () => {
  const prev = { ...process.env };
  try {
    Object.assign(process.env, hostedBase);
    const hostedHost = new URL(hostedBase.NIDHI_HOSTED_ORIGIN!).host;

    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_APP_PATH, 'GET'), true);
    assert.equal(isNidhiCustomerHttpRoute(NIDHI_CUSTOMER_APP_PATH, 'GET'), true);
    assert.equal(isNidhiCustomerHttpRoute('/nidhi/activation', 'GET'), false);
    assert.equal(isNidhiCustomerHttpRoute('/api/nidhi/operations', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/loans', 'POST'), false);

    // Allowed hosted customer route on exact host
    const appRes = await proxy(new NextRequest(`${hostedBase.NIDHI_HOSTED_ORIGIN}${NIDHI_CUSTOMER_APP_PATH}`, {
      headers: { host: hostedHost },
    }));
    assert.equal(appRes.status, 200);

    // Mismatched host denied
    const badHostRes = await proxy(new NextRequest(`https://evil.invalid${NIDHI_CUSTOMER_APP_PATH}`, {
      headers: { host: 'evil.invalid' },
    }));
    assert.equal(badHostRes.status, 404);

    // Engineering route denied
    const engRes = await proxy(new NextRequest(`${hostedBase.NIDHI_HOSTED_ORIGIN}/nidhi/activation`, {
      headers: { host: hostedHost },
    }));
    assert.equal(engRes.status, 404);

    // Private health check: proxied request without token denied; loopback or valid token allowed
    const publicHealthDenied = await proxy(new NextRequest(`${hostedBase.NIDHI_HOSTED_ORIGIN}${NIDHI_HEALTH_PATH}`, {
      headers: { host: hostedHost, 'x-forwarded-for': '203.0.113.10' },
    }));
    assert.equal(publicHealthDenied.status, 404);

    const tokenHealthOk = await proxy(new NextRequest(`${hostedBase.NIDHI_HOSTED_ORIGIN}${NIDHI_HEALTH_PATH}`, {
      headers: {
        host: hostedHost,
        'x-forwarded-for': '203.0.113.10',
        'x-nidhi-health-token': hostedBase.NIDHI_HEALTH_TOKEN!,
      },
    }));
    assert.equal(tokenHealthOk.status, 200);

    const containerHealthOk = await proxy(new NextRequest(`http://127.0.0.1:3000${NIDHI_HEALTH_PATH}`, {
      headers: { host: '127.0.0.1:3000' },
    }));
    assert.equal(containerHealthOk.status, 200);

    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_MEMBERS_API_PATH, 'POST'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_MEMBERS_API_PATH, 'DELETE'), false);
  } finally {
    process.env = prev;
  }
});

test('DEMO-006: read-only viewer allows safe read POSTs and denies every mutation', () => {
  const viewerWorkspace = { isReadOnlyViewer: true };
  const interactiveWorkspace = { isReadOnlyViewer: false };

  for (const safeAction of NIDHI_SAFE_READ_POST_ACTIONS) {
    assert.equal(isNidhiDemoMutationPermitted(viewerWorkspace, safeAction), true);
  }

  for (const mutation of [
    'submitMembership',
    'approveMembership',
    'proposeShareTerms',
    'allotShares',
    'applyDeposit',
    'fundFixedDeposit',
    'postRdReceipt',
    'sanctionLoan',
    'fundLoan',
    'postCashCollection',
    'reverseCollection',
    'executeDayClose',
    'requestPeriodChange',
    'recordPolicyDecision',
    'evaluateApproval',
    'inviteStaff',
    'updateCompanyProfile',
    'changePassword',
    '',
  ]) {
    assert.equal(isNidhiDemoMutationPermitted(viewerWorkspace, mutation), false, `viewer must reject ${mutation}`);
    assert.equal(isNidhiDemoMutationPermitted(interactiveWorkspace, mutation), true);
  }
});

test('DEMO-004: CSV export watermark prepends demo notice and preserves formula escaping', () => {
  const body = formatCsvRows(['member', 'name'], [['M-1', '=cmd|calc']]);
  const watermarked = withNidhiDemoCsvWatermark(body, { mode: 'hosted_demo:read_only', asOf: '2026-12-10' });
  const lines = watermarked.split('\r\n');
  assert.equal(lines[0], '"WATERMARK","DEMO / NOT FOR FINANCIAL USE","MODE","hosted_demo:read_only","AS_OF","2026-12-10"');
  assert.equal(lines[1], '"member","name"');
  assert.equal(lines[2], '"M-1","\'=cmd|calc"');
});

test('DEMO-007: egress sink suppresses live notifications under NIDHI_CORE', async () => {
  const req = createRequire(import.meta.url);
  const NodeModule = req('node:module') as { _resolveFilename: (request: string, ...args: unknown[]) => string };
  const origResolve = NodeModule._resolveFilename;
  NodeModule._resolveFilename = function (request: string, ...args: unknown[]) {
    if (request === 'server-only') return req.resolve('./e2e-business/helpers/serverOnlyShim.cjs');
    return origResolve.call(this, request, ...args);
  };
  const { notify } = await import('../lib/notify/events');
  const prev = { ...process.env };
  try {
    clearRecentDemoEgressEvents();
    assert.equal(shouldSuppressLiveEgress({ DEPLOYMENT_EDITION: 'ZOLOFUND' }), false);
    Object.assign(process.env, hostedBase);
    assert.equal(shouldSuppressLiveEgress(), true);

    const rec = await recordNidhiDemoEgressSuppressed({
      tenantId: 'hosted-synthetic-nidhi',
      channel: 'email_recovery',
      event: 'nidhi_password_reset',
      entityType: 'user',
      entityId: 'u-1',
      persistAudit: false,
    });
    assert.equal(rec.channel, 'email_recovery');

    await notify({
      tenantId: 'hosted-synthetic-nidhi',
      event: 'loan_disbursed',
      phone: '9000001001',
      email: 'member@synthetic.test',
      data: { name: 'Synthetic', loanCode: 'DEMO-LN-001', amount: '50000', firstDue: '2027-01-10' },
      meta: { entityType: 'loan', entityId: 'ln-1', branchId: 'br-1' },
    });

    const events = listRecentDemoEgressEvents();
    assert.equal(events.length, 2);
    assert.equal(events[1].channel, 'notify_unified');
    assert.equal(events[1].event, 'loan_disbursed');
  } finally {
    clearRecentDemoEgressEvents();
    process.env = prev;
    NodeModule._resolveFilename = origResolve;
  }
});
