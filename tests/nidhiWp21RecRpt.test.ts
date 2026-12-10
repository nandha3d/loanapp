import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildExportArtifactDigest,
  computeArrearsAgingBucket,
  computeNidhiAssetClassification,
  computeProvisionDelta,
  otsSettlementSchema,
} from '../lib/nidhi/recoveryProvisioningRules';

test('WP21 pure rules: REC arrears, asset classification, provisioning delta & RPT export checksums', async (t) => {
  await t.test('US-REC-001/002: aging buckets and Nidhi asset classification bands', () => {
    assert.equal(computeArrearsAgingBucket(0), 'CURRENT');
    assert.equal(computeArrearsAgingBucket(15), '1-30');
    assert.equal(computeArrearsAgingBucket(45), '31-60');
    assert.equal(computeArrearsAgingBucket(75), '61-90');
    assert.equal(computeArrearsAgingBucket(120), '90+');

    assert.equal(computeNidhiAssetClassification(30).assetClass, 'STANDARD');
    assert.equal(computeNidhiAssetClassification(95).assetClass, 'SUB_STANDARD');
    assert.equal(computeNidhiAssetClassification(200).assetClass, 'DOUBTFUL_1');
    assert.equal(computeNidhiAssetClassification(400).assetClass, 'DOUBTFUL_2');
    assert.equal(computeNidhiAssetClassification(800).assetClass, 'DOUBTFUL_3');
    assert.equal(computeNidhiAssetClassification(1200).assetClass, 'LOSS');
  });

  await t.test('US-REC-003: provisioning delta charge and reversal math', () => {
    const charge = computeProvisionDelta({
      outstandingPrincipal: '100000.00',
      provisionRatePct: '10.00',
      previousProvision: '400.00',
    });
    assert.equal(charge.targetProvision, '10000.00');
    assert.equal(charge.delta, '9600.00');
    assert.equal(charge.direction, 'CHARGE');

    const reversal = computeProvisionDelta({
      outstandingPrincipal: '50000.00',
      provisionRatePct: '0.40',
      previousProvision: '5000.00',
    });
    assert.equal(reversal.targetProvision, '200.00');
    assert.equal(reversal.delta, '-4800.00');
    assert.equal(reversal.direction, 'REVERSAL');
  });

  await t.test('US-REC-005 & US-RPT-005: OTS schema and deterministic export checksum', () => {
    const ots = otsSettlementSchema.parse({
      loanId: 'loan_1',
      settlementType: 'OTS',
      approvedSettlementAmount: '45000.00',
      waiverAmount: '5000.00',
      reason: 'Board approved one-time settlement',
      evidenceHash: 'a'.repeat(64),
    });
    assert.equal(ots.settlementType, 'OTS');

    const h1 = buildExportArtifactDigest({ reportType: 'AGED_ARREARS', asOfDate: '2026-12-10' });
    const h2 = buildExportArtifactDigest({ reportType: 'AGED_ARREARS', asOfDate: '2026-12-10' });
    assert.equal(h1, h2);
    assert.equal(h1.length, 64);
  });
});
