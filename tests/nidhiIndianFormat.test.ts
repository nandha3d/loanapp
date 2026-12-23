import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  amountInIndianWords,
  computeDepositPeriodBreakdown,
  formatIndianDate,
  formatIndianInr,
  formatIndianNumber,
} from '../lib/nidhi/indianFormat';
import { formatDepositInr } from '../app/nidhi/app/deposits/depositTypes';

test('Indian currency, number, date, period & words formatting', async (t) => {
  await t.test('formats Indian lakh/crore grouping across all 6 UI languages (including kn/ml)', () => {
    for (const lang of ['en', 'ta', 'hi', 'te', 'kn', 'ml']) {
      assert.equal(formatDepositInr(lang, '500000.00'), '₹5,00,000.00');
      assert.equal(formatDepositInr(lang, 12345678.5), '₹1,23,45,678.50');
      assert.equal(formatDepositInr(lang, '1000'), '₹1,000.00');
      assert.equal(formatDepositInr(lang, null), '—');
      assert.equal(formatDepositInr(lang, ''), '—');
    }
    assert.equal(formatIndianInr('1088.00'), '₹1,088.00');
    assert.equal(formatIndianInr('9999999999999999.25'), '₹9,99,99,99,99,99,99,999.25');
    assert.equal(formatIndianInr('-500000.00'), '-₹5,00,000.00');
    assert.equal(formatIndianNumber(1234567), '12,34,567');
  });

  await t.test('formats ISO dates as DD-MM-YYYY', () => {
    assert.equal(formatIndianDate('2027-04-03'), '03-04-2027');
    assert.equal(formatIndianDate('2026-12-23T12:00:00.000Z'), '23-12-2026');
    assert.equal(formatIndianDate(null), '—');
  });

  await t.test('computes deposit period breakdown (years/months/days)', () => {
    assert.deepEqual(computeDepositPeriodBreakdown(12, '2026-04-03', '2027-04-03'), {
      years: 1,
      months: 0,
      days: 0,
    });
    assert.deepEqual(computeDepositPeriodBreakdown(15, '2026-01-10', '2027-04-25'), {
      years: 1,
      months: 3,
      days: 15,
    });
    assert.deepEqual(computeDepositPeriodBreakdown(18), {
      years: 1,
      months: 6,
      days: 0,
    });
  });

  await t.test('converts INR amounts to Indian banking words', () => {
    assert.equal(amountInIndianWords('0.00'), 'Rupees Zero Only');
    assert.equal(amountInIndianWords('1000.00'), 'Rupees One Thousand Only');
    assert.equal(amountInIndianWords('1088.00'), 'Rupees One Thousand Eighty Eight Only');
    assert.equal(amountInIndianWords('500000.00'), 'Rupees Five Lakh Only');
    assert.equal(
      amountInIndianWords('12345678.50'),
      'Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Paise Fifty Only',
    );
    assert.equal(amountInIndianWords('1000000000.00'), 'Rupees One Hundred Crore Only');
    assert.equal(amountInIndianWords('-500.25'), 'Minus Rupees Five Hundred and Paise Twenty Five Only');
    assert.equal(amountInIndianWords(null), '');
  });
});
