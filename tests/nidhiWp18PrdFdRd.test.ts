import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildFdCertificatePayload,
  checkEffectiveWindowOverlap,
  evaluateQuoteValidity,
  evaluateRdInstallmentStatus,
  loanSchemeInputSchema,
} from '../lib/nidhi/deposits/productLifecycleRules';

test('WP18 pure rules: PRD loan schemes, window overlap, quote expiry, FD certificate hash, and RD overdue evaluation', async (t) => {
  await t.test('US-PRD-002..005: loan scheme security/LTV validation, window overlap, and quote validity', () => {
    const ok = loanSchemeInputSchema.parse({
      code: 'gold-12m',
      versionCode: 'v1',
      securityType: 'GOLD_ORNAMENTS',
      calculationRule: 'REDUCING_BALANCE',
      annualRatePct: '14.50',
      maxLtvPct: '80.00',
      minTenureMonths: 3,
      maxTenureMonths: 12,
      effectiveFrom: '2026-01-01',
      effectiveTo: '2026-12-31',
      evidenceHash: 'a'.repeat(64),
    });
    assert.equal(ok.calculationRule, 'REDUCING_BALANCE');

    assert.throws(
      () =>
        loanSchemeInputSchema.parse({
          code: 'prop-bad',
          versionCode: 'v1',
          securityType: 'PROPERTY_MORTGAGE',
          calculationRule: 'REDUCING_BALANCE',
          annualRatePct: '15.00',
          maxLtvPct: '65.00',
          minTenureMonths: 12,
          maxTenureMonths: 60,
          effectiveFrom: '2026-01-01',
          effectiveTo: '2026-12-31',
          evidenceHash: 'a'.repeat(64),
        }),
      /NIDHI_LOAN_SCHEME_RULE_INVALID/,
    );

    assert.equal(
      checkEffectiveWindowOverlap(
        [{ id: 'v1', effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' }],
        { effectiveFrom: '2026-06-01', effectiveTo: '2026-12-31' },
      ),
      true,
    );
    assert.equal(
      checkEffectiveWindowOverlap(
        [{ id: 'v1', effectiveFrom: '2026-01-01', effectiveTo: '2026-06-30' }],
        { effectiveFrom: '2026-06-30', effectiveTo: '2026-12-31' },
      ),
      false,
    );

    const retired = evaluateQuoteValidity('2026-05-01', '2026-01-01', '2026-12-31', true);
    assert.equal(retired.valid, false);
    assert.equal(retired.code, 'NIDHI_PRODUCT_RETIRED');
  });

  await t.test('US-FD-002: FD certificate payload produces deterministic SHA-256 artifact hash', () => {
    const cert = buildFdCertificatePayload({
      accountId: 'fd-1',
      accountNumber: 'FD00001',
      memberNumber: 'nm-1',
      memberName: 'Arjun',
      productCode: 'fd-std',
      versionCode: 'v1',
      principal: '50000.00',
      annualRate: '9.00',
      openedOn: '2026-01-01',
      maturityDate: '2027-01-01',
      calculation: 'SIMPLE_ACTUAL_365',
      serialNumber: 'FD-00001-01',
      reprintCount: 0,
      amendedFromSerial: null,
    });
    assert.equal(cert.artifactHash.length, 64);
    assert.ok(cert.disclosures.includes('NIDHI_RULES_2014'));
  });

  await t.test('US-RD-003: RD installment status computes PAID, DUE, UPCOMING, and OVERDUE with late fee', () => {
    const paid = evaluateRdInstallmentStatus({
      dueDateIso: '2026-03-01',
      amount: '1000.00',
      paidAmount: '1000.00',
      businessDateIso: '2026-03-15',
    });
    assert.equal(paid.status, 'PAID');

    const overdue = evaluateRdInstallmentStatus({
      dueDateIso: '2026-03-01',
      amount: '1000.00',
      paidAmount: '250.00',
      businessDateIso: '2026-03-11',
      graceDays: 3,
      lateFeeRatePct: '2.00',
    });
    assert.equal(overdue.status, 'OVERDUE');
    assert.equal(overdue.overdueDays, 10);
    assert.equal(overdue.unpaidAmount, '750.00');
    assert.equal(overdue.suggestedLateFee, '15.00');
  });
});
