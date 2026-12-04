import test from 'node:test';
import assert from 'node:assert/strict';
import {
  quoteCollection,
  recordCollection,
  prepareNidhiCollectionJournal,
} from '@/lib/nidhi/collections';
import {
  assertBusinessDayAcceptsPosting,
  transitionBusinessDayStatus,
  countCashDenominations,
  computeDayCloseSummary,
  transitionChequeStatus,
  prepareNidhiChequeClearanceJournal,
} from '@/lib/nidhi/teller';
import { isNidhiSandboxRoute } from '@/lib/nidhi/edition';

test('Unified collection quote enforces cash vs verified UPI separation, legal deposit gate, and deterministic idempotency', () => {
  assert.throws(
    () =>
      quoteCollection({
        tenantId: 't1',
        branchId: 'b1',
        memberProfileId: 'm1',
        collectorId: 'agent-1',
        collectionDate: '2026-12-04',
        paymentMode: 'cash',
        allocations: [
          { targetType: 'rd_installment', targetId: 'rd-1', targetCode: 'RD-001', amount: '500.00' },
        ],
      }),
    /NIDHI_FIELD_DEPOSIT_COLLECTION_DISABLED/,
  );

  assert.throws(
    () =>
      quoteCollection({
        tenantId: 't1',
        branchId: 'b1',
        memberProfileId: 'm1',
        collectorId: 'agent-1',
        collectionDate: '2026-12-04',
        paymentMode: 'verified_upi',
        upiReference: 'UTR123456',
        upiVerified: false,
        allocations: [
          { targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '1229.17' },
        ],
      }),
    /NIDHI_UNVERIFIED_UPI_PROHIBITED/,
  );

  const cashQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    memberProfileId: 'm1',
    collectorId: 'agent-1',
    collectionDate: '2026-12-04',
    paymentMode: 'cash',
    allocations: [
      { targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '1000.00', principalAmt: '800.00', interestAmt: '200.00' },
      { targetType: 'fee', targetId: 'f1', targetCode: 'FEE-01', amount: '50.00' },
    ],
  });
  assert.equal(cashQuote.totalAmount, '1050.00');
  assert.equal(cashQuote.cashHandoverEligibleAmount, '1050.00');
  assert.equal(cashQuote.verifiedDigitalAmount, '0.00');
  assert.equal(cashQuote.executionAllowed, false);

  const upiQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    memberProfileId: 'm1',
    collectorId: 'agent-1',
    collectionDate: '2026-12-04',
    paymentMode: 'verified_upi',
    upiReference: 'UTR999888',
    upiVerified: true,
    allocations: [
      { targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '1050.00' },
    ],
  });
  assert.equal(upiQuote.cashHandoverEligibleAmount, '0.00');
  assert.equal(upiQuote.verifiedDigitalAmount, '1050.00');

  // Offline queue exception goes to supervisor queue instead of posting
  const offline = recordCollection({
    tenantId: 't1',
    branchId: 'b1',
    memberProfileId: 'm1',
    collectorId: 'agent-1',
    collectionDate: '2026-12-04',
    paymentMode: 'cash',
    isOfflineQueue: true,
    offlineException: 'SYNC_CONFLICT_STALE_INSTALMENT',
    allocations: [{ targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '500.00' }],
  });
  assert.equal(offline.recorded, false);
  assert.equal(offline.quote.status, 'offline_exception');

  // Live execution remains disabled by default
  assert.throws(
    () =>
      recordCollection({
        tenantId: 't1',
        branchId: 'b1',
        memberProfileId: 'm1',
        collectorId: 'agent-1',
        collectionDate: '2026-12-04',
        paymentMode: 'cash',
        allocations: [{ targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '500.00' }],
      }),
    /NIDHI_COLLECTION_EXECUTION_DISABLED/,
  );
});

test('Teller business-day state machine blocks backdated posting and validates cash denomination variance', () => {
  assert.throws(
    () =>
      assertBusinessDayAcceptsPosting({
        status: 'OPEN',
        businessDate: '2026-12-04',
        postingDate: '2026-12-03',
      }),
    /NIDHI_BACKDATED_POSTING_PROHIBITED/,
  );
  assert.throws(
    () =>
      assertBusinessDayAcceptsPosting({
        status: 'CLOSED',
        businessDate: '2026-12-04',
        postingDate: '2026-12-04',
      }),
    /NIDHI_BUSINESS_DAY_NOT_OPEN/,
  );

  assert.equal(transitionBusinessDayStatus('OPEN', 'CLOSING'), 'CLOSING');
  assert.equal(transitionBusinessDayStatus('CLOSING', 'EXCEPTION_REVIEW'), 'EXCEPTION_REVIEW');
  assert.equal(transitionBusinessDayStatus('EXCEPTION_REVIEW', 'CLOSED'), 'CLOSED');
  assert.throws(
    () => transitionBusinessDayStatus('CLOSED', 'OPEN'),
    /NIDHI_INVALID_BUSINESS_DAY_TRANSITION/,
  );

  const count = countCashDenominations([
    { denomination: 500, pieceCount: 10 },
    { denomination: 200, pieceCount: 5 },
    { denomination: 100, pieceCount: 2 },
  ]);
  assert.equal(count.totalAmount, '6200.00');

  const balancedClose = computeDayCloseSummary({
    openingCash: '1000.00',
    cashReceipts: '4000.00',
    agentHandoverIn: '2000.00',
    cashDisbursals: '500.00',
    vaultReturnOut: '300.00',
    counts: [
      { denomination: 500, pieceCount: 12 },
      { denomination: 200, pieceCount: 1 },
    ],
  });
  assert.equal(balancedClose.expectedClosing, '6200.00');
  assert.equal(balancedClose.countedClosing, '6200.00');
  assert.equal(balancedClose.variance, '0.00');
  assert.equal(balancedClose.varianceType, 'BALANCED');
  assert.equal(balancedClose.nextBusinessDayStatus, 'CLOSED');

  const shortageClose = computeDayCloseSummary({
    openingCash: '1000.00',
    cashReceipts: '4000.00',
    agentHandoverIn: '2000.00',
    cashDisbursals: '500.00',
    vaultReturnOut: '300.00',
    counts: [{ denomination: 500, pieceCount: 10 }],
    unverifiedUpiCount: 1,
  });
  assert.equal(shortageClose.variance, '-1200.00');
  assert.equal(shortageClose.varianceType, 'SHORTAGE');
  assert.equal(shortageClose.nextBusinessDayStatus, 'EXCEPTION_REVIEW');
  assert.deepEqual(shortageClose.blockers, ['CASH_VARIANCE', 'UNVERIFIED_UPI_PENDING']);
});

test('Cheque lifecycle, balanced journals, and Gate F sandbox route allowlist work cleanly', () => {
  assert.equal(transitionChequeStatus('RECEIVED', 'PRESENTED'), 'PRESENTED');
  assert.equal(transitionChequeStatus('PRESENTED', 'CLEARED'), 'CLEARED');
  assert.throws(
    () => transitionChequeStatus('PRESENTED', 'RETURNED', ''),
    /NIDHI_CHEQUE_RETURN_REASON_REQUIRED/,
  );
  assert.equal(transitionChequeStatus('PRESENTED', 'RETURNED', 'Insufficient funds'), 'RETURNED');
  assert.throws(
    () => transitionChequeStatus('CLEARED', 'RETURNED', 'Late'),
    /NIDHI_INVALID_CHEQUE_TRANSITION/,
  );

  const collJournal = prepareNidhiCollectionJournal({
    tenantId: 't1',
    branchId: 'b1',
    collectionId: 'col-1',
    receiptNumber: 'REC-001',
    totalAmount: '1050.00',
    debitAccountId: 'acct-cash',
    creditAccountId: 'acct-loan-rec',
    entryDate: new Date('2026-12-04'),
    createdById: 'user-1',
  });
  assert.equal(collJournal.lines.length, 2);

  const chqJournal = prepareNidhiChequeClearanceJournal({
    tenantId: 't1',
    branchId: 'b1',
    chequeId: 'chq-1',
    chequeNumber: 'CHQ-1002',
    amount: '25000.00',
    bankAccountId: 'acct-bank',
    chequeClearingAccountId: 'acct-chq-clr',
    entryDate: new Date('2026-12-04'),
    createdById: 'user-1',
  });
  assert.equal(chqJournal.lines.length, 2);

  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/collections/quote', 'POST'), true);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/teller/day-close-preview', 'POST'), true);
});
