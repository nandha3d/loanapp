import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import prisma from '../../lib/db';
import { NIDHI_APP_TYPE } from '../../lib/nidhi/edition';
import {
  approveCompanyApplicabilityProfile,
  proposeClauseRevision,
  proposeCompanyApplicabilityProfile,
  publishRegulatoryBundle,
  reviewClauseRevision,
} from '../../lib/nidhi/regulatory/bundleService';
import { STARTER_STATUTORY_CLAUSES } from '../../lib/nidhi/regulatory/clauseCatalogue';
import { evaluateStatutoryCompliance } from '../../lib/nidhi/regulatory/evaluator';
import {
  getArchivedSourceBytes,
  importRegulatorySourceArtifact,
  reviewRegulatorySourceArtifact,
} from '../../lib/nidhi/regulatory/sourceLibrary';
import { computeSyntheticFixtureDigest, repairNidhiSyntheticFixtures } from '../../lib/nidhi/syntheticFixtureRepair';
import type { NidhiPolicyActor } from '../../lib/nidhi/policyStore';
import { buildVerifiedSourceRegister } from '../../lib/nidhi/regulatorySourceCatalogue';
import { grantNidhiFinancialAuthority } from '../../lib/nidhi/authority';

const TENANT_A = 'wp29-migrated-synth-a';
const TENANT_B = 'wp29-migrated-synth-b';

async function setupTenantStaff(tenantId: string, withAuthorityGrants: boolean) {
  await prisma.tenant.upsert({
    where: { id: tenantId },
    update: { status: 'active', deletedAt: null },
    create: { id: tenantId, name: `${tenantId} Nidhi`, slug: tenantId, status: 'active' },
  });
  const checker = await prisma.user.upsert({
    where: { id: `${tenantId}-checker` },
    update: { status: 'active', deletedAt: null },
    create: {
      id: `${tenantId}-checker`,
      tenantId,
      appType: NIDHI_APP_TYPE,
      username: `${tenantId}_checker`,
      name: 'WP29 Checker',
      email: `${tenantId}-checker@synthetic.local`,
      phone: tenantId === TENANT_A ? '9000040001' : '9000040011',
      passwordHash: 'x',
      role: 'superadmin',
      status: 'active',
    },
  });
  const branch = await prisma.branch.upsert({
    where: { id: `${tenantId}-ho` },
    update: { status: 'active', deletedAt: null },
    create: {
      id: `${tenantId}-ho`,
      tenantId,
      name: `${tenantId} Head Office`,
      code: 'HO',
      enabledModules: '["microlending"]',
      superadminId: checker.id,
      status: 'active',
    },
  });
  await prisma.user.update({ where: { id: checker.id }, data: { branchId: branch.id } });
  const maker = await prisma.user.upsert({
    where: { id: `${tenantId}-maker` },
    update: { status: 'active', deletedAt: null },
    create: {
      id: `${tenantId}-maker`,
      tenantId,
      appType: NIDHI_APP_TYPE,
      branchId: branch.id,
      username: `${tenantId}_maker`,
      name: 'WP29 Maker',
      email: `${tenantId}-maker@synthetic.local`,
      phone: tenantId === TENANT_A ? '9000040002' : '9000040012',
      passwordHash: 'x',
      role: 'superadmin',
      status: 'active',
    },
  });

  if (withAuthorityGrants) {
    await grantNidhiFinancialAuthority(
      { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, userId: checker.id, role: 'superadmin' },
      { targetUserId: maker.id, authorityRole: 'maker', branchId: branch.id, reason: 'WP29 test maker' },
    );
    await grantNidhiFinancialAuthority(
      { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, userId: maker.id, role: 'superadmin' },
      { targetUserId: checker.id, authorityRole: 'checker', branchId: branch.id, reason: 'WP29 test checker' },
    );
  }

  const makerActor: NidhiPolicyActor = { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, userId: maker.id, role: 'superadmin' };
  const checkerActor: NidhiPolicyActor = { tenantId, appType: NIDHI_APP_TYPE, branchId: branch.id, userId: checker.id, role: 'superadmin' };
  return { branch, makerActor, checkerActor };
}

test('WP29 Migrated MySQL: source archive, tamper check, bundle gating, immutability triggers, safe repair & tenant isolation', async () => {
  process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
  process.env.NIDHI_ENVIRONMENT = 'sandbox';
  process.env.NIDHI_TENANT_ID = TENANT_A;
  process.env.NIDHI_ORIGIN = 'http://127.0.0.1:3119';
  process.env.NIDHI_POLICY_MAKER_ID = `${TENANT_A}-maker`;
  process.env.NIDHI_POLICY_CHECKER_ID = `${TENANT_A}-checker`;

  const a = await setupTenantStaff(TENANT_A, true);
  const b = await setupTenantStaff(TENANT_B, false);

  // 1. Source archive SHA-256 verification + self-review prohibition + tamper detection
  const pdfBytes = Buffer.from('%PDF-1.4\n% Nidhi Rules 2014 Verified Official Copy\n%%EOF\n', 'utf8');
  const sourceArt = await importRegulatorySourceArtifact(a.makerActor, {
    sourceCode: 'SRC-RULES-2014',
    title: 'Nidhi Rules, 2014',
    issuer: 'Ministry of Corporate Affairs',
    notificationNumber: 'G.S.R. 258(E)',
    language: 'en',
    sourceClass: 'PRINCIPAL_RULES',
    notificationDate: '2014-03-31',
    publicationDate: '2014-03-31',
    commencementDate: '2014-04-01',
    originalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf',
    finalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf',
    httpStatus: 200,
    contentType: 'application/pdf',
    contentBase64: pdfBytes.toString('base64'),
    pageCount: 1,
    verifiedPages: [{ page: 1, label: 'Rule 1', excerpt: 'Short title and commencement' }],
  });

  await assert.rejects(
    reviewRegulatorySourceArtifact(a.makerActor, {
      artifactId: sourceArt.id,
      reviewState: 'SIMULATION_REVIEWED',
      reviewerRole: 'COMPLIANCE_CHECKER',
      reviewNotes: 'Self review must fail',
    }),
    /NIDHI_SELF_REVIEW_PROHIBITED/,
  );

  await assert.rejects(
    reviewRegulatorySourceArtifact(a.checkerActor, {
      artifactId: sourceArt.id,
      reviewState: 'SIMULATION_REVIEWED',
      reviewerRole: 'COMPLIANCE_CHECKER',
      reviewNotes: 'Plain checker without delegation must fail',
    }),
    /NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED/,
  );

  // Grant delegatedSourceApproval on the checker for sandbox simulation review (P1-R01).
  const grantsRow = await prisma.appSetting.findUnique({
    where: { tenantId_key: { tenantId: TENANT_A, key: 'nidhi_authority_grants' } },
  });
  const grants = grantsRow?.value ? (JSON.parse(grantsRow.value) as Array<Record<string, unknown>>) : [];
  for (const g of grants) {
    if (g.userId === a.checkerActor.userId && g.role === 'checker') {
      g.delegatedSourceApproval = true;
    }
  }
  await prisma.appSetting.update({
    where: { tenantId_key: { tenantId: TENANT_A, key: 'nidhi_authority_grants' } },
    data: { value: JSON.stringify(grants) },
  });

  const reviewedArt = await reviewRegulatorySourceArtifact(a.checkerActor, {
    artifactId: sourceArt.id,
    reviewState: 'SIMULATION_REVIEWED',
    reviewerRole: 'COMPLIANCE_CHECKER',
    reviewNotes: 'Archived PDF checksum and gazette metadata checked.',
  });
  assert.equal(reviewedArt.reviewState, 'SIMULATION_REVIEWED');

  const fetched = await getArchivedSourceBytes(a.checkerActor, reviewedArt.id);
  assert.equal(fetched.checksumSha256, createHash('sha256').update(pdfBytes).digest('hex'));

  // Tamper checksum in DB and confirm retrieval refuses with NIDHI_ARCHIVE_INTEGRITY_MISMATCH
  await prisma.$executeRawUnsafe(
    `UPDATE nidhi_regulatory_source_artifacts SET checksum_sha256 = '${'a'.repeat(64)}' WHERE id = '${reviewedArt.id}'`,
  );
  await assert.rejects(getArchivedSourceBytes(a.checkerActor, reviewedArt.id), /NIDHI_ARCHIVE_INTEGRITY_MISMATCH/);

  // 2. Clause bundle publication fails closed on unreviewed clauses & blocks PUBLISHED_PROFESSIONAL for simulation-reviewed clauses
  const seedC01 = STARTER_STATUTORY_CLAUSES[0];
  const revC01 = await proposeClauseRevision(a.makerActor, {
    clauseCode: seedC01.clauseCode,
    legacyGroup: seedC01.legacyGroup,
    controlClass: seedC01.controlClass,
    executionMode: seedC01.executionMode,
    citation: seedC01.citation,
    title: seedC01.title,
    paraphrase: seedC01.paraphrase,
    sourceArtifactId: reviewedArt.id,
    sourceCode: 'SRC-RULES-2014',
    sourcePage: '1',
    effectiveFrom: '2014-04-01',
    applicableCohorts: seedC01.applicableCohorts,
    commands: seedC01.commands,
    handlerKey: seedC01.handlerKey,
    handlerVersion: seedC01.handlerVersion,
    parameters: seedC01.parameters,
    evidenceContract: seedC01.evidenceContract,
  });

  await assert.rejects(
    publishRegulatoryBundle(a.checkerActor, {
      bundleCode: 'BUNDLE-FAIL-UNREVIEWED',
      title: 'Should Fail',
      legalRegime: 'NIDHI_RULES_2014',
      effectiveFrom: '2014-04-01',
      clauseRevisionIds: [revC01.id],
      publishMode: 'PUBLISHED_SANDBOX',
    }),
    /NIDHI_BUNDLE_UNREVIEWED_CLAUSE/,
  );

  await reviewClauseRevision(a.checkerActor, {
    clauseRevisionId: revC01.id,
    reviewStatus: 'SIMULATION_REVIEWED',
  });

  await assert.rejects(
    publishRegulatoryBundle(a.checkerActor, {
      bundleCode: 'BUNDLE-FAIL-PROF',
      title: 'Should Fail Professional Gate',
      legalRegime: 'NIDHI_RULES_2014',
      effectiveFrom: '2014-04-01',
      clauseRevisionIds: [revC01.id],
      publishMode: 'PUBLISHED_PROFESSIONAL',
    }),
    /NIDHI_CS_AUTHORITY_REQUIRED/,
  );

  const bundle = await publishRegulatoryBundle(a.checkerActor, {
    bundleCode: 'BUNDLE-WP29-SIM-1',
    title: 'WP29 Simulation Bundle',
    legalRegime: 'NIDHI_RULES_2014',
    effectiveFrom: '2014-04-01',
    clauseRevisionIds: [revC01.id],
    publishMode: 'PUBLISHED_SANDBOX',
  });
  assert.equal(bundle.reviewStatus, 'SIMULATION_REVIEWED');

  // 3. Applicability profile Maker -> Checker approval & live evaluation
  const prof = await proposeCompanyApplicabilityProfile(a.makerActor, {
    legalName: 'Alpha Nidhi Limited (Synthetic)',
    incorporationDate: '2017-05-01',
    declarationStatus: 'DECLARED',
    gazetteReference: 'G.S.R. 258(E)',
    commencementVerified: true,
    fitAndProperVerified: true,
    operatingStatus: 'SANDBOX_ACTIVE',
    registeredState: 'Tamil Nadu',
    registeredDistrict: 'Chennai',
    threeConsecutiveProfitYears: true,
    auditedDepositTotal: '45000000.00',
    auditedPaidUpCapital: '1500000.00',
    auditedFreeReserves: '3000000.00',
    externalDepositRateCapPct: '12.50',
    externalRateSourceRef: 'SRC-RBI',
    highestOfferedDepositRatePct: '10.00',
    isSyntheticTraining: true,
    effectiveFrom: '2017-05-01',
  });
  await approveCompanyApplicabilityProfile(a.checkerActor, prof.id);

  // Cross-tenant isolation: Tenant B does not inherit Tenant A's applicability profile or bundle
  const evalB = await evaluateStatutoryCompliance(b.makerActor, {
    command: 'openDeposit',
    subjectRef: 'SUBJ-B',
  });
  assert.equal(evalB.applicabilityProfileId, null);
  assert.equal(evalB.bundleId, null);
  assert.notEqual(evalB.overallDisposition, 'ALLOW');

  // 4. Snapshot & Provenance Immutability MySQL triggers
  const snap = await prisma.nidhiComplianceEvaluationSnapshot.create({
    data: {
      tenantId: TENANT_A,
      appType: NIDHI_APP_TYPE,
      branchId: a.branch.id,
      command: 'openDeposit',
      stage: 'EXECUTE',
      subjectRef: 'SNAP-IMM-1',
      payloadHash: computeSyntheticFixtureDigest('SNAP', { ok: true }),
      businessDate: new Date('2026-06-15T00:00:00.000Z'),
      valueDate: new Date('2026-06-15T00:00:00.000Z'),
      evaluatedAt: new Date(),
      overallDisposition: 'ALLOW',
      factsDigest: computeSyntheticFixtureDigest('FACTS', { ok: true }),
      factsJson: {},
      clauseResultsJson: [],
    },
  });
  await assert.rejects(
    prisma.$executeRawUnsafe(`UPDATE nidhi_compliance_evaluation_snapshots SET overall_disposition = 'FAIL' WHERE id = '${snap.id}'`),
    /immutable/i,
  );
  await assert.rejects(
    prisma.$executeRawUnsafe(`DELETE FROM nidhi_compliance_evaluation_snapshots WHERE id = '${snap.id}'`),
    /immutable/i,
  );

  // 5. Safe non-destructive repair guards + immutability + idempotency
  const brokenPolicy = await prisma.nidhiPolicyVersion.create({
    data: {
      tenantId: TENANT_A,
      appType: NIDHI_APP_TYPE,
      versionCode: 'DEMO-POL-BROKEN-WP29',
      legalEntityRef: 'synthetic-wp29-entity',
      legalRegime: 'NIDHI_RULES_2014',
      sourceRegister: [{ ruleId: 'N01', url: 'https://example.invalid/bad', section: 'Synthetic broken URL' }],
      evidenceHash: 'a'.repeat(64),
      appliesFrom: new Date('2025-01-01T00:00:00.000Z'),
      appliesUntil: new Date('2027-01-01T00:00:00.000Z'),
      makerId: a.makerActor.userId,
      makerBranchId: a.branch.id,
      approval: {
        create: {
          checkerId: a.checkerActor.userId,
          checkerBranchId: a.branch.id,
          signedEvidenceHash: 'a'.repeat(64),
          approvedAt: new Date('2025-01-02T00:00:00.000Z'),
        },
      },
    },
  });
  assert.ok(brokenPolicy.id);

  await assert.rejects(repairNidhiSyntheticFixtures({ prisma, apply: false }), /NIDHI_REPAIR_TENANT_REQUIRED/);
  await assert.rejects(repairNidhiSyntheticFixtures({ prisma, apply: true, tenantId: TENANT_A }), /NIDHI_REPAIR_APPROVAL_AND_BACKUP_REQUIRED/);

  // Non-synthetic tenant refusal
  await prisma.nidhiCompanyApplicabilityProfile.create({
    data: {
      tenantId: TENANT_B,
      appType: NIDHI_APP_TYPE,
      revision: 1,
      legalName: 'Production Real Entity Ltd',
      incorporationDate: new Date('2018-01-01T00:00:00.000Z'),
      cohort: 'COHORT_2014_2019',
      declarationStatus: 'DECLARED',
      operatingStatus: 'SANDBOX_ACTIVE',
      registeredState: 'Maharashtra',
      registeredDistrict: 'Pune',
      isSyntheticTraining: false,
      effectiveFrom: new Date('2018-01-01T00:00:00.000Z'),
      makerId: b.makerActor.userId,
      checkerId: b.checkerActor.userId,
      approvedAt: new Date(),
    },
  });
  await assert.rejects(
    repairNidhiSyntheticFixtures({
      prisma,
      apply: true,
      tenantId: TENANT_B,
      approvalRef: 'APPR-1',
      backupRef: 'BKUP-1',
    }),
    /NIDHI_REPAIR_PRODUCTION_TENANT_FORBIDDEN/,
  );

  const firstApply = await repairNidhiSyntheticFixtures({
    prisma,
    apply: true,
    tenantId: TENANT_A,
    approvalRef: 'CAB-WP29-TEST',
    backupRef: 'MYSQL-BKUP-TEST',
    actorId: a.checkerActor.userId,
  });
  assert.ok(firstApply.annotationsCreated >= 1);
  // Original immutable policy row untouched
  const reloadedPol = await prisma.nidhiPolicyVersion.findUniqueOrThrow({ where: { id: brokenPolicy.id } });
  assert.equal(reloadedPol.evidenceHash, 'a'.repeat(64));
  // Provenance annotation table also immutable via trigger
  const ann = await prisma.nidhiProvenanceAnnotation.findFirstOrThrow({
    where: { tenantId: TENANT_A, targetRecordId: brokenPolicy.id },
  });
  await assert.rejects(
    prisma.$executeRawUnsafe(`DELETE FROM nidhi_provenance_annotations WHERE id = '${ann.id}'`),
    /immutable/i,
  );

  // Second apply must be strictly idempotent (zero new changes)
  const secondApply = await repairNidhiSyntheticFixtures({
    prisma,
    apply: true,
    tenantId: TENANT_A,
    approvalRef: 'CAB-WP29-TEST',
    backupRef: 'MYSQL-BKUP-TEST',
    actorId: a.checkerActor.userId,
  });
  assert.equal(secondApply.repaired, 0);
  assert.equal(secondApply.annotationsCreated, 0);

  // Sanity: verified source register has zero invalid URLs
  for (const src of buildVerifiedSourceRegister('Nidhi Rules 2014')) {
    assert.ok(!src.url.includes('example.invalid'));
  }
});
