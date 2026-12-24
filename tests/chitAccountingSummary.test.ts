import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { calculateChitAccountingMetrics } from '../lib/accounting/chitSummary';

import prisma from '../lib/db';
import { getAccountingSummary } from '../lib/accounting/summary';

const fixture = {
  groups: [
    { status: 'active', chitValue: 100000, startDate: '2026-01-01' },
    { status: 'closed', chitValue: 50000, startDate: '2025-01-01' },
  ],
  subscriptions: [
    { dueDate: '2026-07-05', paidAt: '2026-07-06', dueAmount: 1000, dividendAmount: 100, interestAmount: 20, penaltyAmount: 10, paidAmount: 500 },
    { dueDate: '2026-06-05', paidAt: '2026-06-06', dueAmount: 1000, dividendAmount: 0, interestAmount: 0, penaltyAmount: 0, paidAmount: 1000 },
  ],
  auctions: [
    { auctionDate: '2026-07-10', completedAt: '2026-07-10', status: 'completed', prizeAmount: 80000, dividend: 15000 },
    { auctionDate: '2026-06-10', completedAt: '2026-06-10', status: 'completed', prizeAmount: 70000, dividend: 12000 },
  ],
  fromDate: '2026-07-01',
  toDate: '2026-07-31',
};
const metrics = calculateChitAccountingMetrics(fixture);

assert.deepEqual(metrics, {
  activeChitValue: 100000,
  contributionsCollected: 500,
  subscriptionReceivable: 430,
  prizePayouts: 80000,
  dividendsDistributed: 15000,
  activeGroups: 1,
});

// Run the shared web and v1 service against an isolated, synthetic book.
async function verifySummary() {
  const restore: Array<() => void> = [];
  function stub(model: object, method: string, value: unknown) {
    const original = Reflect.get(model, method);
    restore.push(() => Reflect.set(model, method, original));
    Reflect.set(model, method, async () => value);
  }
  try {
    for (const model of [prisma.accountEntry, prisma.walletTransaction, prisma.user]) stub(model, 'findMany', []);
    stub(prisma.walletTransaction, 'aggregate', { _sum: { amount: 0 } });
    stub(prisma.branchCashAccount, 'aggregate', { _sum: { balance: 500 } });
    stub(prisma.agentAccount, 'aggregate', { _sum: { balance: 100 } });
    stub(prisma.chitGroup, 'findMany', fixture.groups);
    stub(prisma.chitSubscription, 'findMany', fixture.subscriptions);
    stub(prisma.chitAuction, 'findMany', fixture.auctions);
    const chit = await getAccountingSummary('test', 'chitfunds', 'branch', { from: fixture.fromDate, to: fixture.toDate });
    assert.equal(chit.kind, 'chit');
    assert.deepEqual(chit.rangedChitMetrics, metrics);
    assert.equal(chit.chitMetrics.contributionsCollected, 1500);
    assert.equal(chit.netWorth, 1030);
    stub(prisma.loan, 'findMany', []);
    stub(prisma.instalment, 'aggregate', { _sum: { dueAmount: 300, receivedAmount: 100 } });
    const loans = await getAccountingSummary('test', 'microlending', 'branch');
    assert.equal(loans.kind, 'lending');
    assert.equal(loans.netWorth, 800);
    assert.equal('rangedChitMetrics' in loans, false);
  } finally {
    restore.reverse().forEach(reset => reset());
  }
}
const clientSource = readFileSync(join(process.cwd(), 'app/(dashboard)/[module]/accounting/AccountingClient.tsx'), 'utf8');
const pageSource = readFileSync(join(process.cwd(), 'app/(dashboard)/[module]/accounting/page.tsx'), 'utf8');
assert.match(clientSource, /summary.rangedChitMetrics/);
for (const label of ['Active Chit Value', 'Contributions Collected', 'Subscription Receivable', 'Prize Payouts', 'Dividends Distributed', 'Active Groups']) {
  assert.match(clientSource, new RegExp(label), `chit accounting must render ${label}`);
}
assert.match(pageSource, /chit contributions, auction payouts, dividends, and expenses/, 'chit accounting subtitle must use chit vocabulary');

verifySummary().then(() => console.log('chit accounting summary tests passed'));
