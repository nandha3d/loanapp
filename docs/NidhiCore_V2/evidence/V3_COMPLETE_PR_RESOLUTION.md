# NidhiCore V3 — Complete PR Resolution Report

**Integration Base (`origin/nidhi-care`):** `d8c0ea04`  
**Audit & Resolution Date:** 2026-12-07  
**Sandbox Edition:** `DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox` (production financial execution remains disabled)

---

## 1. Branch Synchronization & Resolution Summary

All four stacked V3 feature branches were synchronized sequentially from `origin/nidhi-care` (`d8c0ea04`) through PR #17 → PR #18 → PR #19 → PR #20 with zero unresolved conflicts and zero Prisma schema drift across all 19 additive Nidhi SQL migrations (`20261203170000_nidhi_policy_governance` through `20261206130000_nidhi_statutory_inputs`).

| PR | Branch | Synchronized Head | Base | Migrated MySQL Gate | Status |
|---|---|---|---|---|---|
| #11 | `feature/nidhi-secured-lending` | `13bdc233` | `origin/nidhi-care` (`d8c0ea04`) | Ancestor verified (`git merge-base --is-ancestor 13bdc233 origin/nidhi-care` exited `0`) | **Superseded** by PR #17 (recommend closure) |
| #17 | `feature/nidhi-v3-secured-lending` | `def96995` | `origin/nidhi-care` (`d8c0ea04`) | 16 Nidhi SQL migrations, 0 drift, `test:ci:nidhi-dev2` pass | **Resolved & Verified (GO)** |
| #18 | `feature/nidhi-unified-collections` | `062ec94c` | `feature/nidhi-v3-secured-lending` (`def96995`) | 17 Nidhi SQL migrations, 0 drift, `test:ci:nidhi-dev2` pass | **Resolved & Verified (GO)** |
| #19 | `feature/nidhi-teller-day-end` | `d9f5d0c4` | `feature/nidhi-unified-collections` (`062ec94c`) | 18 Nidhi SQL migrations, 0 drift, `test:ci:nidhi-dev2` pass | **Resolved & Verified (GO)** |
| #20 | `feature/nidhi-compliance-operations` | Head on `feature/nidhi-compliance-operations` | `feature/nidhi-teller-day-end` (`d9f5d0c4`) | 19 Nidhi SQL migrations, 0 drift, `test:ci:nidhi` 20/20 + `test:ci:nidhi-dev2` pass + `nidhiBrowserApi.test.ts` pass + `nidhi:provision-sandbox` pass + webpack build pass | **Resolved & Verified (GO)** |

---

## 2. Defect Resolution Log

### 2.1 PR #17 — Secured Lending (`lib/nidhi/lending.ts`)
1. **Incomplete sanction replay validation:** `sanctionNidhiSecuredLoanInTx()` previously checked only partial attributes on replay. Updated to validate full contractual intent (`branchId`, `customerId`, `status === 'sanctioned'`, `principal`, `tenure`, `interestRate`, `startDate`, `NidhiSecuredLoan` collateral & policy references, and `requireNidhiSandboxDecision` against `buildNidhiLoanSanctionIntent`). Conflicting replays fail with `NIDHI_LOAN_SANCTION_CONFLICT`.
2. **Missing atomic audit trail on loan lifecycle:** Added transactional `AuditLog` entries for `nidhi_secured_loan_sanctioned`, `nidhi_secured_loan_funded`, and `nidhi_secured_loan_settled` inside `tx`.
3. **Unpaid penalties & closure replay safety in `settleNidhiSecuredLoanInTx()`:** Added scoped `Penalty.count` check (`NIDHI_LOAN_UNPAID_PENALTIES_REMAIN`), `FOR UPDATE` loan row lock, and idempotent closure replay verification (`NIDHI_LOAN_CLOSURE_CONFLICT` on actor/decision mismatch).
4. **Artificial closure simulation in tests:** Removed direct DB principal/instalment overrides from the FD-backed loan test in `tests/e2e-business/nidhiDeveloper2.test.ts` (PR #18+); added concurrent sanction tests, duplicate collateral pledge checks, and end-to-end `FD_LIEN`, `GOLD`, and `PROPERTY` collateral lifecycle tests.

### 2.2 PR #18 — Unified Collections (`lib/nidhi/collections.ts`)
1. **Unvalidated allocation & premature secured loan closure:** `postNidhiLoanRepaymentInTx()` now verifies `loan` existence (`NIDHI_LOAN_NOT_FOUND`), locks `loans` `FOR UPDATE`, reconciles `principal` + `interest` against `computeLoanRepaymentAllocationFromInstalments()`, prevents double-allocation of already-paid instalment interest, and keeps secured loans `active` until independent collateral release (`settleNidhiSecuredLoanInTx()`).
2. **Missing persistent per-instalment allocation evidence & reconciliation check:** Added per-instalment breakdown tracking (`instalmentId`, `instalmentNo`, `appliedAmount`, `principalApplied`, `interestApplied`), strict sum assertions (`NIDHI_ALLOCATION_RECONCILIATION_ERROR`), and transactional `AuditLog` (`nidhi_loan_repayment_allocated`) keyed to `eventId` and `journalEntryId`.

### 2.3 PR #19 — Teller, Cheque & Day-End (`lib/nidhi/teller.ts`, `app/api/nidhi/teller/route.ts`)
1. **Non-atomic / reusable bank statement evidence on cheque clearance:** `settleNidhiChequeInstrumentInTx()` (`CLEARED`) now locks `bank_statement_lines` `FOR UPDATE`, requires `status: 'unmatched'`, `matchedJournalLineId: null`, and `nidhiEvent: { is: null }`, and atomically consumes the line via conditional `updateMany` (`count === 1`). Prevents cross-module and concurrent cheque reuse.
2. **Incomplete cheque return & post-release recovery handling:** `settleNidhiChequeInstrumentInTx()` (`RETURNED`) supports idempotent return replay (`NIDHI_CHEQUE_RETURN_CONFLICT` on reason mismatch), uses persisted `nidhi_loan_repayment_allocated` audit allocations (with LIFO fallback) to restore `receivedAmount`, `status`, `paidCount`, `outstandingPrincipal`, and `totalCollected` without silent negative clamping, and creates a pending `ApprovalRequest` (`post_release_recovery_exception`) + `AuditLog` when returning a cheque after collateral release (`collateralReleaseStatus === 'RELEASED'`) without silently re-liening collateral.
3. **Incomplete variance approval & authorized day reopen:** `executeNidhiBusinessDayCloseInTx()` persists `EXCEPTION_REVIEW` state and `AuditLog` on cash variance/pending handovers; added checker-only `approveNidhiCashVarianceAndCloseInTx()` and `reopenNidhiBusinessDayInTx()` in `lib/nidhi/teller.ts` and exposed both on `/api/nidhi/teller`.

### 2.4 PR #20 — Compliance & Operational Approvals (`lib/nidhi/reports.ts`, `app/api/nidhi/loans/route.ts`)
1. **Historical deposit liability gaps & negative clamping:** `computeEffectiveDepositLiabilityInTx()` now accounts for effective contributions, accruals, accrual revisions, periodic interest payouts, paid settlements, renewals, and post-cutoff reversals, and no longer conceals negative balances as `0.00` (flagged via `NEGATIVE_DEPOSIT_LIABILITY_DETECTED`).
2. **Array-shaped `NidhiFinancialEvent.allocation` ignored by ledger reconciliation:** Fixed `extractEventComponentAmount()` in `lib/nidhi/reports.ts` to read array-shaped allocations (`[{ component, amount }]`) produced by `lib/accounting/nidhiLedger.ts` in addition to `{ components }` objects.
3. **Current-state NPA used for historical reporting:** `buildAuthoritativeEntityComplianceSnapshot()` now derives historical loan principal and NPA days-overdue as of `asOfDt` from effective `NidhiFinancialEvent`s (`loan_funded`, `loan_repaid`, `mixed_collection`) and `Instalment` schedules, preserving past NPA figures even after subsequent repayment or closure, and reports `statutoryVsDerivedDifferences` (`STATUTORY_NPA_DERIVED_DISCREPANCY`, `STATUTORY_PROVISION_DERIVED_DISCREPANCY`).
4. **Loan sanction actor check, UI alignment, operations navigation & P0 provisioning/auth/admin workbenches:**
   - Removed `'sanctionLoan'` from `MAKER_COMMANDS` on PR #17 (`app/api/nidhi/loans/route.ts`) and propagated cleanly through PRs #18–#20; aligned `app/nidhi/loans/SecuredLoansWork.tsx` (`maker`: `quoteLoan` + `proposeTerms`; `checker`: `quoteLoan` + `approveTerms` + `sanctionLoan` + `settleLoan`).
   - Localized Teller `"Status"` in `app/nidhi/teller/page.tsx` and expanded `app/nidhi/teller/TellerWork.tsx` to 10 INR denominations + `previewDayClose` + `executeDayClose` + `approveCashVarianceClose` + `reopenBusinessDay`.
   - Fixed `/nidhi/operations` (`app/nidhi/operations/page.tsx`) to render queue counts for appointed Maker/Checker without `404` while keeping `buildAuthoritativeEntityComplianceSnapshot` gated to Superadmin Checker; added unified `app/nidhi/NidhiNav.tsx` across all `/nidhi/*` routes.
   - Added idempotent `scripts/provision-nidhi-sandbox.ts` (`npm run nidhi:provision-sandbox`), dedicated password recovery & first-time invite flow (`/nidhi/forgot-password`, `/nidhi/reset-password`, `POST /api/nidhi/auth/password-reset`, hardened `method="post"` + hydration gating), Superadmin staff/role management (`/nidhi/staff`, `POST /api/nidhi/staff`), and Edition Activation readiness/onboarding (`/nidhi/activation`, `POST /api/nidhi/activation`) with zero schema migrations and production financial execution disabled.
   - Verified with expanded `tests/nidhiGateA.test.ts`, `tests/e2e-business/nidhiBrowserApi.test.ts` (Playwright HTTP 200 checks + E2E browser journeys), `test:ci`, `test:ci:nidhi` (20/20), `test:ci:nidhi-dev2` (1/1), `i18n:check` (3065 keys × 6 locales), `typecheck`, and `next build --webpack`.
