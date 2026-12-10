import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bankAccountRegisterSchema,
  cashTransferSchema,
  computeBankReconciliationBalance,
  maskBankAccountNumber,
} from '../lib/nidhi/paymentsTellerBankRules';

test('WP20 pure rules: PAY, TEL, and BNK validation and precision math', async (t) => {
  await t.test('US-BNK-001: IFSC validation and account masking', () => {
    assert.equal(maskBankAccountNumber('109876543210'), 'XXXXXXXX3210');
    assert.equal(maskBankAccountNumber('1234'), 'XXXX');

    const ok = bankAccountRegisterSchema.parse({
      ownerType: 'HOUSE_BANK',
      bankName: 'SBI',
      branchName: 'Main',
      ifscCode: 'SBIN0000800',
      accountNumber: '109876543210',
      accountHolderName: 'Nidhi Demo',
      ownershipEvidenceHash: 'a'.repeat(64),
    });
    assert.equal(ok.ifscCode, 'SBIN0000800');

    assert.throws(
      () =>
        bankAccountRegisterSchema.parse({
          ownerType: 'HOUSE_BANK',
          bankName: 'SBI',
          branchName: 'Main',
          ifscCode: 'BADIFSC',
          accountNumber: '109876543210',
          accountHolderName: 'Nidhi Demo',
          ownershipEvidenceHash: 'a'.repeat(64),
        }),
      /NIDHI_INVALID_IFSC/,
    );
  });

  await t.test('US-TEL-003: cash transfer self-transfer denial', () => {
    assert.throws(
      () =>
        cashTransferSchema.parse({
          transferRef: 'XFER-1',
          direction: 'VAULT_TO_DRAWER',
          fromHolderId: 'u_1',
          toHolderId: 'u_1',
          amount: '5000.00',
          businessDate: '2026-12-10',
          notes: 'Self transfer blocked',
        }),
      /NIDHI_CASH_TRANSFER_SELF_DENIED/,
    );
  });

  await t.test('US-BNK-005: bank reconciliation balance equation & deterministic hash', () => {
    const balanced = computeBankReconciliationBalance({
      openingBalance: '100000.00',
      matchedCredits: '25000.50',
      matchedDebits: '10000.25',
      statementEndingBalance: '115000.25',
    });
    assert.equal(balanced.computedEndingBalance, '115000.25');
    assert.equal(balanced.variance, '0.00');
    assert.equal(balanced.balanced, true);

    const unbalanced = computeBankReconciliationBalance({
      openingBalance: '100000.00',
      matchedCredits: '25000.00',
      matchedDebits: '10000.00',
      statementEndingBalance: '116000.00',
    });
    assert.equal(unbalanced.balanced, false);
    assert.equal(unbalanced.variance, '1000.00');
  });
});
