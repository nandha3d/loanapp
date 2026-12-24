import assert from 'node:assert/strict';
import { encryptField, decryptField, PiiDecryptionError } from '../lib/pii';
import { resolveDigioBaseUrl } from '../lib/kyc/digio';
import { buildRunLineIdempotencyKey } from '../lib/collectionRun';
import { containsRawAadhaarPattern } from '../lib/search/omniSearch';
import { computePaymentModeShares, buildOwnerDailySummary } from '../lib/collection/bulkOutcomes';
import { runSyntheticKycTest } from '../lib/kyc/providers';
import { evaluateSec138Eligibility } from '../lib/legal/noticePolicy';
import { classifyCopilotIntent } from '../lib/ai/opsCopilot';
import { computeCalibratedRecoveryForecast } from '../lib/analytics/recoveryForecast';
import { validateRouteSplitInput } from '../lib/routes/split';

// 1. PII fail-closed decryption (ILP-REQ-039)
const enc = encryptField('my-secret-key', 'unit-test-encryption-key-material-32');
assert.ok(enc && enc.startsWith('enc:field:v1:'));
assert.equal(decryptField(enc, 'unit-test-encryption-key-material-32'), 'my-secret-key');
assert.throws(
  () => decryptField(enc, 'wrong-key-material-that-must-fail-32'),
  PiiDecryptionError,
  'decryptField must fail closed instead of returning raw ciphertext',
);
assert.throws(
  () => decryptField('enc:field:v1:malformed', 'unit-test-encryption-key-material-32'),
  PiiDecryptionError,
);
assert.equal(decryptField('legacy-plain', 'unit-test-encryption-key-material-32'), 'legacy-plain');

// 2. Digio environment routing (ILP-REQ-039)
assert.equal(resolveDigioBaseUrl('sandbox'), 'https://ext.digio.in:444');
assert.equal(resolveDigioBaseUrl('production'), 'https://api.digio.in');
assert.equal(resolveDigioBaseUrl('sandbox', 'https://custom.digio.test/'), 'https://custom.digio.test');

// 3. CollectionRun idempotency key collision fix (ILP-REQ-042)
const k1 = buildRunLineIdempotencyKey('run1', 'inst1', 500, 'cash', 'uuid-a');
const k2 = buildRunLineIdempotencyKey('run1', 'inst1', 500, 'cash', 'uuid-b');
const k1Retry = buildRunLineIdempotencyKey('run1', 'inst1', 500, 'cash', 'uuid-a');
assert.notEqual(k1, k2, 'Distinct submissionIds allow repeat same-amount partial payments');
assert.equal(k1, k1Retry, 'Same submissionId stays retry-idempotent');

// 4. Omni-search raw Aadhaar guard (ILP-REQ-018 / ILP-REQ-034)
assert.equal(containsRawAadhaarPattern('542187659923'), true);
assert.equal(containsRawAadhaarPattern('5421 8765 9923'), true);
assert.equal(containsRawAadhaarPattern('5421-8765-9923'), true);
assert.equal(containsRawAadhaarPattern('DL-1002'), false);
assert.equal(containsRawAadhaarPattern('9876543210'), false);
assert.equal(containsRawAadhaarPattern('TN-38-AB-1234'), false);
assert.equal(containsRawAadhaarPattern('செல்வபிரபு'), false);

// 5. Payment mode breakdown exact 100.00% rounding + zero-state (ILP-REQ-007)
const thirds = computePaymentModeShares([
  { mode: 'cash', amount: 100 },
  { mode: 'upi', amount: 100 },
  { mode: 'bank', amount: 100 },
]);
const pctSum = Math.round(thirds.rows.reduce((s, r) => s + (r.sharePct ?? 0), 0) * 100) / 100;
assert.equal(pctSum, 100, 'Odd thirds must sum strictly to 100.00%');

const zero = computePaymentModeShares([]);
assert.equal(zero.totalAmount, 0);
assert.deepEqual(zero.rows, []);

const zeroMode = computePaymentModeShares([{ mode: 'cash', amount: 0 }]);
assert.equal(zeroMode.rows[0].sharePct, null);

// 6. Owner daily summary zero-PII & deterministic hash (ILP-REQ-014)
const s1 = buildOwnerDailySummary({
  date: '2026-12-23',
  tenantName: 'Test Fin',
  branchName: 'HO',
  appType: 'microlending',
  entries: [{ mode: 'cash', amount: 1500 }, { mode: 'upi', amount: 500 }],
  nilCount: 2,
  absentCount: 1,
});
assert.equal(s1.totalCollected, 2000);
assert.match(s1.whatsappText, /75\.00%/);
assert.match(s1.whatsappText, /25\.00%/);
assert.equal(s1.snapshotHash.length, 64);

// 7. Multi-provider synthetic KYC guard (ILP-REQ-019)
assert.equal(runSyntheticKycTest('setu', '542187659923').ok, false);
assert.equal(runSyntheticKycTest('setu', 'SYNTH-DEMO').ok, true);

// 8. NI Act Section 138 eligibility gate (ILP-REQ-022)
assert.equal(evaluateSec138Eligibility({ hasDishonouredCheque: false }).eligible, false);
assert.equal(evaluateSec138Eligibility({ hasDishonouredCheque: true, chequeNumber: '123456' }).eligible, false);
assert.equal(
  evaluateSec138Eligibility({
    hasDishonouredCheque: true,
    chequeNumber: '123456',
    chequeDate: '2026-12-01',
    bankReturnMemoRef: 'RET-9981',
  }).eligible,
  true,
);

// 9. Zero-PII read-only Copilot guardrails (ILP-REQ-024)
assert.equal(classifyCopilotIntent('delete receipt 102'), 'refused_mutation');
assert.equal(classifyCopilotIntent('show other branch loans'), 'refused_cross_scope');
assert.equal(classifyCopilotIntent('give aadhaar 542187659923'), 'refused_pii');
assert.equal(classifyCopilotIntent('How much collection today?'), 'today_collection');
assert.equal(classifyCopilotIntent('Which route has highest pending?'), 'highest_pending_route');

// 10. Calibrated Week 1-4 Recovery Forecaster (ILP-REQ-025)
const lowSample = computeCalibratedRecoveryForecast({
  history: [{ paid: true, onTime: true }],
  scheduledBuckets: [{ weekIndex: 1, scheduledDue: 1000 }],
  borrowers: [{ borrowerCount: 2, punctualityRatio: 0.9 }, { borrowerCount: 1, punctualityRatio: 0.3 }],
});
assert.equal(lowSample.insufficientData, true);
assert.equal(lowSample.totalProjected30d, null);
assert.equal(lowSample.probabilityRadar.high, 2);
assert.equal(lowSample.probabilityRadar.low, 1);

const cal = computeCalibratedRecoveryForecast({
  history: Array.from({ length: 40 }, (_, i) => ({ paid: i < 30, onTime: i < 25 })),
  scheduledBuckets: [
    { weekIndex: 1, scheduledDue: 1000 },
    { weekIndex: 2, scheduledDue: 2000 },
    { weekIndex: 3, scheduledDue: 1500 },
    { weekIndex: 4, scheduledDue: 500 },
  ],
  borrowers: [{ borrowerCount: 5, punctualityRatio: 0.85 }, { borrowerCount: 3, punctualityRatio: 0.55 }],
});
assert.equal(cal.insufficientData, false);
assert.equal(cal.historicalRecoveryRate, 0.75);
const weekSum = Math.round(cal.weeks.reduce((s, w) => s + (w.projectedRecovery ?? 0), 0) * 100) / 100;
assert.equal(weekSum, cal.totalProjected30d);

// 11. Route split input validation (ILP-REQ-015)
assert.throws(() => validateRouteSplitInput({ sourceRouteId: 'r1', targetRouteId: 'r1', customerIds: ['c1'] }));
assert.throws(() => validateRouteSplitInput({ sourceRouteId: 'r1', newTargetRouteName: 'r2', customerIds: [] }));
assert.deepEqual(validateRouteSplitInput({ sourceRouteId: 'r1', newTargetRouteName: 'r2', customerIds: ['c1', 'c1', 'c2'] }), ['c1', 'c2']);

console.log('✅ All 11 iLendPro parity & Wave 0 security unit checks passed!');
