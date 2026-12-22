import { buildSyntheticPolicySourceRegister } from './helpers/policyFixtures';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import prisma from '../../lib/db';
import { getNidhiEdition } from '../../lib/nidhi/edition';
import { approveSandboxPolicyVersion, computeCanonicalPolicyDigest, listSandboxPolicyVersions, proposeSandboxPolicyVersion, recordSandboxPolicyDecision } from '../../lib/nidhi/policyStore';

test('approval and reproducible decisions remain scoped and immutable in MySQL', async () => {
  const edition = getNidhiEdition();
  assert.ok(edition, 'Use a fresh, dedicated local Nidhi sandbox with the policy migration applied.');
  try {
    assert.equal(await prisma.tenant.count(), 0, 'The sandbox database must be empty before seeding.');
    const tenantId = edition.tenantId;
    const appType = 'microlending';
    await prisma.tenant.create({ data: { id: tenantId, name: 'Synthetic policy company', slug: 'synthetic-policy' } });
    const checker = await prisma.user.create({
      data: { tenantId, appType, name: 'Synthetic checker', phone: '0000000101', username: 'synthetic-checker', role: 'superadmin' },
    });
    const [north, south] = await Promise.all(['North', 'South'].map((name) =>
      prisma.branch.create({ data: { tenantId, name, superadminId: checker.id, enabledModules: '["microlending"]' } }),
    ));
    const [maker, otherAdmin] = await Promise.all([north, south].map((branch, index) =>
      prisma.user.create({ data: {
        tenantId, appType, branchId: branch.id, role: 'admin',
        name: `Synthetic admin ${index}`, phone: `000000010${index + 2}`, username: `synthetic-admin-${index}`,
      } }),
    ));
    const makerContext = { tenantId, appType, branchId: north.id, role: maker.role, userId: maker.id };
    const checkerContext = { tenantId, appType, branchId: south.id, role: checker.role, userId: checker.id };
    const now = Date.now();
    const start = new Date(now - 60_000);
    const end = new Date(now + 60 * 60_000);
    const proposal = {
      legalEntityRef: 'synthetic-company',
      legalRegime: 'synthetic-nidhi-regime',
      sourceRegister: buildSyntheticPolicySourceRegister(),
      evidenceHash: 'a'.repeat(64),
      appliesFrom: start,
      appliesUntil: end,
      versionCode: 'sandbox-v1',
    };
    delete process.env.NIDHI_POLICY_MAKER_ID;
    delete process.env.NIDHI_POLICY_CHECKER_ID;
    await assert.rejects(proposeSandboxPolicyVersion(makerContext, proposal), /NIDHI_POLICY_AUTHORITY_DENIED/);
    process.env.NIDHI_POLICY_MAKER_ID = maker.id;
    process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

    await assert.rejects(proposeSandboxPolicyVersion({ ...makerContext, branchId: south.id }, proposal), /NIDHI_POLICY_AUTHORITY_DENIED/);
    await assert.rejects(proposeSandboxPolicyVersion({ ...makerContext, tenantId: 'foreign' }, proposal), /NIDHI_POLICY_AUTHORITY_DENIED/);
    const version = await proposeSandboxPolicyVersion(makerContext, proposal);
    const overlapping = await proposeSandboxPolicyVersion(makerContext, { ...proposal, versionCode: 'overlapping-v2' });
    const signedHash = 'b'.repeat(64);
    const versionOptions = { expectedCanonicalDigest: computeCanonicalPolicyDigest(version) };
    const overlappingOptions = { expectedCanonicalDigest: computeCanonicalPolicyDigest(overlapping) };
    await assert.rejects(approveSandboxPolicyVersion(makerContext, version.id, signedHash, versionOptions), /NIDHI_POLICY_AUTHORITY_DENIED/);
    await assert.rejects(approveSandboxPolicyVersion({ ...checkerContext, role: otherAdmin.role, userId: otherAdmin.id }, version.id, signedHash, versionOptions),
      /NIDHI_POLICY_AUTHORITY_DENIED/);
    process.env.NIDHI_POLICY_MAKER_ID = otherAdmin.id;
    process.env.NIDHI_POLICY_CHECKER_ID = maker.id;
    await assert.rejects(approveSandboxPolicyVersion(makerContext, version.id, signedHash, versionOptions), /NIDHI_POLICY_SELF_APPROVAL/);
    process.env.NIDHI_POLICY_MAKER_ID = maker.id;
    process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

    const assessment = { decisionRef: 'decision-1', subjectRef: 'synthetic-obligation', command: 'repayLoan' as const, facts: null };
    const beforeApproval = await recordSandboxPolicyDecision(makerContext, assessment);
    assert.equal((beforeApproval.evaluation as Prisma.JsonObject).status, 'REVIEW_REQUIRED');
    await assert.rejects(approveSandboxPolicyVersion(checkerContext, version.id, signedHash), /NIDHI_POLICY_DIGEST_REQUIRED/);
    await assert.rejects(approveSandboxPolicyVersion(checkerContext, version.id, signedHash, {
      expectedCanonicalDigest: '0'.repeat(64),
    }), /NIDHI_POLICY_DIGEST_MISMATCH/);
    const incomplete = await proposeSandboxPolicyVersion(makerContext, {
      ...proposal, versionCode: 'incomplete-v3', sourceRegister: proposal.sourceRegister.slice(0, -1),
    });
    await assert.rejects(approveSandboxPolicyVersion(checkerContext, incomplete.id, signedHash, {
      expectedCanonicalDigest: computeCanonicalPolicyDigest(incomplete),
    }), /NIDHI_POLICY_INCOMPLETE_FAMILIES/);
    const invalidSource = await proposeSandboxPolicyVersion(makerContext, {
      ...proposal, versionCode: 'invalid-url-v4',
      sourceRegister: proposal.sourceRegister.map((source) => ({ ...source, url: 'https://example.invalid/synthetic' })),
    });
    await assert.rejects(approveSandboxPolicyVersion(checkerContext, invalidSource.id, signedHash, {
      expectedCanonicalDigest: computeCanonicalPolicyDigest(invalidSource),
    }), /NIDHI_INVALID_REGULATORY_SOURCE_URL/);
    const approvals = await Promise.allSettled([
      approveSandboxPolicyVersion(checkerContext, version.id, signedHash, versionOptions),
      approveSandboxPolicyVersion({ ...checkerContext, branchId: north.id }, overlapping.id, signedHash, overlappingOptions),
    ]);
    assert.equal(approvals.filter((outcome) => outcome.status === 'fulfilled').length, 1);
    const rejected = approvals.find((outcome) => outcome.status === 'rejected');
    assert.match(String(rejected?.reason), /NIDHI_POLICY_INTERVAL_OVERLAP/);
    const approved = approvals.find((outcome) => outcome.status === 'fulfilled')?.value;
    assert.ok(approved);
    const register = await listSandboxPolicyVersions(makerContext);
    assert.equal(register.find((entry) => entry.id === approved.versionId)?.approval?.approvedAt.getTime(),
      approved.approvedAt.getTime());
    await assert.rejects(listSandboxPolicyVersions({ ...checkerContext, role: otherAdmin.role, userId: otherAdmin.id }),
      /NIDHI_POLICY_AUTHORITY_DENIED/);
    assert.deepEqual(await approveSandboxPolicyVersion(checkerContext, approved.versionId, signedHash, approved.versionId === version.id ? versionOptions : overlappingOptions), approved);
    assert.equal((await recordSandboxPolicyDecision(makerContext, assessment)).id, beforeApproval.id);

    const facts = {
      ref: 'sandbox-facts', tenantId, appType, branchId: north.id, subjectId: assessment.subjectRef,
      command: assessment.command, policyVersionId: approved.versionId, observedAt: start, validUntil: end,
      existingObligation: true, rules: { N13: 'PASS' as const },
    };
    const input = { ...assessment, decisionRef: 'decision-2', facts };
    const decisions = await Promise.all([
      recordSandboxPolicyDecision(makerContext, input),
      recordSandboxPolicyDecision(makerContext, input),
    ]);
    assert.equal(decisions[0].id, decisions[1].id);
    const evaluation = decisions[0].evaluation as Prisma.JsonObject;
    assert.equal(evaluation.status, 'ALLOW');
    assert.equal(evaluation.executionAllowed, false);
    assert.equal(evaluation.policyVersionId, approved.versionId);
    await assert.rejects(recordSandboxPolicyDecision(makerContext, { ...input, facts: null }), /NIDHI_POLICY_DECISION_REFERENCE_CONFLICT/);
    await assert.rejects(recordSandboxPolicyDecision(makerContext, { ...input, facts: { ...facts, branchId: south.id } }),
      /NIDHI_POLICY_FACTS_SCOPE_MISMATCH/);
    const missingRuleFacts = await recordSandboxPolicyDecision(makerContext, {
      ...input, decisionRef: 'decision-3', command: 'openDeposit',
      facts: {
        ...facts, command: 'openDeposit',
        rules: { N13: 'PASS' },
      },
    });
    assert.equal((missingRuleFacts.evaluation as Prisma.JsonObject).status, 'REVIEW_REQUIRED');
    assert.deepEqual((missingRuleFacts.evaluation as Prisma.JsonObject).rules, ['N01', 'N02', 'N03', 'N04', 'N05', 'N07']);

    await assert.rejects(prisma.$executeRaw`UPDATE nidhi_policy_versions SET version_code = 'mutated' WHERE tenant_id = ${tenantId} AND app_type = ${appType} AND id = ${version.id}`,
      /IMMUTABLE_NIDHI_POLICY_VERSION/);
    await assert.rejects(prisma.$executeRaw`DELETE FROM nidhi_policy_approvals WHERE tenant_id = ${tenantId} AND app_type = ${appType} AND version_id = ${approved.versionId}`,
      /IMMUTABLE_NIDHI_POLICY_APPROVAL/);
    await assert.rejects(prisma.$executeRaw`DELETE FROM nidhi_policy_decisions WHERE tenant_id = ${tenantId} AND app_type = ${appType} AND branch_id = ${north.id} AND id = ${beforeApproval.id}`,
      /IMMUTABLE_NIDHI_POLICY_DECISION/);
    assert.equal(await prisma.nidhiPolicyDecision.count({ where: { tenantId, appType, branchId: north.id } }), 3);
    assert.equal(await prisma.journalEntry.count({ where: { tenantId, appType, branchId: north.id } }), 0);
  } finally {
    await prisma.$disconnect();
  }
});
