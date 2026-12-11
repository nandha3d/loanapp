import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import prisma from '../lib/db';
import { getNidhiHostedProfile, NIDHI_APP_TYPE } from '../lib/nidhi/edition';
import { readScopedEvidenceArtifact, uploadScopedEvidenceArtifact } from '../lib/nidhi/regulatoryGovernanceOps';

const fixtureRef = 'recovery-drill-attachment';
const revision = 'v1';
const fixture = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX1sAAAAASUVORK5CYII=',
  'base64',
);

async function main() {
  const profile = getNidhiHostedProfile();
  const db = new URL(process.env.DATABASE_URL ?? '');
  assert.match(db.hostname, /^nidhi-rehearsal-[a-f0-9]+-db$/);
  assert.ok(profile && ['/nidhi_sandbox_rehearsal_source', '/nidhi_sandbox_rehearsal_restore'].includes(db.pathname));
  const { tenantId } = profile;
  const tenants = await prisma.tenant.findMany({ select: { id: true } });
  assert.deepEqual(tenants.map(({ id }) => id), [tenantId]);
  const appType = NIDHI_APP_TYPE;
  const checker = await prisma.user.findFirstOrThrow({ where: { tenantId, appType, username: 'demo_checker' } });
  const maker = await prisma.user.findFirstOrThrow({ where: { tenantId, appType, username: 'demo_maker' } });
  assert.ok(maker.branchId && maker.branchId === checker.branchId);
  const scope = { tenantId, appType, branchId: maker.branchId };
  process.env.NIDHI_POLICY_MAKER_ID = maker.id;
  process.env.NIDHI_POLICY_CHECKER_ID = checker.id;
  if (process.argv[2] === 'seed') {
    assert.equal(db.pathname, '/nidhi_sandbox_rehearsal_source');
    await uploadScopedEvidenceArtifact({ ...scope, userId: maker.id, role: maker.role }, {
      artifactRef: fixtureRef, entityType: 'recovery_drill', entityId: fixtureRef, revision,
    }, fixture, 'image/png');
    return;
  }
  assert.equal(process.argv[2], 'verify');
  assert.equal(db.pathname, '/nidhi_sandbox_rehearsal_restore');
  const storage = await prisma.nidhiEncryptedEvidence.findFirstOrThrow({
    where: { ...scope, category: 'DOCUMENT', subjectRef: fixtureRef, revision },
  });
  assert.ok(storage.encryptedContent.startsWith('enc:field:v1:'));
  assert.ok(!storage.encryptedContent.includes(fixture.toString('base64')));
  const recovered = await readScopedEvidenceArtifact({ ...scope, userId: checker.id, role: checker.role }, fixtureRef, revision);
  assert.equal(recovered.mimeType, 'image/png');
  assert.deepEqual(recovered.content, fixture);
  console.log(createHash('sha256').update(recovered.content).digest('hex'));
}

main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
