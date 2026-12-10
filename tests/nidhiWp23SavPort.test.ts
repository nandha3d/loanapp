import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { issueMemberPortalToken, verifyMemberPortalToken } from '../lib/nidhi/memberPortalAuth';

test('WP23 pure rules: PORT token signing, tamper detection, and expiry', async (t) => {
  await t.test('US-PORT-001: HMAC member portal token validates intact token and rejects tampered/expired tokens', () => {
    process.env.AUTH_SECRET = randomBytes(32).toString('hex');
    const revision = randomUUID();
    const token = issueMemberPortalToken(
      {
        tenantId: 'tenant_1',
        memberProfileId: 'mem_1',
        credentialRevision: revision,
        sessionId: randomUUID(),
      },
      300,
    );
    const verified = verifyMemberPortalToken(token);
    assert.ok(verified);
    assert.equal(verified?.memberProfileId, 'mem_1');

    const tampered = `${token.slice(0, -2)}xx`;
    assert.equal(verifyMemberPortalToken(tampered), null);

    const expired = issueMemberPortalToken(
      {
        tenantId: 'tenant_1',
        memberProfileId: 'mem_1',
        credentialRevision: revision,
        sessionId: randomUUID(),
      },
      -10,
    );
    assert.equal(verifyMemberPortalToken(expired), null);
  });
});
