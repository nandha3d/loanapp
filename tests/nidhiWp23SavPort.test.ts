import assert from 'node:assert/strict';
import { test } from 'node:test';
import { issueMemberPortalToken, verifyMemberPortalToken } from '../lib/nidhi/memberPortal';

test('WP23 pure rules: PORT token signing, tamper detection, and expiry', async (t) => {
  await t.test('US-PORT-001: HMAC member portal token validates intact token and rejects tampered/expired tokens', () => {
    const token = issueMemberPortalToken(
      {
        tenantId: 'tenant_1',
        memberProfileId: 'mem_1',
        memberNumber: 'MEM-001',
        sessionId: 'sess_1',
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
        memberNumber: 'MEM-001',
        sessionId: 'sess_2',
      },
      -10,
    );
    assert.equal(verifyMemberPortalToken(expired), null);
  });
});
