import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCompanyMfaPolicy,
  applyStaffMfaOverride,
  defaultStaffMfaPolicy,
  getStaffMfaOverride,
  parseStaffMfaPolicy,
  resolveEffectiveStaffMfaRequired,
  saveCompanyMfaPolicyInTx,
  saveStaffMfaOverrideInTx,
  shouldChallengeTotpAtLogin,
  STAFF_MFA_POLICY_KEY,
} from '../lib/mfaPolicy';

function createMockDb(initialRaw?: string, users: Array<{ id: string; tenantId: string; username: string; role: string; appType?: string; deletedAt?: Date | null }> = []) {
  const settings = new Map<string, string>();
  if (initialRaw) settings.set(`t1:${STAFF_MFA_POLICY_KEY}`, initialRaw);
  const audits: Array<Record<string, unknown>> = [];

  return {
    settings,
    audits,
    appSetting: {
      findUnique: async ({ where }: { where: { tenantId_key: { tenantId: string; key: string } } }) => {
        const value = settings.get(`${where.tenantId_key.tenantId}:${where.tenantId_key.key}`);
        return value === undefined ? null : { value };
      },
      upsert: async ({
        where,
        update,
        create,
      }: {
        where: { tenantId_key: { tenantId: string; key: string } };
        update: { value: string };
        create: { tenantId: string; key: string; value: string };
      }) => {
        const k = `${where.tenantId_key.tenantId}:${where.tenantId_key.key}`;
        const value = settings.has(k) ? update.value : create.value;
        settings.set(k, value);
        return { value };
      },
    },
    auditLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        audits.push(data);
        return data;
      },
    },
    user: {
      findFirst: async ({ where }: { where: { id: string; tenantId: string; deletedAt: null; role: { not: string }; appType?: string } }) => {
        const found = users.find(
          (u) =>
            u.id === where.id &&
            u.tenantId === where.tenantId &&
            (u.deletedAt ?? null) === null &&
            u.role !== where.role.not &&
            (!where.appType || u.appType === where.appType),
        );
        return found ? { id: found.id, username: found.username, role: found.role } : null;
      },
    },
  };
}

test('default policy keeps authentication code enabled and handles invalid JSON safely', () => {
  const def = defaultStaffMfaPolicy();
  assert.equal(def.companyEnabled, true);
  assert.deepEqual(def.staffOverrides, {});

  assert.equal(parseStaffMfaPolicy(null).companyEnabled, true);
  assert.equal(parseStaffMfaPolicy('{bad-json').companyEnabled, true);

  const sanitized = parseStaffMfaPolicy(JSON.stringify({
    companyEnabled: false,
    staffOverrides: { u1: 'required', u2: 'disabled', u3: 'bogus' },
  }));
  assert.equal(sanitized.companyEnabled, false);
  assert.deepEqual(sanitized.staffOverrides, { u1: 'required', u2: 'disabled' });
});

test('company toggle and selective staff overrides resolve accurately', () => {
  const staff = { id: 'staff-1', role: 'admin' };
  const other = { id: 'staff-2', role: 'agent' };
  const dev = { id: 'dev-1', role: 'developer' };

  let policy = defaultStaffMfaPolicy();
  assert.equal(resolveEffectiveStaffMfaRequired(policy, staff), true);
  assert.equal(resolveEffectiveStaffMfaRequired(policy, other), true);

  // Disable company-wide
  policy = applyCompanyMfaPolicy(policy, false, 'super-1', new Date('2026-12-23T00:00:00Z'));
  assert.equal(resolveEffectiveStaffMfaRequired(policy, staff), false);
  assert.equal(resolveEffectiveStaffMfaRequired(policy, other), false);
  assert.equal(resolveEffectiveStaffMfaRequired(policy, dev), true); // developer never exempted

  // Re-enable selectively for one staff member
  policy = applyStaffMfaOverride(policy, staff.id, 'required', 'super-1', new Date('2026-12-23T00:01:00Z'));
  assert.equal(resolveEffectiveStaffMfaRequired(policy, staff), true);
  assert.equal(resolveEffectiveStaffMfaRequired(policy, other), false);

  // Re-enable company-wide and exempt one staff member
  policy = applyCompanyMfaPolicy(policy, true, 'super-1');
  policy = applyStaffMfaOverride(policy, other.id, 'disabled', 'super-1');
  assert.equal(resolveEffectiveStaffMfaRequired(policy, staff), true);
  assert.equal(resolveEffectiveStaffMfaRequired(policy, other), false);

  // Developer cannot be bypassed even with an override entry
  policy = applyStaffMfaOverride(policy, dev.id, 'disabled', 'super-1');
  assert.equal(resolveEffectiveStaffMfaRequired(policy, dev), true);

  // Setting inherit clears explicit override
  policy = applyStaffMfaOverride(policy, other.id, 'inherit', 'super-1');
  assert.equal(getStaffMfaOverride(policy, other.id), 'inherit');
  assert.equal(resolveEffectiveStaffMfaRequired(policy, other), true);
});

test('shouldChallengeTotpAtLogin skips missing secret or disabled policy without wiping secret', () => {
  const disabled = applyCompanyMfaPolicy(defaultStaffMfaPolicy(), false, 'super-1');
  assert.equal(shouldChallengeTotpAtLogin(disabled, { id: 'u1', role: 'admin', totpSecret: 'SECRET' }), false);

  const selective = applyStaffMfaOverride(disabled, 'u1', 'required', 'super-1');
  assert.equal(shouldChallengeTotpAtLogin(selective, { id: 'u1', role: 'admin', totpSecret: 'SECRET' }), true);
  assert.equal(shouldChallengeTotpAtLogin(selective, { id: 'u1', role: 'admin', totpSecret: null }), false);
});

test('save helpers enforce superadmin/developer authorization, scope targets, and emit audit rows', async () => {
  const db = createMockDb(undefined, [
    { id: 'u1', tenantId: 't1', username: 'alice', role: 'admin', appType: 'microlending' },
    { id: 'dev1', tenantId: 't1', username: 'rootdev', role: 'developer', appType: 'microlending' },
  ]);

  await assert.rejects(
    () => saveCompanyMfaPolicyInTx(db as never, { tenantId: 't1', userId: 'u1', role: 'admin' }, false),
    /MFA_POLICY_FORBIDDEN/,
  );

  const saved = await saveCompanyMfaPolicyInTx(
    db as never,
    { tenantId: 't1', userId: 'super-1', role: 'superadmin' },
    false,
  );
  assert.equal(saved.companyEnabled, false);
  assert.equal(db.audits.length, 1);
  assert.equal(db.audits[0]?.action, 'staff_mfa_company_policy_updated');

  await assert.rejects(
    () =>
      saveStaffMfaOverrideInTx(
        db as never,
        { tenantId: 't1', userId: 'super-1', role: 'superadmin', appType: 'microlending' },
        { targetUserId: 'dev1', override: 'disabled' },
      ),
    /MFA_POLICY_STAFF_NOT_FOUND/,
  );

  const updated = await saveStaffMfaOverrideInTx(
    db as never,
    { tenantId: 't1', userId: 'super-1', role: 'superadmin', appType: 'microlending' },
    { targetUserId: 'u1', override: 'required' },
  );
  assert.equal(updated.staffOverrides.u1, 'required');
  assert.equal(db.audits.length, 2);
  assert.equal(db.audits[1]?.action, 'staff_mfa_override_updated');
});
