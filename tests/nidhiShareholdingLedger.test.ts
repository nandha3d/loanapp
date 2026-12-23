import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMemberShareholdingLedger } from '../lib/nidhi/membership/shareholdingLedger';

test('Member 360 shareholding ledger builder', async (t) => {
  await t.test('computes running shares, capital, bonus, transfers, and dividend totals chronologically', () => {
    const ledger = buildMemberShareholdingLedger({
      allotments: [
        {
          id: 'al-1',
          certificateNo: '26',
          serialNumber: 'CERT-0026',
          distinctiveFrom: 26,
          distinctiveTo: 125,
          shareCount: 100,
          nominalValue: '10.00',
          paidAmount: '1000.00',
          allotmentDate: '2026-12-20',
          eventId: 'ev-al-1',
        },
      ],
      extraTransactions: [
        // Duplicate allotment transaction should be ignored via eventId
        {
          id: 'tx-dup',
          eventId: 'ev-al-1',
          txnType: 'ALLOTMENT',
          shareCount: 100,
          amount: '1000.00',
          businessDate: '2026-12-20',
          sourceRef: 'ev-al-1',
        },
        {
          id: 'tx-bonus',
          eventId: 'ev-bonus-1',
          txnType: 'BONUS_ISSUE',
          shareCount: 25,
          amount: '250.00',
          businessDate: '2027-01-15',
          sourceRef: 'BON-2027-01',
        },
      ],
      transfers: [
        {
          id: 'tr-1',
          direction: 'OUT',
          date: '2027-02-01',
          shares: 10,
          reason: 'Family transfer',
          requestKey: 'TRF-001',
          counterpartyName: 'R. Kumar',
          counterpartyMemberNo: 'MEM-009',
        },
        {
          id: 'tr-2',
          direction: 'IN',
          date: '2027-03-01',
          shares: 5,
          reason: 'Bought from member',
          requestKey: 'TRF-002',
          counterpartyName: 'S. Devi',
          counterpartyMemberNo: 'MEM-014',
        },
      ],
      dividends: [
        {
          id: 'div-1',
          fyCode: 'FY26-27',
          resolutionRef: 'AGM-DIV-01',
          recordDate: '2027-03-31',
          dividendRatePct: '12.000000',
          faceValue: '10.00',
          shares: 120,
          grossAmount: '144.00',
          taxAmount: '14.40',
          netAmount: '129.60',
          payoutStatus: 'PAID',
        },
      ],
      pendingApplications: [
        {
          id: 'app-1',
          shareClass: 'EQUITY',
          shareCount: 50,
          nominalValue: '10.00',
          totalAmount: '500.00',
          createdAt: '2027-04-01',
        },
      ],
    });

    assert.equal(ledger.entries.length, 5);
    assert.equal(ledger.entries[0].reference, 'CERT-0026');
    assert.equal(ledger.entries[0].distinctiveRange, '26–125');
    assert.equal(ledger.entries[0].runningShares, 100);
    assert.equal(ledger.entries[0].runningShareValue, '1000.00');

    assert.equal(ledger.entries[1].eventType, 'BONUS');
    assert.equal(ledger.entries[1].runningShares, 125);
    assert.equal(ledger.entries[1].runningShareValue, '1250.00');

    assert.equal(ledger.entries[2].eventType, 'TRANSFER_OUT');
    assert.equal(ledger.entries[2].shareDelta, -10);
    assert.equal(ledger.entries[2].runningShares, 115);
    assert.equal(ledger.entries[2].runningShareValue, '1150.00');

    assert.equal(ledger.entries[3].eventType, 'TRANSFER_IN');
    assert.equal(ledger.entries[3].shareDelta, 5);
    assert.equal(ledger.entries[3].runningShares, 120);
    assert.equal(ledger.entries[3].runningShareValue, '1200.00');

    assert.equal(ledger.entries[4].eventType, 'DIVIDEND');
    assert.equal(ledger.entries[4].shareDelta, 0);
    assert.equal(ledger.entries[4].runningShares, 120);
    assert.equal(ledger.entries[4].runningShareValue, '1200.00');

    assert.deepEqual(ledger.summary, {
      totalAllottedShares: 100,
      totalAllottedValue: '1000.00',
      totalBonusShares: 25,
      totalBonusValue: '250.00',
      totalTransferInShares: 5,
      totalTransferOutShares: 10,
      totalTransferNetValue: '-50.00',
      totalAdjustmentShares: 0,
      totalAdjustmentValue: '0.00',
      currentShares: 120,
      currentShareValue: '1200.00',
      averageFaceValue: '10.00',
      totalDividendGross: '144.00',
      totalDividendTax: '14.40',
      totalDividendNet: '129.60',
      combinedTotalValue: '1329.60',
      pendingShares: 50,
      pendingShareValue: '500.00',
      dividendCount: 1,
    });
  });

  await t.test('falls back to CERT-<certificateNo> when no certificate serial issued yet', () => {
    const ledger = buildMemberShareholdingLedger({
      allotments: [
        {
          id: 'al-2',
          certificateNo: '26',
          distinctiveFrom: 26,
          distinctiveTo: 125,
          shareCount: 100,
          nominalValue: '10.00',
          paidAmount: '1000.00',
          allotmentDate: '2026-12-20',
        },
      ],
      transfers: [],
      dividends: [],
    });

    assert.equal(ledger.entries[0].reference, 'CERT-26');
    assert.equal(ledger.entries[0].distinctiveRange, '26–125');
    assert.equal(ledger.summary.totalBonusShares, 0);
    assert.equal(ledger.summary.combinedTotalValue, '1000.00');
  });
});
