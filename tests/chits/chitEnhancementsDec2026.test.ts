import assert from 'node:assert/strict';
import { validateChitConfig, computeAutomatedBidBounds } from '@/lib/chits/validation';
import { computeSubscriptionBalances } from '@/lib/chits/engineCalculator';
import { simulateChitLifecycle } from '@/lib/chits/simulator';
import {
  computeEligibleReleaseDate,
  resolveStatutoryDepositDisplayStatus,
} from '@/lib/chits/statutoryDeposit';

// 1. ADJUST_CURRENT_DUE validation & balance computation
assert.doesNotThrow(() =>
  validateChitConfig({
    dividendDistribution: 'ADJUST_CURRENT_DUE',
  }),
);

const currentBal = computeSubscriptionBalances(
  {
    dueAmount: 950,
    dividendAmount: 50,
    paidAmount: 0,
  },
  'ADJUST_CURRENT_DUE',
);
assert.equal(currentBal.baseDueAmount, 1000, 'ADJUST_CURRENT_DUE should reconstruct baseDueAmount without double subtraction');
assert.equal(currentBal.netDue, 950);
assert.equal(currentBal.outstanding, 950);

const simCurrent = simulateChitLifecycle({
  engineType: 'AUCTION_STANDARD',
  chitValue: 10000,
  totalMembers: 10,
  durationMonths: 10,
  monthlyContrib: 1000,
  commissionPct: 5,
  dividendDistribution: 'ADJUST_CURRENT_DUE',
  bidSchedule: Array.from({ length: 10 }, () => 9000),
});
assert.ok(simCurrent.cycles[0].dividendPerTicket > 0);
assert.equal(
  simCurrent.cycles[0].nonPrizedInstalmentThisCycle,
  1000 - simCurrent.cycles[0].dividendPerTicket,
  'Cycle 1 instalment should drop immediately by cycle 1 dividend',
);
assert.equal(simCurrent.cycles[0].nextCycleNetDueNonPrized, 1000, 'Next cycle remains base 1000 until next auction');

// 2. Period 1 / Sec. 20 Statutory Deposit 2-month default lock-in
const depDate = new Date('2026-01-15T00:00:00.000Z');
const relDate = computeEligibleReleaseDate({
  depositDate: depDate,
  releaseRule: 'TWO_MONTHS',
});
assert.ok(relDate, 'TWO_MONTHS release rule must compute an eligible release date');
assert.equal(relDate.toISOString().slice(0, 10), '2026-03-15');

assert.equal(
  resolveStatutoryDepositDisplayStatus({
    status: 'deposited_pledged',
    eligibleReleaseDate: new Date('2099-01-01T00:00:00.000Z'),
  }),
  'deposited_pledged',
);
assert.equal(
  resolveStatutoryDepositDisplayStatus({
    status: 'deposited_pledged',
    eligibleReleaseDate: new Date('2020-01-01T00:00:00.000Z'),
  }),
  'eligible_for_release',
);

// 3. Reverse Prize (9500 -> ...) vs Standard Discount (500 -> ...) on 10,000 chit @ 5% commission
const discountModeBounds = computeAutomatedBidBounds({
  chitValue: 10000,
  commissionPct: 5,
  bidStartAtCommission: true,
  maxDiscountPct: 40,
  bidIncrement: 100,
  bidInputMode: 'DISCOUNT_ASCENDING',
  currentHighestDiscount: 0,
});
assert.equal(discountModeBounds.bidInputMode, 'DISCOUNT_ASCENDING');
assert.equal(discountModeBounds.startingDiscount, 500);
assert.equal(discountModeBounds.startingPrize, 9500);
assert.equal(discountModeBounds.nextValidDiscount, 500);
assert.equal(discountModeBounds.nextValidPrize, 9500);
assert.equal(discountModeBounds.templatePrizes[0].discountAmount, 500);
assert.equal(discountModeBounds.templatePrizes[0].prizeAmount, 9500);
assert.equal(discountModeBounds.templatePrizes[1].discountAmount, 600);
assert.equal(discountModeBounds.templatePrizes[1].prizeAmount, 9400);

const prizeModeBounds = computeAutomatedBidBounds({
  chitValue: 10000,
  commissionPct: 5,
  bidStartAtCommission: true,
  maxDiscountPct: 40,
  bidIncrement: 100,
  bidInputMode: 'PRIZE_DESCENDING',
  currentHighestDiscount: 0,
});
assert.equal(prizeModeBounds.bidInputMode, 'PRIZE_DESCENDING');
assert.equal(prizeModeBounds.startingPrize, 9500);

console.log('chitEnhancementsDec2026 tests passed');
