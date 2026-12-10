# WP20 Evidence — Collections, Teller & Banking (`PAY`, `TEL`, `BNK`)

## Summary
- **Modules Covered:** `PAY` (`US-PAY-001..006`, 6 stories / 12 ACs), `TEL` (`US-TEL-001..005`, 5 stories / 10 ACs), `BNK` (`US-BNK-001..005`, 5 stories / 10 ACs).
- **Implementation:**
  - `lib/nidhi/paymentsTellerBankRules.ts`: Pure Zod schemas and Decimal helpers (`maskBankAccountNumber`, `bankAccountRegisterSchema`, `cashTransferSchema`, `manualBankMatchSchema`, `bankReconCloseSchema`, `computeBankReconciliationBalance`).
  - `lib/nidhi/banking/bankGovernance.ts`: House/member bank account registration with masked account numbers & Maker-Checker approval (`proposeBankAccountRegistration`, `approveBankAccountRegistration`), manual statement line matching (`manualMatchBankStatementLine`), and period-end Bank Reconciliation Close (`proposeBankReconciliationClose`, `approveBankReconciliationClose`) enforcing balanced opening + credits - debits = statement ending balance.
  - `lib/nidhi/tellerCustodyOps.ts` & `lib/nidhi/teller.ts`: Vault-to-drawer & drawer-to-vault cash transfers with dual-acknowledgment and return workflow (`proposeVaultDrawerTransfer`, `actOnVaultDrawerTransfer`), day-close unresolved transfer blocker (`assertNoUnresolvedCashTransfersInTx` -> `NIDHI_UNRESOLVED_CASH_TRANSFERS_REMAIN`), logged receipt reprints (`logReceiptReprint`), and offline collection exception persistence & resolution (`recordOfflineCollectionException`, `resolveOfflineCollectionException`).
  - API, V4.2 UI & 6-Locale i18n: Extended `app/api/nidhi/customer/{collections,teller,finance}/route.ts`, `lib/nidhi/customerCollectionsTeller.ts`, `lib/nidhi/customerFinance.ts`, added `components/nidhi/CustomerCashTransferPanel.tsx` & `components/nidhi/CustomerBankGovernancePanel.tsx` on `/nidhi/app/teller` & `/nidhi/app/accounting`, and added 10 new 6-locale keys (`i18n/{en,ta,hi,te,kn,ml}.ts`, `3,645` web baseline).

## Verification Results (Post-Final Edit)
- `npm.cmd run typecheck`: `0` errors
- `npm.cmd run i18n:check`: passed (`3,645` web keys across `en, ta, hi, te, kn, ml`)
- `npm.cmd run test:nidhi-gates`: `44/44` passed (including `tests/nidhiWp20PayTelBnk.test.ts` `3/3`)
- `npm.cmd run test:calc`: `185/185` passed
- `npm.cmd run test:ci`: `6/6` journal tests passed
- `npm.cmd run test:ci:nidhi-wp20` (fresh MariaDB `127.0.0.1:3307/nidhi_sandbox_wp20_main`, 21 migrations): `3/3` passed
- Regression (`127.0.0.1:3307`): `test:ci:nidhi` `20/20` passed

## WP25 status

The migrated WP20 suite passed three tests. Cash-transfer and offline-exception reads enforce the branch, and the offline case test checks resolution fields and replay. The rendered browser run captured teller reopen and statement import. Agent handover, vault posting and complete bank reconciliation still require rendered and ledger evidence. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
