import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  NIDHI_CUSTOMER_PHASE5_API_PATH,
  isNidhiSandboxRoute,
  isNidhiWorkspaceRoute,
} from '../lib/nidhi/edition';
import {
  evaluateHostedBuildParity,
  evaluateRdComparatorParity,
} from '../lib/nidhi/phase5Calculators';
import { listScenarioCatalog } from '../lib/nidhi/execution/scenarioCatalog';
import { evaluateProductionReadinessReport } from '../lib/nidhi/execution/router';
import { SCOPED_MODELS } from '../lib/scope';

test('Phase 5 schema models & allowlists registered cleanly', () => {
  for (const model of ['NidhiOperationalBlocker', 'NidhiReleaseManifest', 'NidhiUatEvidenceRecord']) {
    assert.ok(SCOPED_MODELS.includes(model as (typeof SCOPED_MODELS)[number]), `Missing ${model} in SCOPED_MODELS`);
  }

  const prev = {
    NIDHI_CUSTOMER_WORKSPACE: process.env.NIDHI_CUSTOMER_WORKSPACE,
    DEPLOYMENT_EDITION: process.env.DEPLOYMENT_EDITION,
    NIDHI_ENVIRONMENT: process.env.NIDHI_ENVIRONMENT,
    NIDHI_TENANT_ID: process.env.NIDHI_TENANT_ID,
    NIDHI_ORIGIN: process.env.NIDHI_ORIGIN,
    DATABASE_URL: process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
  };
  try {
    process.env.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
    process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
    process.env.NIDHI_ENVIRONMENT = 'sandbox';
    process.env.NIDHI_TENANT_ID = 'unit-test-tenant';
    process.env.NIDHI_ORIGIN = 'http://127.0.0.1:3000';
    process.env.DATABASE_URL = 'mysql://root:root@127.0.0.1:3307/nidhi_sandbox_local';
    process.env.NODE_ENV = 'test';
    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_PHASE5_API_PATH, 'GET'), true);
    assert.equal(isNidhiWorkspaceRoute(NIDHI_CUSTOMER_PHASE5_API_PATH, 'POST'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_PHASE5_API_PATH, 'GET'), true);
    assert.equal(isNidhiSandboxRoute(NIDHI_CUSTOMER_PHASE5_API_PATH, 'POST'), true);
  } finally {
    process.env.NIDHI_CUSTOMER_WORKSPACE = prev.NIDHI_CUSTOMER_WORKSPACE;
    process.env.DEPLOYMENT_EDITION = prev.DEPLOYMENT_EDITION;
    process.env.NIDHI_ENVIRONMENT = prev.NIDHI_ENVIRONMENT;
    process.env.NIDHI_TENANT_ID = prev.NIDHI_TENANT_ID;
    process.env.NIDHI_ORIGIN = prev.NIDHI_ORIGIN;
    process.env.DATABASE_URL = prev.DATABASE_URL;
    process.env.NODE_ENV = prev.NODE_ENV;
  }
});

test('RD comparator parity explicitly distinguishes equal-month (+15/+140/+635) from actual/365 (12,516)', () => {
  const parity = evaluateRdComparatorParity();
  assert.equal(parity.comparable, false);
  assert.equal(parity.equalMonthVectors.length, 3);
  assert.equal(parity.equalMonthVectors[0].varianceSourceMinusEngine, '15.00');
  assert.equal(parity.equalMonthVectors[1].varianceSourceMinusEngine, '140.00');
  assert.equal(parity.equalMonthVectors[2].varianceSourceMinusEngine, '635.00');
  assert.ok(parity.equalMonthVectors.every((v) => v.matchesConditionalVariance));
  assert.equal(parity.actual365ReferenceVector.maturityAmount, '12516.00');
});

test('Hosted build parity detector separates LOCAL_ONLY, MISMATCHED, UNVERIFIED and VALIDATED', () => {
  assert.equal(
    evaluateHostedBuildParity({ localBuildSha: 'sha1', localMigrationVersion: 'mig1' }).status,
    'LOCAL_ONLY',
  );
  assert.equal(
    evaluateHostedBuildParity({
      localBuildSha: 'sha1',
      localMigrationVersion: 'mig1',
      hostedBuildSha: 'sha2',
      hostedMigrationVersion: 'mig1',
      hostedSmokePassed: true,
    }).status,
    'HOSTED_MISMATCHED',
  );
  assert.equal(
    evaluateHostedBuildParity({
      localBuildSha: 'sha1',
      localMigrationVersion: 'mig1',
      hostedBuildSha: 'sha1',
      hostedMigrationVersion: 'mig1',
      hostedSmokePassed: false,
    }).status,
    'HOSTED_UNVERIFIED',
  );
  assert.equal(
    evaluateHostedBuildParity({
      localBuildSha: 'sha1',
      localMigrationVersion: 'mig1',
      hostedBuildSha: 'sha1',
      hostedMigrationVersion: 'mig1',
      hostedSmokePassed: true,
    }).status,
    'HOSTED_VALIDATED',
  );
});

test('Sandbox contract catalog covers SB-01..SB-15 and keeps production readiness NO-GO by default', () => {
  const catalog = listScenarioCatalog();
  const codes = new Set(catalog.map((c) => c.code));
  for (let i = 1; i <= 15; i++) {
    const prefix = `SB_${String(i).padStart(2, '0')}_`;
    assert.ok([...codes].some((c) => c.startsWith(prefix)), `Missing ${prefix}* contract scenario`);
  }
  const prodReport = evaluateProductionReadinessReport({
    env: {},
    productReady: true,
    policiesApproved: true,
    accountingConfigured: true,
    mandatoryCriteriaPassed: true,
    reconciliationReady: true,
  });
  assert.equal(prodReport.authorized, false);
  assert.equal(prodReport.status, 'NO-GO');
});
