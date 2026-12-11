import assert from 'node:assert/strict';
import { openSetup, sealSetup } from '../lib/twoFactorToken';

process.env.MOBILE_JWT_SECRET = 'test-secret-for-two-factor-token';
const claims = { tenantId: 'tenant-a', userId: 'user-a', version: '2026-09-26T00:00:00.000Z', secret: 'TOPSECRET' };
async function main() {
  const token = await sealSetup(claims);
  assert.equal(await openSetup(token, claims), claims.secret);
  await assert.rejects(openSetup(token, { ...claims, tenantId: 'tenant-b' }));
  await assert.rejects(openSetup(`${token}x`, claims));
  const customerClaims = { ...claims, purpose: 'nidhi-customer' } as const;
  const customerToken = await sealSetup(customerClaims);
  assert.equal(await openSetup(customerToken, customerClaims), claims.secret);
  await assert.rejects(openSetup(token, customerClaims));
  await assert.rejects(openSetup(customerToken, claims));
  const hostedClaims = { ...claims, purpose: 'nidhi-hosted-invite', version: 'first-invitation-digest' } as const;
  const hostedToken = await sealSetup(hostedClaims);
  assert.equal(await openSetup(hostedToken, hostedClaims), claims.secret);
  await assert.rejects(openSetup(hostedToken, { ...hostedClaims, version: 'replacement-invitation-digest' }));
  await assert.rejects(openSetup(hostedToken, { ...hostedClaims, userId: 'another-staff-member' }));
  await assert.rejects(openSetup(hostedToken, customerClaims));
  await assert.rejects(openSetup(customerToken, hostedClaims));
  console.log('2FA setup token binding passed');
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
