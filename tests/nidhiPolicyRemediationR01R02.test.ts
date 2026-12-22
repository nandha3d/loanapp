import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildPendingSourceRegister,
  buildVerifiedSourceRegister,
  CANDIDATE_COMPANIES_ACT_2013_URL,
  classifyRegulatoryUrlDefect,
  COMPANIES_ACT_2013_URL,
  isSafeDisplayRegulatoryUrl,
  REGULATORY_SOURCE_INVENTORY,
} from '../lib/nidhi/regulatorySourceCatalogue';
import {
  buildN01ToN13Crosswalk,
  validateCatalogueForPublication,
} from '../lib/nidhi/regulatory/clauseCatalogue';
import {
  classifyPolicyVersionLifecycle,
  computeCanonicalPolicyDigestFromFields,
  formatIndiaBusinessDate,
  isDateInHalfOpenWindow,
  isValidBusinessDate,
  parseBusinessDateUtc,
  windowsOverlapHalfOpen,
} from '../lib/nidhi/regulatory/effectiveContext';
import { validateRegulatorySourceUrl } from '../lib/nidhi/regulatory/sourceLibrary';
import { repairNidhiSyntheticFixtures } from '../lib/nidhi/syntheticFixtureRepair';

test('P1-R01-AC01: SRC-ACT preserves originalUrl and marks indiacode.gov.in candidate as pending archive', () => {
  const srcAct = REGULATORY_SOURCE_INVENTORY.find((s) => s.sourceCode === 'SRC-ACT');
  assert.ok(srcAct);
  assert.equal(srcAct.originalUrl, COMPANIES_ACT_2013_URL);
  assert.equal(srcAct.candidateUrl, CANDIDATE_COMPANIES_ACT_2013_URL);
  assert.equal(srcAct.defaultVerificationState, 'PENDING_ARCHIVE');
  assert.equal(classifyRegulatoryUrlDefect('https://indiacode.gov.in/'), 'PORTAL_HOMEPAGE_ONLY');
  assert.equal(isSafeDisplayRegulatoryUrl('https://indiacode.gov.in/'), false);
  assert.equal(isSafeDisplayRegulatoryUrl(CANDIDATE_COMPANIES_ACT_2013_URL), true);
  assert.equal(buildPendingSourceRegister().length, 13);
  assert.equal(buildVerifiedSourceRegister().length, 13);
  assert.ok(buildPendingSourceRegister().every((r) => r.reviewStatus === 'OFFICIAL_ARCHIVE_PENDING'));
});

test('P1-R01-AC02: unsafe, placeholder, HTTP, private, and portal-only URLs are rejected', () => {
  assert.equal(isSafeDisplayRegulatoryUrl('https://example.invalid/doc.pdf'), false);
  assert.equal(isSafeDisplayRegulatoryUrl('http://www.mca.gov.in/doc.pdf'), false);
  assert.equal(isSafeDisplayRegulatoryUrl('https://127.0.0.1/doc.pdf'), false);
  assert.equal(isSafeDisplayRegulatoryUrl('https://egazette.gov.in/'), false);
  assert.equal(validateRegulatorySourceUrl('https://example.invalid/a.pdf', 'PRIMARY_ACT').valid, false);
  assert.equal(validateRegulatorySourceUrl('http://www.rbi.org.in/a.pdf', 'EXTERNAL_DIRECTIVE').valid, false);
  assert.equal(validateRegulatorySourceUrl('https://127.0.0.1/a.pdf', 'AMENDMENT').valid, false);
  assert.equal(validateRegulatorySourceUrl('https://egazette.gov.in/', 'AMENDMENT').valid, false);
  assert.equal(validateRegulatorySourceUrl('https://spoofed.evil.com/a.pdf', 'AMENDMENT').valid, false);
  assert.equal(validateRegulatorySourceUrl(CANDIDATE_COMPANIES_ACT_2013_URL, 'PRIMARY_ACT').valid, true);
});

test('P1-R01-AC08 & P1-R02-AC05: half-open [from, to) allows adjacent windows and blocks overlaps', () => {
  assert.equal(isDateInHalfOpenWindow('2026-03-31', '2026-04-01', '2027-04-01'), false);
  assert.equal(isDateInHalfOpenWindow('2026-04-01', '2026-04-01', '2027-04-01'), true);
  assert.equal(isDateInHalfOpenWindow('2027-03-31', '2026-04-01', '2027-04-01'), true);
  assert.equal(isDateInHalfOpenWindow('2027-04-01', '2026-04-01', '2027-04-01'), false);
  assert.equal(windowsOverlapHalfOpen('2026-04-01', '2026-05-01', '2026-05-01', '2026-06-01'), false);
  assert.equal(windowsOverlapHalfOpen('2026-04-01', '2026-05-02', '2026-05-01', '2026-06-01'), true);

  const adjacentCheck = validateCatalogueForPublication(
    [
      {
        clauseCode: 'TEST-C1',
        citation: 'Nidhi Rules 2014 r.13(1)',
        sourceCode: 'SRC-2014',
        sourcePage: 'p.7',
        handlerKey: 'D07_DEPOSIT_PRODUCT_TENURE',
        effectiveFrom: '2026-04-01',
        effectiveTo: '2026-05-01',
        applicableCohorts: ['POST_2022'],
      },
      {
        clauseCode: 'TEST-C1',
        citation: 'Nidhi Rules 2014 r.13(1)',
        sourceCode: 'SRC-2014',
        sourcePage: 'p.7',
        handlerKey: 'D07_DEPOSIT_PRODUCT_TENURE',
        effectiveFrom: '2026-05-01',
        effectiveTo: '2026-06-01',
        applicableCohorts: ['POST_2022'],
      },
    ],
    new Set(['SRC-2014']),
  );
  assert.equal(adjacentCheck.valid, true);

  const overlapCheck = validateCatalogueForPublication(
    [
      {
        clauseCode: 'TEST-C1',
        citation: 'Nidhi Rules 2014 r.13(1)',
        sourceCode: 'SRC-2014',
        sourcePage: 'p.7',
        handlerKey: 'D07_DEPOSIT_PRODUCT_TENURE',
        effectiveFrom: '2026-04-01',
        effectiveTo: '2026-05-02',
        applicableCohorts: ['POST_2022'],
      },
      {
        clauseCode: 'TEST-C1',
        citation: 'Nidhi Rules 2014 r.13(1)',
        sourceCode: 'SRC-2014',
        sourcePage: 'p.7',
        handlerKey: 'D07_DEPOSIT_PRODUCT_TENURE',
        effectiveFrom: '2026-05-01',
        effectiveTo: '2026-06-01',
        applicableCohorts: ['POST_2022'],
      },
    ],
    new Set(['SRC-2014']),
  );
  assert.equal(overlapCheck.valid, false);
});

test('P1-R02-AC01 & AC04: Asia/Kolkata date handling and SCHEDULED vs ACTIVE vs REVOKED lifecycle', () => {
  // 2026-12-21T19:00:00Z is 2026-12-22 00:30 IST
  assert.equal(formatIndiaBusinessDate(new Date('2026-12-21T19:00:00.000Z')), '2026-12-22');
  assert.equal(isValidBusinessDate('2026-02-30'), false);
  assert.equal(isValidBusinessDate('2026-12-22'), true);
  assert.throws(() => parseBusinessDateUtc('2026-13-01'), /NIDHI_INVALID_BUSINESS_DATE/);

  const scheduled = classifyPolicyVersionLifecycle({
    versionCode: 'NIDHI-PROD-V2',
    legalEntityRef: 'entity-1',
    appliesFromIso: '2027-01-01',
    appliesUntilIso: '2028-01-01',
    asOfDateIso: '2026-12-22',
    isApproved: true,
    isRejected: false,
    isRevoked: false,
    sourceRegister: [{ ruleId: 'N01', url: 'https://www.mca.gov.in/doc.pdf', reviewStatus: 'OFFICIAL_ARCHIVE_VERIFIED' }],
    hasPublishedProfessionalBundle: true,
  });
  assert.equal(scheduled.reviewStatus, 'APPROVED');
  assert.equal(scheduled.effectiveStatus, 'SCHEDULED');
  assert.equal(scheduled.operationalEligibility, 'STALE');

  const synthetic = classifyPolicyVersionLifecycle({
    versionCode: 'NIDHI-SANDBOX-V1',
    legalEntityRef: 'synthetic-demo',
    appliesFromIso: '2026-01-01',
    appliesUntilIso: '2027-01-01',
    asOfDateIso: '2026-12-22',
    isApproved: true,
    isRejected: false,
    isRevoked: false,
    sourceRegister: [{ ruleId: 'N01', url: 'https://www.mca.gov.in/doc.pdf', reviewStatus: 'OFFICIAL_ARCHIVE_PENDING' }],
    hasPublishedProfessionalBundle: false,
  });
  assert.equal(synthetic.isSyntheticTraining, true);
  assert.equal(synthetic.effectiveStatus, 'ACTIVE');
  assert.equal(synthetic.operationalEligibility, 'ELIGIBLE_SANDBOX_SIMULATION');

  const revoked = classifyPolicyVersionLifecycle({
    versionCode: 'NIDHI-PROD-V2',
    legalEntityRef: 'entity-1',
    appliesFromIso: '2026-01-01',
    appliesUntilIso: '2027-01-01',
    asOfDateIso: '2026-12-22',
    isApproved: true,
    isRejected: false,
    isRevoked: true,
    sourceRegister: [],
  });
  assert.equal(revoked.reviewStatus, 'REVOKED');
  assert.equal(revoked.effectiveStatus, 'REVOKED');
  assert.equal(revoked.operationalEligibility, 'BLOCKED');
});

test('P1-R02-AC02 & AC08: N01-N13 crosswalk covers all 13 families and canonical digest is order-invariant', () => {
  const crosswalk = buildN01ToN13Crosswalk();
  assert.equal(crosswalk.length, 13);
  assert.deepEqual(
    crosswalk.map((c) => c.familyCode),
    ['N01', 'N02', 'N03', 'N04', 'N05', 'N06', 'N07', 'N08', 'N09', 'N10', 'N11', 'N12', 'N13'],
  );
  assert.ok(crosswalk.every((c) => c.clauses.length > 0), 'Every N01-N13 family must map to >= 1 clause');

  const d1 = computeCanonicalPolicyDigestFromFields({
    versionCode: 'V1',
    legalEntityRef: 'E1',
    legalRegime: 'R1',
    appliesFrom: '2026-04-01',
    appliesUntil: '2027-04-01',
    sourceRegister: [
      { ruleId: 'N02', url: 'https://a.gov.in', section: 'r.8' },
      { ruleId: 'N01', url: 'https://b.gov.in', section: 's.406' },
    ],
  });
  const d2 = computeCanonicalPolicyDigestFromFields({
    versionCode: 'V1',
    legalEntityRef: 'E1',
    legalRegime: 'R1',
    appliesFrom: '2026-04-01',
    appliesUntil: '2027-04-01',
    sourceRegister: [
      { ruleId: 'N01', url: 'https://b.gov.in', section: 's.406' },
      { ruleId: 'N02', url: 'https://a.gov.in', section: 'r.8' },
    ],
  });
  assert.equal(d1, d2);
});

test('P1-R01-AC10: repairNidhiSyntheticFixtures maps per-rule URLs and marks unknown rules unresolved on dry-run', async () => {
  const createdAnnotations: Array<Record<string, unknown>> = [];
  const fakePrisma = {
    tenant: {
      findFirst: async () => ({ id: 'sandbox-tenant', name: 'Sandbox', slug: 'sandbox' }),
    },
    nidhiCompanyApplicabilityProfile: {
      findFirst: async () => ({ isSyntheticTraining: true }),
    },
    nidhiPolicyVersion: {
      count: async () => 1,
      findMany: async () => [
        {
          id: 'pv-1',
          versionCode: 'NIDHI-SANDBOX-V1',
          evidenceHash: '0123456789abcdef'.repeat(4),
          approval: { signedEvidenceHash: 'fedcba9876543210'.repeat(4) },
          sourceRegister: [
            { ruleId: 'N04', url: 'https://example.invalid/n04' },
            { ruleId: 'N05', url: 'https://example.invalid/n05' },
            { ruleId: 'N99', url: 'https://example.invalid/unknown' },
          ],
        },
      ],
    },
    nidhiProvenanceAnnotation: {
      findMany: async () => [],
      create: async (args: { data: Record<string, unknown> }) => {
        createdAnnotations.push(args.data);
        return args.data;
      },
    },
    appSetting: {
      findUnique: async () => null,
      upsert: async () => null,
    },
    nidhiPolicyDecision: { findMany: async () => [] },
    nidhiComplianceEvaluationSnapshot: { findMany: async () => [] },
    nidhiStatutoryInput: { findMany: async () => [] },
    nidhiShareTerms: { findMany: async () => [] },
    nidhiDepositLimits: { findMany: async () => [] },
  };

  const dryRun = await repairNidhiSyntheticFixtures({
    prisma: fakePrisma as unknown as Parameters<typeof repairNidhiSyntheticFixtures>[0]['prisma'],
    apply: false,
    tenantId: 'sandbox-tenant',
  });
  assert.equal(dryRun.annotationsCreated, 0);
  assert.equal(createdAnnotations.length, 0);
  assert.equal(dryRun.changes.length, 3);
  assert.deepEqual(
    dryRun.changes.map((c) => c.field),
    ['sourceRegister.N04', 'sourceRegister.N05', 'sourceRegister.N99'],
  );

  const applied = await repairNidhiSyntheticFixtures({
    prisma: fakePrisma as unknown as Parameters<typeof repairNidhiSyntheticFixtures>[0]['prisma'],
    apply: true,
    tenantId: 'sandbox-tenant',
    approvalRef: 'APPR-R01-01',
    backupRef: 'BKP-R01-01',
  });
  assert.equal(applied.annotationsCreated, 3);
  const n04 = createdAnnotations.find((a) => a.originalField === 'sourceRegister.N04');
  const n05 = createdAnnotations.find((a) => a.originalField === 'sourceRegister.N05');
  const n99 = createdAnnotations.find((a) => a.originalField === 'sourceRegister.N99');
  assert.match(String(n04?.correctedReference), /mca\.gov\.in/);
  assert.match(String(n05?.correctedReference), /rbi\.org\.in/);
  assert.equal(n99?.defectCategory, 'UNRESOLVED_SOURCE_MAPPING');
  assert.equal(n99?.correctedReference, null);
});
