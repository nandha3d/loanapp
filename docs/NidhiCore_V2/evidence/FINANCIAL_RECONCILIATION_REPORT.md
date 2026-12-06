# NidhiCore V3 — Financial Reconciliation Report

**Verification Date:** 2026-12-06  
**Databases:** Disposable EnvKit MySQL 8.4.4 schemas `nidhi_sandbox_ci` (Dev 1) and `nidhi_sandbox_dev2_ci` (Dev 2)

---

## 1. Canonical Ledger & Double-Entry Verification

- **Single Ledger Engine:** All financial events route exclusively through `postNidhiSandboxEventInTx()` and `reverseNidhiSandboxEventInTx()` in `lib/accounting/nidhiLedger.ts` using `planNidhiPosting()` (`lib/accounting/nidhiPostingPlan.ts`).
- **Monetary Precision:** All calculations in `lib/nidhi/{lending,collections,teller,reports}.ts` and `lib/accounting/journalInput.ts` use BigInt paise or `Prisma.Decimal` arithmetic. Zero floating-point money operations exist in posting paths.
- **Immutability Enforcement:** MySQL `BEFORE UPDATE` and `BEFORE DELETE` triggers enforced on `nidhi_financial_events`, `journal_entries`, `journal_lines`, `account_entries`, `bank_statement_lines`, `nidhi_policy_*`, `nidhi_teller_movements`, `nidhi_collection_receipts`, `nidhi_lending_policy_terms`, and `nidhi_statutory_inputs`. Verified negative trigger assertions pass in both `nidhiLedger.test.ts` and `nidhiDeveloper2.test.ts`.

---

## 2. Sub-Ledger to Ledger Reconciliation Coverage

| Domain | Reconciled Quantities | Verification Outcome |
|---|---|---|
| **Secured Loans & Collateral** | `Loan.outstandingPrincipal`, `Loan.totalCollected`, `Loan.paidCount`, `Instalment.receivedAmount`/`status`, `NidhiSecuredLoan.collateralReleaseStatus`, `NidhiDepositReservation` / `GoldLoanCollateral` / `PropertyCollateral` | Verified across sanction, funding, partial/full repayments, and release/closure in `nidhiDeveloper2.test.ts` |
| **Loan Repayment Allocation** | `sum(instalmentAllocations.principalApplied) === input.principal` and `sum(interestApplied) === input.interest`, persisted in `AuditLog` (`nidhi_loan_repayment_allocated`) | Enforced inside `postNidhiLoanRepaymentInTx()`; mismatches throw `NIDHI_ALLOCATION_RECONCILIATION_ERROR` |
| **Cheque Clearance & Return** | `BankStatementLine.status` (`matched`) + `matchedJournalLineId` + `nidhiEvent`, `Loan` balances, `Instalment` allocations (via audit log), `paidCount`, compensating reversal event | Verified in `nidhiDeveloper2.test.ts` including concurrent clearance, cross-module bank line rejection, and post-release recovery exception |
| **Teller Cash Drawer** | `NidhiTellerSession.openingBalance` + `IN` `NidhiTellerMovement`s − `OUT` `NidhiTellerMovement`s === `BranchCashAccount.balance` === `DayClosingLog` | Enforced in `executeNidhiBusinessDayCloseInTx()` and `approveNidhiCashVarianceAndCloseInTx()` (`NIDHI_TELLER_SUBLEDGER_MISMATCH` on drift) |
| **Deposit Liabilities & Historical NPA** | Effective contributions + accruals + revisions − paid interest − paid/renewed settlements vs `NidhiFinancialEvent` (`extractEventComponentAmount()` fixed for array allocations) & `JournalLine` balances | Verified in `nidhiDeveloper2.test.ts`: `83800.00` before post-cutoff reversal, `73800.00` after reversal, `-500.00` non-clamped negative detection, historical NPA `20000.00` / provision `3000.00` after closure |
| **Statutory vs Derived Disclosure** | `NidhiStatutoryInput` (`npaGrossAmount`, `npaProvisionHeld`) vs server-derived NPA & provision | Discrepancies never silently substituted; surfaced via `statutoryVsDerivedDifferences` and `STATUTORY_NPA_DERIVED_DISCREPANCY` / `STATUTORY_PROVISION_DERIVED_DISCREPANCY` |

---

## 3. Calculation & Journal Suites

- `npm.cmd run test:calc-run`: **185/185 passed, 0 failed** (`test-report/calc-results.json`).
- `npm.cmd run test:nidhi-journal`: **6/6 passed** (paise precision, overflow/missing-paise rejection, compensating reversal parity).
- `npm.cmd run test:ci:nidhi`: **20/20 passed** on freshly migrated MySQL 8.4.4 (`nidhi_sandbox_ci`).
- `npm.cmd run test:ci:nidhi-dev2`: **1/1 integrated suite passed** (all sub-scenarios green) on freshly migrated MySQL 8.4.4 (`nidhi_sandbox_dev2_ci`).
