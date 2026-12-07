import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NextRequest } from 'next/server';
import { proxy } from '../proxy';
import { authorizeCron } from '../lib/cronAuth';
import { issueMobileToken, requireMobileContext, verifyMobileToken } from '../lib/api/v1-auth';
import { disburseFromAgent, disburseFromBranch } from '../lib/wallet';
import { runNidhiLedgerTransaction } from '../lib/accounting/nidhiLedger';
import {
  getNidhiCustomerProfile, getNidhiEdition, hasNidhiSandboxCapability, isNidhiSandboxRoute,
  NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_APPROVALS_PATH,
  NIDHI_CUSTOMER_COLLECTIONS_API_PATH, NIDHI_CUSTOMER_COLLECTIONS_PATH,
  NIDHI_CUSTOMER_COMPANY_API_PATH, NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPLIANCE_PATH,
  NIDHI_CUSTOMER_CONTEXT_PATH, NIDHI_CUSTOMER_DEPOSITS_API_PATH, NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_FINANCE_API_PATH,
  NIDHI_CUSTOMER_GOVERNANCE_API_PATH,
  NIDHI_CUSTOMER_LENDING_API_PATH, NIDHI_CUSTOMER_LENDING_PATH,
  NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_MEMBERS_PATH,
  NIDHI_CUSTOMER_PROFILE_API_PATH, NIDHI_CUSTOMER_PROFILE_PATH,
  NIDHI_CUSTOMER_SHARES_API_PATH, NIDHI_CUSTOMER_SHARES_PATH,
  NIDHI_CUSTOMER_STAFF_API_PATH, NIDHI_CUSTOMER_STAFF_PATH,
  NIDHI_CUSTOMER_TELLER_API_PATH, NIDHI_CUSTOMER_TELLER_PATH,
} from '../lib/nidhi/edition';
import { assessNidhiPolicy, type NidhiPolicyFacts, type NidhiPolicyVersion } from '../lib/nidhi/policy';

const sandbox = {
  DEPLOYMENT_EDITION: 'NIDHI_CORE',
  NIDHI_ENVIRONMENT: 'sandbox',
  NIDHI_TENANT_ID: 'synthetic-company',
  NIDHI_ORIGIN: 'http://127.0.0.1:3100',
  DATABASE_URL: 'mysql://test@127.0.0.1/nidhi_sandbox_test',
  MOBILE_JWT_SECRET: 'local-fixture-only-mobile-signing-secret',
};

test('edition requires explicit local configuration', () => {
  assert.equal(getNidhiEdition({}), null);
  assert.equal(getNidhiEdition({ DEPLOYMENT_EDITION: 'ZOLOFUND' }), null);
  assert.equal(getNidhiEdition(sandbox)?.tenantId, sandbox.NIDHI_TENANT_ID);
  for (const mismatch of [
    { DEPLOYMENT_EDITION: undefined },
    { DEPLOYMENT_EDITION: 'UNKNOWN' },
    { NIDHI_ENVIRONMENT: 'production' },
    { NIDHI_TENANT_ID: '' },
    { NIDHI_ORIGIN: 'https://outside.example' },
    { DATABASE_URL: 'mysql://test@localhost/loanapp' },
    { DATABASE_URL: 'mysql://test@db.example/nidhi_sandbox_test' },
  ]) {
    assert.throws(() => getNidhiEdition({ ...sandbox, ...mismatch }), /NIDHI_EDITION_CONFIG_INVALID/);
  }
});

test('customer workspace requires a local Nidhi profile and explicit opt-in', () => {
  const local = { ...sandbox, NODE_ENV: 'test', NIDHI_CUSTOMER_WORKSPACE: 'local_demo' };
  assert.equal(getNidhiCustomerProfile(local)?.workspace, 'local_demo');
  assert.equal(getNidhiCustomerProfile(sandbox), null);
  assert.equal(getNidhiCustomerProfile({ ...local, NODE_ENV: 'production' }), null);
  assert.equal(getNidhiCustomerProfile({ ...local, NIDHI_CUSTOMER_WORKSPACE: 'uat' }), null);
  assert.equal(getNidhiCustomerProfile({ NODE_ENV: 'test', NIDHI_CUSTOMER_WORKSPACE: 'local_demo' }), null);
  assert.throws(() => getNidhiCustomerProfile({ ...local, NIDHI_ORIGIN: 'https://outside.example' }), /NIDHI_EDITION_CONFIG_INVALID/);
});

test('sandbox routes, direct financial services and stale tokens fail closed', async () => {
  const previous = { ...process.env };
  const claims = { tenantId: sandbox.NIDHI_TENANT_ID, appType: 'microlending', branchId: 'b1', role: 'admin', userId: 'u1' };
  try {
    process.env = { MOBILE_JWT_SECRET: sandbox.MOBILE_JWT_SECRET };
    const legacy = await issueMobileToken(claims);
    process.env = { ...sandbox };
    await assert.rejects(verifyMobileToken(legacy));
    await assert.rejects(issueMobileToken({ ...claims, appType: 'goldloan' }), /NIDHI_SCOPE_DENIED/);
    await assert.rejects(issueMobileToken({ ...claims, tenantId: 'foreign' }), /NIDHI_SCOPE_DENIED/);
    await assert.rejects(issueMobileToken({ ...claims, role: 'developer' }), /NIDHI_SCOPE_DENIED/);
    const token = await issueMobileToken(claims);
    assert.deepEqual(await verifyMobileToken(token), claims);
    assert.equal(isNidhiSandboxRoute('/api/v1/loans', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/maturities', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/maturities', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/accrual-corrections', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/accrual-corrections', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/settlements', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/settlements', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/payouts', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/payouts', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/banking', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/banking', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/share-lifecycle', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/share-lifecycle', 'POST'), false);
    assert.equal(isNidhiSandboxRoute('/nidhi', 'GET'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_CONTEXT_PATH, 'GET'), false);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_STAFF_PATH, 'GET'), false);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_STAFF_API_PATH, 'POST'), false);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_COMPANY_API_PATH, 'GET'), false);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_PROFILE_API_PATH, 'POST'), false);
    process.env.NODE_ENV = 'test';
    process.env.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_CONTEXT_PATH, 'GET'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_CONTEXT_PATH, 'POST'), false);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_CONTEXT_PATH + '/extra', 'GET'), false);
    for (const p of [NIDHI_CUSTOMER_MEMBERS_PATH, NIDHI_CUSTOMER_SHARES_PATH, NIDHI_CUSTOMER_DEPOSITS_PATH, NIDHI_CUSTOMER_LENDING_PATH, NIDHI_CUSTOMER_COLLECTIONS_PATH, NIDHI_CUSTOMER_TELLER_PATH, NIDHI_CUSTOMER_ACCOUNTING_PATH, NIDHI_CUSTOMER_APPROVALS_PATH, NIDHI_CUSTOMER_COMPLIANCE_PATH, NIDHI_CUSTOMER_STAFF_PATH, NIDHI_CUSTOMER_COMPANY_PATH, NIDHI_CUSTOMER_PROFILE_PATH]) {
      assert.equal(isNidhiSandboxRoute(p, 'GET'), true);
      assert.equal(isNidhiSandboxRoute(p, 'POST'), false);
    }
    for (const api of [NIDHI_CUSTOMER_MEMBERS_API_PATH, NIDHI_CUSTOMER_SHARES_API_PATH, NIDHI_CUSTOMER_DEPOSITS_API_PATH, NIDHI_CUSTOMER_LENDING_API_PATH, NIDHI_CUSTOMER_COLLECTIONS_API_PATH, NIDHI_CUSTOMER_TELLER_API_PATH, NIDHI_CUSTOMER_FINANCE_API_PATH, NIDHI_CUSTOMER_GOVERNANCE_API_PATH, NIDHI_CUSTOMER_STAFF_API_PATH, NIDHI_CUSTOMER_COMPANY_API_PATH, NIDHI_CUSTOMER_PROFILE_API_PATH]) {
      assert.equal(isNidhiSandboxRoute(api, 'GET'), true);
      assert.equal(isNidhiSandboxRoute(api, 'POST'), true);
      assert.equal(isNidhiSandboxRoute(api, 'DELETE'), false);
    }
    const customerHeaders = { host: new URL(sandbox.NIDHI_ORIGIN).host };
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_APP_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_MEMBERS_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_SHARES_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_DEPOSITS_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_LENDING_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_COLLECTIONS_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_TELLER_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_ACCOUNTING_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_APPROVALS_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_COMPLIANCE_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_STAFF_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_COMPANY_PATH, { headers: customerHeaders }))).status, 200);
    assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + NIDHI_CUSTOMER_PROFILE_PATH, { headers: customerHeaders }))).status, 200);
    for (const path of ['/nidhi', '/nidhi/operations', '/api/v1/customers', '/microlending/loans']) {
      assert.equal((await proxy(new NextRequest(sandbox.NIDHI_ORIGIN + path, { headers: customerHeaders }))).status, 404, path);
    }
    const workbenchPost = new NextRequest(sandbox.NIDHI_ORIGIN + '/api/nidhi/operations', { method: 'POST', headers: customerHeaders });
    assert.equal((await proxy(workbenchPost)).status, 404);
    delete process.env.NIDHI_CUSTOMER_WORKSPACE;
    assert.equal(isNidhiSandboxRoute('/nidhi/forgot-password', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/nidhi/reset-password', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/nidhi/staff', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/nidhi/activation', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/nidhi/policy', 'GET'), true);
    assert.equal(isNidhiSandboxRoute('/api/nidhi/policy/approve', 'POST'), true);
    assert.equal(isNidhiSandboxRoute('/api/nidhi/auth/password-reset', 'POST'), true);
    assert.equal(isNidhiSandboxRoute('/api/nidhi/staff', 'POST'), true);
    assert.equal(isNidhiSandboxRoute('/api/nidhi/activation', 'POST'), true);
    assert.equal(isNidhiSandboxRoute('/api/auth/callback/credentials', 'POST'), true);
    assert.equal(hasNidhiSandboxCapability('loansRead'), true);
    for (const key of ['loanOrigination', 'settlement', 'payouts', 'toString', 'unknown']) {
      assert.equal(hasNidhiSandboxCapability(key), false);
    }

    const blocked = [
      ['POST', '/api/v1/loans'],
      ['POST', '/api/v1/loans/old/renew'],
      ['POST', '/api/v1/approvals/old/approve'],
      ['GET', '/api/v1/chits'],
      ['GET', '/api/v1/vehicles'],
      ['GET', '/api/v1/gold/config'],
      ['GET', '/goldloan/dashboard'],
      ['GET', '/property/dashboard'],
      ['POST', '/microlending/approvals'],
      ['POST', '/nidhi'],
      ['POST', '/nidhi/login'],
      ['POST', '/nidhi/policy'],
      ['GET', '/api/nidhi/policy/approve'],
      ['GET', '/api/nidhi/operations'],
      ['GET', '/api/nidhi/dividends'],
      ['POST', '/nidhi/dividends'],
      ['POST', '/nidhi/forgot-password'],
      ['POST', '/nidhi/reset-password'],
      ['POST', '/nidhi/staff'],
      ['POST', '/nidhi/activation'],
      ['GET', '/api/nidhi/auth/password-reset'],
      ['GET', '/api/nidhi/staff'],
      ['GET', '/api/nidhi/activation'],
      ['POST', '/api/nidhi/ledger/post'],
      ['POST', '/api/nidhi/ledger/reverse'],
      ['POST', '/api/nidhi/ledger/outbox'],
      ['GET', '/api/nidhi/ledger/reconciliation'],
      ['GET', '/api/auth/signin/google'],
      ['POST', '/api/auth/callback/firebase'],
      ['POST', '/api/webhooks/razorpay'],
      ['GET', '/api/cron/npa-classify'],
      ['POST', '/api/v1/auth/google'],
      ['GET', '/api/v1/play/portfolio'],
    ];
    for (const [method, path] of blocked) {
      const req = new NextRequest(sandbox.NIDHI_ORIGIN + path, {
        method, headers: { authorization: `Bearer ${token}`, 'next-action': 'test-action' },
      });
      assert.equal((await proxy(req)).status, 404, `${method} ${path}`);
      if (path.startsWith('/api/v1/')) assert.equal((await requireMobileContext(req)).response?.status, 404);
    }
    const foreignHost = new NextRequest(sandbox.NIDHI_ORIGIN + '/api/v1/loans', {
      headers: { 'x-forwarded-host': 'foreign.example' },
    });
    assert.equal((await proxy(foreignHost)).status, 404);
    assert.equal(authorizeCron(new Request(sandbox.NIDHI_ORIGIN))?.status, 404);
    const funding = { tenantId: claims.tenantId, appType: claims.appType, loanId: 'l1', amount: 100 };
    await assert.rejects(disburseFromAgent({} as never, { ...funding, agentId: 'u1' }), /NIDHI_LEGACY_LOAN_FUNDING_DISABLED/);
    await assert.rejects(disburseFromBranch({} as never, { ...funding, branchId: 'b1' }), /NIDHI_LEGACY_LOAN_FUNDING_DISABLED/);
    process.env = { MOBILE_JWT_SECRET: sandbox.MOBILE_JWT_SECRET };
    await assert.rejects(runNidhiLedgerTransaction(async () => assert.fail('legacy execution')), /NIDHI_LEDGER_DISABLED/);
    process.env = { ...sandbox, NODE_ENV: 'production' };
    await assert.rejects(runNidhiLedgerTransaction(async () => assert.fail('production execution')), /NIDHI_LEDGER_DISABLED/);
    process.env = { MOBILE_JWT_SECRET: sandbox.MOBILE_JWT_SECRET };
    await assert.rejects(verifyMobileToken(token));
  } finally {
    process.env = previous;
  }
});

const asOf = new Date('2026-12-03T00:00:00Z');
const scope = { tenantId: 'synthetic-company', appType: 'microlending', branchId: 'b1', subjectId: 'member-1' };
const policy: NidhiPolicyVersion = {
  id: 'fixture-v1', tenantId: scope.tenantId, status: 'APPROVED', makerId: 'maker', checkerId: 'checker',
  evidenceHash: 'a'.repeat(64), appliesFrom: new Date('2026-11-01'), appliesUntil: new Date('2027-01-01'),
};
const facts: NidhiPolicyFacts = {
  ...scope, ref: 'synthetic-facts-1', command: 'openDeposit', policyVersionId: policy.id,
  observedAt: new Date('2026-12-01'), validUntil: new Date('2026-12-04'),
  rules: { N01: 'PASS', N02: 'PASS', N03: 'PASS', N04: 'PASS', N05: 'PASS', N07: 'PASS', N13: 'PASS' },
};

test('versioned policy review evaluates only scoped, current, independently approved evidence', () => {
  const evaluate = (version: NidhiPolicyVersion | null, evidence: NidhiPolicyFacts | null) =>
    assessNidhiPolicy('openDeposit', scope, version, evidence, asOf);
  const valid = evaluate(policy, facts);
  assert.equal(valid.status, 'ALLOW');
  assert.equal(valid.executionAllowed, false);
  assert.equal(valid.policyVersionId, policy.id);
  assert.equal(valid.factsRef, facts.ref);
  assert.equal(evaluate(null, facts).reason, 'APPROVAL_REQUIRED');
  assert.equal(evaluate({ ...policy, checkerId: policy.makerId }, facts).reason, 'APPROVAL_REQUIRED');
  assert.equal(evaluate({ ...policy, appliesUntil: asOf }, facts).reason, 'APPROVAL_REQUIRED');
  assert.equal(evaluate({ ...policy, evidenceHash: '' }, facts).reason, 'APPROVAL_REQUIRED');
  assert.equal(evaluate({ ...policy, status: 'REVOKED' }, facts).reason, 'APPROVAL_REQUIRED');
  assert.equal(evaluate({ ...policy, tenantId: 'foreign' }, facts).reason, 'SCOPE_MISMATCH');
  assert.equal(evaluate(policy, { ...facts, branchId: 'foreign' }).reason, 'SCOPE_MISMATCH');
  assert.equal(evaluate(policy, { ...facts, validUntil: asOf }).reason, 'FACTS_REQUIRED');
  assert.equal(evaluate(policy, { ...facts, policyVersionId: 'different-v1' }).reason, 'FACTS_REQUIRED');
  assert.deepEqual(evaluate(policy, { ...facts, rules: { ...facts.rules, N02: 'UNRESOLVED' } }).rules, ['N02']);
  assert.equal(evaluate(policy, { ...facts, rules: { ...facts.rules, N04: 'FAIL' } }).status, 'DENY');
});

test('origination bars are distinct from review for existing obligations', () => {
  const factsWithBar: NidhiPolicyFacts = { ...facts, rules: { ...facts.rules, N01: 'FAIL' } };
  assert.equal(assessNidhiPolicy('openDeposit', scope, policy, factsWithBar, asOf).status, 'DENY');
  const repayment = { ...factsWithBar, command: 'repayLoan' as const, existingObligation: true };
  assert.equal(assessNidhiPolicy('repayLoan', scope, policy, repayment, asOf).status, 'ALLOW');
  assert.equal(assessNidhiPolicy('repayLoan', scope, policy, { ...repayment, existingObligation: false }, asOf).reason,
    'OBLIGATION_UNVERIFIED');
  for (const command of ['originateUnsecuredLoan', 'openCurrentAccount', 'repledgeMemberSecurity', 'acceptPublicDeposit']) {
    assert.equal(assessNidhiPolicy(command, scope, policy, facts, asOf).reason, 'PROHIBITED_COMMAND');
  }
  assert.equal(assessNidhiPolicy('toString', scope, policy, facts, asOf).reason, 'UNKNOWN_COMMAND');
});


test('member and deposit reads coexist with sandbox previews and default-deny posting', () => {
  for (const path of ['/api/v1/nidhi/members', '/api/v1/nidhi/deposits', '/api/v1/nidhi/deposits/example/schedule']) {
    assert.equal(isNidhiSandboxRoute(path, 'GET'), true);
    assert.equal(isNidhiSandboxRoute(path, 'POST'), false);
  }
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/loans/quote', 'POST'), true);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/loans/disburse', 'POST'), false);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/collections/post', 'POST'), false);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/members/example/approve', 'POST'), false);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/shares/applications', 'POST'), false);
});
