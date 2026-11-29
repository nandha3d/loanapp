import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { after, test } from 'node:test';
import { hash } from 'bcryptjs';
import { generateSecret, generateSync } from 'otplib';
import prisma from '@/lib/db';
import { POST as login } from '@/app/api/v1/play/auth/login/route';
import { POST as logout } from '@/app/api/v1/play/auth/logout/route';
import { GET as workspaces } from '@/app/api/v1/play/workspaces/route';
import { GET as portfolio } from '@/app/api/v1/play/portfolio/route';
import { verifyMobileToken } from '@/lib/api/v1-auth';
import { getPlayPortfolio } from '@/lib/playStaff/portfolio';
import { purgeExpiredPlayStaffSessions, revokeAllSessionsForUser } from '@/lib/playStaff/maintenance';
import { getPlayStaffAccount } from '@/lib/playStaff/session';
import { changePlayVerification, PlayVerificationConflict } from '@/lib/playStaff/verification';
import { ALL_MODULES } from '@/types/modules';

const database = new URL(process.env.DATABASE_URL ?? '');
assert.equal(database.protocol, 'mysql:');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/zolofund_play_staff_test(?:_\d+)?$/);
process.env.PLAY_STAFF_ENABLED = 'true';
process.env.TRUST_PROXY = 'true';
process.env.MOBILE_JWT_SECRET ??= 'synthetic-play-staff-test';

const origin = 'https://example.test/api/v1/play';
const password = 'synthetic-staff-test-password';
const sourceIp = `192.0.2.${1 + randomBytes(1)[0] % 254}`;

function get(path: string, token: string, headers = {}) {
  return new Request(origin + path, { headers: { Authorization: `Bearer ${token}`, ...headers } });
}

function signIn(org: string, username: string, code?: string, verifyPassword = password) {
  return login(new Request(origin + '/auth/login', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': sourceIp },
    body: JSON.stringify({ organisation: org, username, password: verifyPassword, ...(code ? { code } : {}) }),
  }));
}

async function fixture() {
  const name = `staff-${randomBytes(5).toString('hex')}`;
  const tenant = await prisma.tenant.create({ data: { name, slug: name } });
  const branch = await prisma.branch.create({
    data: { tenantId: tenant.id, name: 'Synthetic Branch', enabledModules: JSON.stringify(ALL_MODULES) },
  });
  const passwordHash = await hash(password, 4);
  const actor = await prisma.user.create({
    data: {
      tenantId: tenant.id, branchId: branch.id, role: 'superadmin',
      username: 'owner', name: 'Synthetic owner', phone: '0000000001', passwordHash,
    },
  });
  return { tenant, branch, actor, passwordHash };
}

after(async () => {
  await prisma.$disconnect();
});

test('staff password and MFA, separate audience, tenant isolation and revocation', async () => {
  const { tenant, actor, passwordHash } = await fixture();
  const secret = generateSecret();
  await prisma.user.update({ where: { id: actor.id }, data: { totpSecret: secret } });
  await prisma.user.create({
    data: { tenantId: tenant.id, role: 'developer', username: 'developer', name: 'Synthetic developer',
      phone: '0000000002', passwordHash },
  });
  const step = await signIn(tenant.slug, actor.username);
  assert.equal(step.status, 200);
  assert.deepEqual((await step.json()).data, { requiresTotp: true });
  const code = generateSync({ secret });
  assert.equal((await signIn(tenant.slug, actor.username, code, 'wrong')).status, 401);
  const signed = await signIn(tenant.slug, actor.username, code);
  assert.equal(signed.status, 200);
  const { token } = (await signed.json()).data;
  assert.equal((await signIn(tenant.slug, actor.username, code)).status, 401);
  assert.equal((await signIn(tenant.slug, 'developer')).status, 401);
  await assert.rejects(verifyMobileToken(token));
  const permitted = await workspaces(get('/workspaces', token));
  assert.equal(permitted.status, 200);
  assert.equal(permitted.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual((await permitted.json()).data.workspaces, []);
  assert.equal((await workspaces(get('/workspaces', token, { 'X-Tenant-Slug': 'other' }))).status, 401);
  assert.equal((await portfolio(get('/portfolio', token, {
    'X-Branch-Id': 'all', 'X-App-Type': 'goldloan',
  }))).status, 403);
  assert.equal((await logout(get('/auth/logout', token))).status, 200);
  assert.equal((await workspaces(get('/workspaces', token))).status, 401);

  await prisma.user.update({ where: { id: actor.id }, data: { totpSecret: null } });
  const next = (await (await signIn(tenant.slug, actor.username)).json()).data.token;
  await prisma.user.update({ where: { id: actor.id }, data: { status: 'suspended' } });
  assert.equal((await workspaces(get('/workspaces', next))).status, 401);
});

test('verification requires an independent reviewer and records scope-aware revisions', async () => {
  const { tenant, actor } = await fixture();
  const reviewer = await prisma.user.create({
    data: {
      tenantId: tenant.id, role: 'superadmin', username: 'reviewer', name: 'Synthetic reviewer',
      phone: '0000000003',
    },
  });
  const submitter = { tenantId: tenant.id, userId: actor.id, canReview: true };
  const input = { action: 'submit', revision: 0, jurisdiction: 'Test jurisdiction',
    legalEntityRef: 'test-org', classification: 'Synthetic decision', evidenceRef: 'test-proof' } as const;
  assert.deepEqual(await changePlayVerification(submitter, 'property', input), {
    status: 'pending',
    revision: 1,
    previousStatus: 'unsubmitted',
    submittedBy: actor.id,
  });
  const reject = { action: 'reject', revision: 1, decisionRef: 'test-rejection' } as const;
  await assert.rejects(changePlayVerification(submitter, 'property', reject), PlayVerificationConflict);
  await assert.rejects(changePlayVerification(submitter, 'property', input), PlayVerificationConflict);
    assert.deepEqual(
    await changePlayVerification({ ...submitter, userId: reviewer.id }, 'property', reject),
    { status: 'rejected', revision: 2, previousStatus: 'pending', submittedBy: actor.id },
  );
  assert.equal(await prisma.auditLog.count({
    where: { tenantId: tenant.id, entityType: 'play_staff_verification', entityId: 'property' },
  }), 2);
});

test('six data projections use tenant, module and branch scope with synthetic ledgers', async () => {
  const { tenant, branch, actor } = await fixture();
  const foreign = await fixture();
  const auth = (await (await signIn(tenant.slug, actor.username)).json()).data.token;
  const account = await getPlayStaffAccount(get('/workspaces', auth));
  assert.ok(account);
  const sibling = await prisma.branch.create({ data: { tenantId: tenant.id, name: 'Sibling Branch' } });
  for (const appType of ALL_MODULES) {
    const scope = { tenantId: tenant.id, branchId: branch.id, appType };
    const otherScope = { tenantId: foreign.tenant.id, branchId: foreign.branch.id, appType };
    const workspace = {
      appType, branchId: branch.id, branchName: branch.name,
      capabilities: appType === 'chitfunds' ? ['chit.records.read'] as const : ['portfolio.read'] as const,
    };
    const active = { ...workspace, capabilities: [...workspace.capabilities] };
    if (appType === 'chitfunds') {
      const makeGroup = (groupScope: typeof scope) => prisma.chitGroup.create({
        data: { ...groupScope, name: 'Synthetic group', chitValue: 1000, monthlyContrib: 100,
          totalMembers: 10, durationMonths: 10, startDate: new Date(), chitType: 'registered',
          status: 'registered', registrationNo: 'test-registration' },
      });
      const group = await makeGroup(scope);
      const otherGroup = await makeGroup(otherScope);
      const customer = await prisma.customer.create({
        data: { ...scope, customerCode: 'CH-001', name: 'Synthetic member', phone: '0000000005' },
      });
      const member = await prisma.chitMember.create({
        data: { chitGroupId: group.id, customerId: customer.id, memberNumber: 1, ticketNo: 'QA-01' },
      });
      await prisma.chitSubscription.create({
        data: { memberId: member.id, periodNumber: 1, dueDate: new Date(), dueAmount: 100, paidAmount: 50 },
      });
      await prisma.chitAuction.create({
        data: { chitGroupId: group.id, periodNumber: 1, auctionDate: new Date(), status: 'confirmed', prizeAmount: 800 },
      });
      const record = await getPlayPortfolio(account, active, { record: group.id });
      assert.ok(record && 'id' in record && record.id === group.id);
      assert.ok('members' in record && record.members[0].subscriptions.length === 1);
      assert.equal(record.auctions.length, 1);
      assert.equal(await getPlayPortfolio(account, active, { record: otherGroup.id }), null);
      assert.equal(await getPlayPortfolio(account, { ...active, branchId: sibling.id }, { record: group.id }), null);
      continue;
    }
    const makeLoan = async (loanScope: typeof scope) => {
      const customer = await prisma.customer.create({
        data: { ...loanScope, customerCode: `C-${appType}`, name: 'Synthetic customer',
          phone: '0000000004', aadharNumber: 'synthetic-identifier' },
      });
      return prisma.loan.create({
        data: { ...loanScope, customerId: customer.id, loanCode: `L-${appType}`, principal: 1000,
          deduction: 0, disbursed: 1000, frequency: 'monthly', tenure: 10, startDate: new Date(),
          perInstalment: 100, penaltyRate: 0, totalInstalments: 10, totalPayable: 1000 },
      });
    };
    const loan = await makeLoan(scope);
    const otherLoan = await makeLoan(otherScope);
    const collateral = {
      tenantId: scope.tenantId, branchId: scope.branchId, customerId: loan.customerId, loanId: loan.id,
    };
    const collateralFixtures = {
      autofinance: () => prisma.vehicle.create({
        data: {
          tenantId: scope.tenantId, appType, customerId: loan.customerId, loanId: loan.id,
          make: 'Synthetic vehicle', model: 'QA', registrationNo: 'QA-001',
        },
      }),
      goldloan: () => prisma.goldLoanCollateral.create({
        data: { ...collateral, netWeightGrams: 9, grossWeightGrams: 10, purityKarat: '22', assessedValue: 1000 },
      }),
      property: () => prisma.propertyCollateral.create({
        data: { ...collateral, propertyType: 'residential', marketValue: 10000 },
      }),
      productfinance: () => prisma.productFinanceItem.create({
        data: { ...collateral, productName: 'Synthetic durable', dealerName: 'Synthetic dealer', financedAmount: 1000 },
      }),
    };
    if (appType !== 'microlending') await collateralFixtures[appType]();
    await prisma.instalment.create({
      data: { loanId: loan.id, instalmentNo: 1, dueDate: new Date(), dueAmount: 100 },
    });
    const record = await getPlayPortfolio(account, active, { record: loan.id });
    assert.ok(record && 'id' in record && record.id === loan.id);
    assert.ok('instalments' in record && record.instalments.length === 1);
    if (appType !== 'microlending') assert.ok('collateral' in record && record.collateral);
    assert.doesNotMatch(JSON.stringify(record), /synthetic-identifier|0000000004/);
    assert.equal(await getPlayPortfolio(account, active, { record: otherLoan.id }), null);
    assert.equal(await getPlayPortfolio(account, { ...active, branchId: sibling.id }, { record: loan.id }), null);
    const otherModule = appType === 'microlending' ? 'goldloan' : 'microlending';
    assert.equal(await getPlayPortfolio(account, { ...active, appType: otherModule }, { record: loan.id }), null);
    if (appType === 'microlending') {
      const agent = await prisma.user.create({
        data: { tenantId: tenant.id, branchId: branch.id, username: 'agent', name: 'Synthetic agent',
          phone: '0000000006', role: 'agent', appType },
      });
      const agentAccount = { ...account, id: agent.id, role: agent.role };
      assert.equal(await getPlayPortfolio(agentAccount, active, { record: loan.id }), null);
      await prisma.customer.update({
        where: { id: loan.customerId, tenantId: tenant.id, appType },
        data: { agentId: agent.id },
      });
      assert.ok(await getPlayPortfolio(agentAccount, active, { record: loan.id }));
    }
  }
});

test('account deletion revokes Play and mobile tokens and maintenance purges expired sessions', async () => {
  const { tenant, actor } = await fixture();
  const now = new Date();
  const expiredAt = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);
  const futureAt = new Date(now.getTime() + 15 * 60 * 1000);

  const activeHash = randomBytes(32).toString('hex');
  const staleHash = randomBytes(32).toString('hex');
  await prisma.playStaffSession.createMany({
    data: [
      {
        tokenHash: activeHash,
        tenantId: tenant.id,
        userId: actor.id,
        accountVersion: actor.updatedAt,
        policyVersion: 'play-staff-v1',
        expiresAt: futureAt,
      },
      {
        tokenHash: staleHash,
        tenantId: tenant.id,
        userId: actor.id,
        accountVersion: actor.updatedAt,
        policyVersion: 'play-staff-v1',
        expiresAt: expiredAt,
      },
    ],
  });
  await prisma.mobileRefreshToken.create({
    data: {
      token: `refresh-${randomBytes(8).toString('hex')}`,
      userId: actor.id,
      tenantId: tenant.id,
      expiresAt: futureAt,
    },
  });

  const revoked = await prisma.$transaction((tx) =>
    revokeAllSessionsForUser(tx, { tenantId: tenant.id, userId: actor.id, now }),
  );
  assert.equal(revoked.playSessionsRevoked, 2);
  assert.equal(revoked.mobileTokensRevoked, 1);

  const purgeResult = await purgeExpiredPlayStaffSessions({ now, retentionDays: 7 });
  assert.ok(purgeResult.deleted >= 1);
  assert.equal(await prisma.playStaffSession.findUnique({ where: { tokenHash: staleHash } }), null);
  assert.ok(await prisma.playStaffSession.findUnique({ where: { tokenHash: activeHash } }));
});
