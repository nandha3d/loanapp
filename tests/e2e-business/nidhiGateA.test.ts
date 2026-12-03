import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { hash } from 'bcryptjs';
import { NextRequest } from 'next/server';
import './helpers/apiClient'; // Install the repository's server-only shim for direct route integration tests.
import prisma from '../../lib/db';
import { getNidhiEdition } from '../../lib/nidhi/edition';
import { GET as listCustomers } from '../../app/api/v1/customers/route';
import { GET as readCustomer } from '../../app/api/v1/customers/[id]/route';
import { GET as listLoans, POST as createLoan } from '../../app/api/v1/loans/route';
import { POST as renewLoan } from '../../app/api/v1/loans/[id]/renew/route';
import { POST as login } from '../../app/api/v1/auth/login/route';
import { GET as me } from '../../app/api/v1/auth/me/route';
import { GET as branches } from '../../app/api/v1/auth/me/branches/route';
import { POST as refresh } from '../../app/api/v1/auth/refresh/route';
import { POST as logout } from '../../app/api/v1/auth/logout/route';
import { POST as kycWebhook } from '../../app/api/webhooks/kyc/route';
import { POST as billingWebhook } from '../../app/api/webhooks/razorpay/route';
import { POST as collectionsWebhook } from '../../app/api/webhooks/razorpay/collections/route';
import { POST as nachWebhook } from '../../app/api/webhooks/razorpay/nach/route';

test('sandbox staff authentication, branch-scoped reads and zero financial writes on MySQL', async () => {
  const edition = getNidhiEdition();
  assert.ok(edition, 'Run against a fresh, dedicated local Nidhi sandbox.');
  try {
    assert.equal(await prisma.tenant.count(), 0, 'The sandbox database must be empty before seeding.');
    const tenantId = edition.tenantId;
    await prisma.tenant.create({ data: { id: tenantId, name: 'Synthetic demonstration', slug: 'nidhi-synthetic' } });
    const password = randomUUID();
    const owner = await prisma.user.create({ data: {
      tenantId, name: 'Synthetic Owner', username: 'synthetic-owner', phone: '0000000001',
      passwordHash: await hash(password, 10), role: 'superadmin', appType: 'microlending',
    } });
    const [north, south, unassigned] = await Promise.all(['North', 'South', 'Unassigned'].map((name) =>
      prisma.branch.create({ data: {
        tenantId, name, enabledModules: '["microlending"]', superadminId: name === 'Unassigned' ? null : owner.id,
      } }),
    ));
    const [northCustomer, southCustomer, hiddenCustomer] = await Promise.all(
      [north, south, unassigned].map((branch, index) =>
        prisma.customer.create({ data: {
          tenantId, branchId: branch.id, appType: 'microlending',
          customerCode: `SYN-${index}`, name: `Synthetic Customer ${index}`, phone: `000000000${index + 2}`,
        } }),
      ),
    );
    const southLoan = await prisma.loan.create({ data: {
      tenantId, branchId: south.id, customerId: southCustomer.id, loanCode: 'SYN-LOAN-1',
      principal: 1000, disbursed: 1000, deduction: 0, frequency: 'monthly',
      tenure: 2, perInstalment: 500, totalPayable: 1000, totalInstalments: 2, penaltyRate: 0,
      startDate: new Date('2026-12-01'), endDate: new Date('2027-02-01'),
    } });
    const request = (path: string, options?: RequestInit) => new NextRequest(new URL(path, edition.origin), options);
    const credentials = await login(request('/api/v1/auth/login', {
      method: 'POST', body: JSON.stringify({ username: owner.username, password, tenantSlug: 'nidhi-synthetic' }),
    }));
    assert.equal(credentials.status, 200, await credentials.clone().text());
    const { data: session } = await credentials.json();
    assert.equal(session.user.edition, 'NIDHI_CORE');
    assert.equal(session.user.productName, 'NidhiCore Finance');
    assert.deepEqual(session.user.enabledModules, ['customers', 'loans']);
    assert.equal(session.user.capabilities.loanOrigination, false);

    const headers = { authorization: `Bearer ${session.token}`, 'x-branch-id': south.id };
    const customers = await listCustomers(request('/api/v1/customers', { headers }));
    assert.equal(customers.status, 200, await customers.clone().text());
    assert.deepEqual((await customers.json()).data.map((row: { id: string }) => row.id), [southCustomer.id]);
    for (const customer of [northCustomer, hiddenCustomer]) {
      const denied = await readCustomer(request(`/api/v1/customers/${customer.id}`, { headers }), {
        params: Promise.resolve({ id: customer.id }),
      });
      assert.equal(denied.status, 404);
    }
    const loans = await listLoans(request('/api/v1/loans', { headers }));
    assert.equal(loans.status, 200, await loans.clone().text());
    assert.deepEqual((await loans.json()).data.map((row: { id: string; principalDisplay: string }) =>
      [row.id, row.principalDisplay]), [[southLoan.id, '₹1,000']]);
    const profile = await me(request('/api/v1/auth/me', { headers }));
    assert.equal(profile.status, 200, await profile.clone().text());
    assert.equal((await profile.json()).data.capabilities.payouts, false);
    const branchList = await branches(request('/api/v1/auth/me/branches', { headers }));
    assert.deepEqual((await branchList.json()).data.branches.map((branch: { id: string }) => branch.id), [north.id, south.id]);

    for (const values of [{ 'x-branch-id': 'all' }, { 'x-branch-id': unassigned.id }, { 'x-app-type': 'chitfunds' }]) {
      const denied = await listCustomers(request('/api/v1/customers', { headers: { ...headers, ...values } }));
      assert.equal(denied.status, 403);
    }
    const origination = await createLoan(request('/api/v1/loans', { method: 'POST', headers }));
    assert.equal(origination.status, 404);
    const renewal = await renewLoan(request(`/api/v1/loans/${southLoan.id}/renew`, { method: 'POST', headers }), {
      params: Promise.resolve({ id: southLoan.id }),
    });
    assert.equal(renewal.status, 404);
    assert.equal(await prisma.loan.count({ where: { tenantId, appType: 'microlending' } }), 1);
    assert.equal(await prisma.accountEntry.count({ where: { tenantId, appType: 'microlending' } }), 0);
    assert.equal(await prisma.journalEntry.count({ where: { tenantId, appType: 'microlending' } }), 0);

    for (const [handler, path] of [
      [kycWebhook, '/api/webhooks/kyc'],
      [billingWebhook, '/api/webhooks/razorpay'],
      [collectionsWebhook, '/api/webhooks/razorpay/collections'],
      [nachWebhook, '/api/webhooks/razorpay/nach'],
    ] as const) {
      const response = await handler(request(path, { method: 'POST', body: 'synthetic' }));
      assert.equal(response.status, 404, path);
    }
    const attempts = await Promise.all([1, 2].map(() => refresh(request('/api/v1/auth/refresh', {
      method: 'POST', body: JSON.stringify({ refreshToken: session.refreshToken }),
    }))));
    assert.deepEqual(attempts.map((response) => response.status).sort(), [200, 401]);
    const rotated = attempts.find((response) => response.status === 200);
    assert.ok(rotated);
    assert.equal(await prisma.mobileRefreshToken.count({ where: { tenantId, userId: owner.id, revokedAt: null } }), 1);
    const { data: nextSession } = await rotated.json();
    const nextHeaders = { ...headers, authorization: `Bearer ${nextSession.token}` };
    assert.equal((await logout(request('/api/v1/auth/logout', { method: 'POST', headers: nextHeaders }))).status, 200);
    assert.equal((await listCustomers(request('/api/v1/customers', { headers: nextHeaders }))).status, 401);
    const invalidLogout = await logout(request('/api/v1/auth/logout', {
      method: 'POST', headers: { authorization: 'Bearer invalid-token' },
    }));
    assert.equal(invalidLogout.status, 401);

    await prisma.user.update({ where: { id: owner.id }, data: { status: 'inactive' } });
    assert.equal((await listCustomers(request('/api/v1/customers', { headers }))).status, 401);
  } finally {
    await prisma.$disconnect();
  }
});
