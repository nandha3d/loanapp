import test from 'node:test';
import assert from 'node:assert/strict';
import {
  quoteCollection,
  recordCollection,
  buildNidhiLoanRepaymentLedgerDraft,
} from '@/lib/nidhi/collections';
import {
  assertBusinessDayAcceptsPosting,
  transitionBusinessDayStatus,
  countCashDenominations,
  computeDayCloseSummary,
  transitionChequeStatus,
  buildNidhiCashHandoverLedgerDraft,
} from '@/lib/nidhi/teller';
import { nidhiPostingMatrixHash } from '@/lib/accounting/nidhiPostingPlan';
import { isNidhiSandboxRoute } from '@/lib/nidhi/edition';

test('Unified collection quote enforces cash vs verified UPI vs pending clearing separation, legal deposit gate, and intent hash', () => {
  assert.throws(
    () =>
      quoteCollection({
        tenantId: 't1',
        branchId: 'b1',
        customerId: 'm1',
        collectorId: 'agent-1',
        requestId: 'req-1',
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
        customerId: 'm1',
        collectorId: 'agent-1',
        requestId: 'req-2',
        collectionDate: '2026-12-04',
        paymentMode: 'verified_upi',
        upiReference: 'UTR123456',
        serverVerifiedDigitalSettlement: false,
        allocations: [
          { targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '1229.17' },
        ],
      }),
    /NIDHI_UNVERIFIED_UPI_PROHIBITED/,
  );

  const cashQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    customerId: 'm1',
    collectorId: 'agent-1',
    requestId: 'req-3',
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
  assert.equal(cashQuote.pendingClearingAmount, '0.00');
  assert.equal(cashQuote.executionAllowed, false);

  const upiQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    customerId: 'm1',
    collectorId: 'agent-1',
    requestId: 'req-4',
    collectionDate: '2026-12-04',
    paymentMode: 'verified_upi',
    upiReference: 'UTR999888',
    serverVerifiedDigitalSettlement: true,
    allocations: [
      { targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '1050.00' },
    ],
  });
  assert.equal(upiQuote.cashHandoverEligibleAmount, '0.00');
  assert.equal(upiQuote.verifiedDigitalAmount, '1050.00');
  assert.equal(upiQuote.pendingClearingAmount, '0.00');

  // Pending cheque and unverified bank_transfer are NEVER confirmed digital collections
  const chequeQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    customerId: 'm1',
    collectorId: 'agent-1',
    requestId: 'req-5',
    collectionDate: '2026-12-04',
    paymentMode: 'cheque',
    allocations: [{ targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '2500.00' }],
  });
  assert.equal(chequeQuote.verifiedDigitalAmount, '0.00');
  assert.equal(chequeQuote.pendingClearingAmount, '2500.00');

  const unverifiedBankQuote = quoteCollection({
    tenantId: 't1',
    branchId: 'b1',
    customerId: 'm1',
    collectorId: 'agent-1',
    requestId: 'req-6',
    collectionDate: '2026-12-04',
    paymentMode: 'bank_transfer',
    serverVerifiedDigitalSettlement: false,
    allocations: [{ targetType: 'loan', targetId: 'l1', targetCode: 'NL-001', amount: '2500.00' }],
  });
  assert.equal(unverifiedBankQuote.verifiedDigitalAmount, '0.00');
  assert.equal(unverifiedBankQuote.pendingClearingAmount, '2500.00');

  // Offline queue exception goes to supervisor queue instead of posting
  const offline = recordCollection({
    tenantId: 't1',
    branchId: 'b1',
    customerId: 'm1',
    collectorId: 'agent-1',
    requestId: 'req-7',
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
        customerId: 'm1',
        collectorId: 'agent-1',
        requestId: 'req-8',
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

test('Cheque lifecycle, Developer 1 ledger posting plans, and Gate F sandbox routes work cleanly', () => {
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

  const accounts = {
    branch_cash: '1100',
    agent_cash: '1105',
    loan_receivable: '1310',
    loan_interest_receivable: '1315',
  } as const;
  const matrix = { version: 'v1', accounts };
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = nidhiPostingMatrixHash(matrix);
  const actor = { tenantId: 't1', appType: 'microlending', branchId: 'b1', userId: 'u1', role: 'superadmin' };

  const repayDraft = buildNidhiLoanRepaymentLedgerDraft(actor, matrix, {
    sourceRef: 'rec-001',
    sequence: 1,
    businessDate: '2026-12-04',
    loanId: 'loan-1',
    principal: '800.00',
    interest: '250.00',
  });
  assert.equal(repayDraft.plan.lines.length, 4);
  assert.ok(repayDraft.intentReference.startsWith('ledger-'));

  const handoverDraft = buildNidhiCashHandoverLedgerDraft(actor, matrix, {
    sourceRef: 'ho-001',
    sequence: 1,
    businessDate: '2026-12-04',
    agentId: 'agent-1',
    amount: '2000.00',
  });
  assert.equal(handoverDraft.plan.lines.length, 2);
  assert.ok(handoverDraft.intentReference.startsWith('ledger-'));

  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/collections/quote', 'POST'), true);
  assert.equal(isNidhiSandboxRoute('/api/v1/nidhi/teller/day-close-preview', 'POST'), true);
});


test('collection intent binds reference, ignores selection order and rejects duplicate targets and impossible dates', () => {
  const input = { tenantId: 't1', branchId: 'b1', customerId: 'm1', collectorId: 'agent-1',
    requestId: 'stable', collectionDate: '2026-12-04', paymentMode: 'bank_transfer' as const,
    upiReference: 'REF-1', allocations: [
      { targetType: 'loan' as const, targetId: 'a', targetCode: 'A', amount: '100.00' },
      { targetType: 'loan' as const, targetId: 'b', targetCode: 'B', amount: '200.00' },
    ] };
  const original = quoteCollection(input);
  assert.equal(quoteCollection({ ...input, allocations: [...input.allocations].reverse() }).intentHash, original.intentHash);
  assert.notEqual(quoteCollection({ ...input, upiReference: 'REF-2' }).intentHash, original.intentHash);
  assert.throws(() => quoteCollection({ ...input, allocations: [input.allocations[0], input.allocations[0]] }), /NIDHI_DUPLICATE_COLLECTION_TARGET/);
  assert.throws(() => quoteCollection({ ...input, collectionDate: '2026-02-30' }), /NIDHI_INVALID_COLLECTION_DATE/);
});
