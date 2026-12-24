import assert from 'node:assert/strict';
import { disconnectTestDb, getPrisma, getRunId } from './helpers/testDb';
import { cleanupRunData } from './helpers/cleanup';
import { seedZoloFundScenario } from './helpers/seedZoloFund';
import { issueMobileTokenForSetup } from './helpers/authTokens';
import { expectOk, routeRequest, type Envelope } from './helpers/apiClient';

async function main() {
  const id = getRunId();
  const db = getPrisma();
  const fixture = await seedZoloFundScenario(id);
  const tenantId = fixture.tenantA.id;
  const admin = fixture.users.adminA1;
  try {
    const path = '/api/v1/module-requests';
    type Book = { available: string[]; history: Array<{ status: string; appType: string }> };
    const request = (token: string, appType?: string) => routeRequest<Envelope<Book>>({
      token, path, importPath: '../../../app/api/v1/module-requests/route.ts',
      method: appType ? 'POST' : 'GET', body: appType ? { appType } : undefined,
    });
    const originalToken = await issueMobileTokenForSetup(admin);
    await db.user.update({ where: { id: admin.id, tenantId }, data: { role: 'superadmin' } });
    const token = await issueMobileTokenForSetup({ ...admin, role: 'superadmin' });
    assert.equal((await request(token)).status, 403);
    const { setSetting } = await import('../../lib/tenant');
    await setSetting(tenantId, 'mobile_module_requests', '1');
    assert.equal((await request(originalToken)).status, 403);
    assert.equal((await request(token, 'microlending')).status, 409);
    const results = await Promise.all([request(token, 'goldloan'), request(token, 'goldloan')]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    const pending = expectOk(await request(token));
    assert.equal(pending.history.length, 1);
    assert.equal(pending.history[0].status, 'pending');
    assert.equal(pending.available.includes('goldloan'), false);
    for (const status of ['rejected', 'approved']) {
      await db.moduleRequest.updateMany({ where: { tenantId, requestedById: admin.id }, data: { status } });
      assert.equal(expectOk(await request(token)).history[0].status, status);
    }
    console.log('Module requests: flags, authorization, concurrent submission and refresh passed');
  } finally {
    await db.moduleRequest.deleteMany({ where: { tenantId } });
    await cleanupRunData(id);
    await disconnectTestDb();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
