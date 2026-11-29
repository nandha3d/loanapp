import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import reviewed from '@/config/play-staff-policy.json';
import { ALL_MODULES } from '@/types/modules';
import { compilePlayPolicy, effectivePlayCapabilities, isPlayStaffRole, playPolicy } from '@/lib/playStaff/policy';
import { resolvePlaySessionRetentionDays } from '@/lib/playStaff/maintenance';
import { getPlayStaffAccount, playTokenHash } from '@/lib/playStaff/session';
import { playEvidenceSettingKey, PlayVerificationConflict } from '@/lib/playStaff/verification';
import { findPlayWorkspace, type PlayWorkspace } from '@/lib/playStaff/workspaces';

test('the policy covers every known vertical and a policy without evidence grants no operations', () => {
  assert.deepEqual(Object.keys(reviewed.capabilities).sort(), [...ALL_MODULES].sort());
  assert.equal(playPolicy.version, reviewed.version);
  const defaultPolicy = compilePlayPolicy({
    version: reviewed.version, approvalEvidence: null,
    capabilities: Object.fromEntries(ALL_MODULES.map((appType) => [appType, []])),
  });
  assert.equal(defaultPolicy.capabilities.size, 0);
  for (const appType of ALL_MODULES) {
    assert.deepEqual(effectivePlayCapabilities(appType, 'superadmin',
      ['portfolio.read', 'chit.records.read'], defaultPolicy.capabilities), []);
  }
});

test('reviewed policies reject unsupported, duplicate and cross-module operations', () => {
  for (const list of [
    ['location.background'], ['billing.purchase'], ['borrower.login'], ['loan.originate'],
    ['chit.records.read'], ['portfolio.read', 'portfolio.read'],
  ]) {
    assert.throws(() => compilePlayPolicy({
      ...reviewed, approvalEvidence: 'approved-test',
      capabilities: { ...reviewed.capabilities, microlending: list },
    }), /Invalid Play capability/);
  }
  assert.throws(() => compilePlayPolicy({
    ...reviewed,
    approvalEvidence: null,
    capabilities: { ...reviewed.capabilities, microlending: ['portfolio.read'] },
  }), /require approval evidence/);
});

test('verification can only narrow the ceiling and platform roles cannot bypass it', () => {
  const policy = compilePlayPolicy({
    ...reviewed, approvalEvidence: 'approved-test',
    capabilities: Object.fromEntries(ALL_MODULES.map((appType) => [
      appType, [appType === 'chitfunds' ? 'chit.records.read' : 'portfolio.read'],
    ])),
  });
  for (const appType of ALL_MODULES) {
    const capability = appType === 'chitfunds' ? 'chit.records.read' : 'portfolio.read';
    assert.deepEqual(effectivePlayCapabilities(appType, 'admin', [capability], policy.capabilities), [capability]);
    assert.deepEqual(effectivePlayCapabilities(appType, 'admin', [], policy.capabilities), []);
    for (const role of ['developer', 'borrower', 'affiliate', '']) {
      assert.equal(isPlayStaffRole(role), false);
      assert.deepEqual(effectivePlayCapabilities(appType, role, [capability], policy.capabilities), []);
    }
  }
  assert.deepEqual(effectivePlayCapabilities('chitfunds', 'agent', ['chit.records.read'], policy.capabilities), []);
});

test('workspace selection requires an exact branch and module grant', () => {
  const workspace: PlayWorkspace = {
    appType: 'property', branchId: 'branch-a', branchName: 'Branch A', capabilities: ['portfolio.read'],
  };
  const request = (appType: string, branch: string) => new Request('https://example.test/api/v1/play/portfolio', {
    headers: { 'x-app-type': appType, 'x-branch-id': branch },
  });
  assert.equal(findPlayWorkspace(request('property', 'branch-a'), [workspace]), workspace);
  for (const [module, branch] of [
    ['property', ''], ['property', 'all'], ['property', 'branch-b'],
    ['goldloan', 'branch-a'], ['unknown', 'branch-a'],
  ]) {
    assert.equal(findPlayWorkspace(request(module, branch), [workspace]), undefined);
  }
});

test('Play sessions have an independent bearer format and global switch defaults closed', async () => {
  const request = (token: string) => new Request('https://example.test/api/v1/play/workspaces', {
    headers: { Authorization: `Bearer ${token}` },
  });
  const token = `play_staff_${randomBytes(32).toString('hex')}`;
  assert.match(playTokenHash(request(token)) ?? '', /^[a-f0-9]{64}$/);
  assert.equal(playTokenHash(request('legacy.jwt.token')), null);
  assert.equal(playTokenHash(request('play_staff_bad')), null);
  const previous = process.env.PLAY_STAFF_ENABLED;
  try {
    delete process.env.PLAY_STAFF_ENABLED;
    assert.equal(await getPlayStaffAccount(request(token)), null);
  } finally {
    if (previous !== undefined) process.env.PLAY_STAFF_ENABLED = previous;
  }
});

test('Play session retention defaults safely and opaque evidence keys reject invalid refs', () => {
  assert.equal(resolvePlaySessionRetentionDays(undefined), 7);
  assert.equal(resolvePlaySessionRetentionDays('30'), 30);
  assert.equal(resolvePlaySessionRetentionDays('0'), 0);
  assert.equal(resolvePlaySessionRetentionDays('-5'), 7);
  assert.equal(resolvePlaySessionRetentionDays('999'), 7);

  const validRef = `psv_${'a1b2c3d4e5f6'.repeat(2)}`;
  assert.equal(playEvidenceSettingKey(validRef), `play_evidence:${validRef}`);
  assert.throws(() => playEvidenceSettingKey('../secret'), PlayVerificationConflict);
  assert.throws(() => playEvidenceSettingKey('psv_short'), PlayVerificationConflict);
});
