import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import { prepareDecimalJournal, prepareDecimalJournalReversal } from '../lib/accounting/journalInput';
import { planNidhiPosting } from '../lib/accounting/nidhiPostingPlan';

const debit = (amount: string) => ({ accountId: 'cash-fixture', debit: amount, credit: '0' });
const credit = (accountId: string, amount: string) => ({ accountId, debit: '0', credit: amount });

test('FD, RD and split receipt fixtures balance at paise precision', () => {
  for (const [amount, credits] of [
    ['100000.00', [credit('fd-fixture', '100000')]],
    ['100.00', [credit('rd-fixture', '100')]],
    ['2500.00', [credit('principal-fixture', '2000'), credit('interest-fixture', '500')]],
    ['3600.00', [credit('fd-fixture', '3500'), credit('rd-fixture', '99.99'), credit('interest-fixture', '0.01')]],
    ['0.30', [credit('principal-fixture', '0.1'), credit('interest-fixture', '0.2')]],
    ['9999999999999999.99', [credit('fd-fixture', '9999999999999999.99')]],
  ] as const) {
    const journal = prepareDecimalJournal([debit(amount), ...credits]);
    assert.equal(journal.totalDebit.toFixed(2), amount);
    assert.equal(journal.totalCredit.toFixed(2), amount);
    assert.equal(journal.lines.length, 1 + credits.length);
  }
});

test('a single missing paise and cumulative DECIMAL overflow are rejected', () => {
  assert.throws(() => prepareDecimalJournal([debit('100.01'), credit('rd-fixture', '100')]), /UNBALANCED_JOURNAL/);
  assert.throws(() => prepareDecimalJournal([
    debit('9999999999999999.99'), debit('0.01'),
    credit('fd-fixture', '9999999999999999.99'), credit('fd-fixture', '0.01'),
  ]), /JOURNAL_TOTAL_OVERFLOW/);
});

test('non-canonical amounts and incomplete journal lines are rejected', () => {
  for (const amount of [1, NaN, null, undefined, '', '-1', '-0', '+1', '01', '1e2', '1.001', '1\n', ' 1', '10000000000000000', 'Infinity', 'NaN']) {
    assert.throws(() => prepareDecimalJournal([{ ...debit('1'), debit: amount }, credit('fd-fixture', '1')]), /INVALID_JOURNAL_AMOUNT/);
  }
  for (const line of [{ ...debit('1'), credit: '1' }, debit('0')]) {
    assert.throws(() => prepareDecimalJournal([line, credit('fd-fixture', '1')]), /INVALID_JOURNAL_SIDES/);
  }
  for (const lines of [null, [], [debit('1')], [null, debit('1')], new Array(2), [{ ...debit('1'), accountId: ' ' }, debit('1')]]) {
    assert.throws(() => prepareDecimalJournal(lines), /INVALID_JOURNAL_LINES/);
  }
});

const scope = { tenantId: 'synthetic-tenant', appType: 'microlending', branchId: 'synthetic-branch' };
const original = {
  ...scope, id: 'synthetic-entry', status: 'posted', sourceType: 'synthetic-journal', reversedById: null,
  ...prepareDecimalJournal([debit('1000.01'), credit('rd-fixture', '1000.01')]),
};

test('a reversal preserves every paise and swaps the posted source lines', () => {
  const plan = prepareDecimalJournalReversal(scope, original);
  assert.equal(plan.sourceId, original.id);
  assert.deepEqual(plan.lines.map((line) => [line.accountId, line.debit.toFixed(2), line.credit.toFixed(2)]), [
    ['cash-fixture', '0.00', '1000.01'],
    ['rd-fixture', '1000.01', '0.00'],
  ]);
});

test('a reversal rejects cross-scope, previously reversed and inconsistent sources', () => {
  for (const wrongScope of [{ tenantId: 'other' }, { appType: 'other' }, { branchId: 'other' }]) {
    assert.throws(() => prepareDecimalJournalReversal({ ...scope, ...wrongScope }, original), /JOURNAL_REVERSAL_SCOPE_MISMATCH/);
  }
  for (const ineligible of [{ status: 'draft' }, { sourceType: 'reversal' }, { reversedById: 'synthetic-reversal' }]) {
    assert.throws(() => prepareDecimalJournalReversal(scope, { ...original, ...ineligible }), /JOURNAL_NOT_REVERSIBLE/);
  }
  const inconsistent = { ...original, totalDebit: new Prisma.Decimal('1000.02') };
  assert.throws(() => prepareDecimalJournalReversal(scope, inconsistent), /JOURNAL_SOURCE_TOTAL_MISMATCH/);
});

test('synthetic membership, maturity, and annual payout journal vectors retain every paise', () => {
  const subscription = planNidhiPosting('share_subscription', { subscription: '1000.00' });
  const allotment = planNidhiPosting('share_allotment', { allotment: '1000.00' });
  assert.deepEqual(subscription.allocation.map(({ debitKey, creditKey }) => [debitKey, creditKey]),
    [['bank_account', 'share_subscription_pending']]);
  assert.deepEqual(allotment.allocation.map(({ debitKey, creditKey }) => [debitKey, creditKey]),
    [['share_subscription_pending', 'share_capital']]);
  assert.equal(allotment.cash, null);
  const matured = planNidhiPosting('fd_matured', { principal: '100000.00', interest: '10250.00' });
  assert.equal(matured.totalCredit.toFixed(2), '110250.00');
  const amounts = [...Array<string>(11).fill('854.17'), '854.13'];
  const effectiveTotal = amounts.reduce((total, net) =>
    total.plus(planNidhiPosting('interest_paid', { net }).totalDebit), new Prisma.Decimal(0));
  assert.equal(effectiveTotal.toFixed(2), '10250.00');
});
