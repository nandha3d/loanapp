# NidhiCore Phase 5 Handoff Manifest & Phase 4 Release Readiness

- **Source Branch:** `feature/nidhi-phase4-products` (branched from `integration/nidhi-v4-customer-product` @ `9c02192a`)
- **Business Date Baseline:** `2026-12-16`
- **Production Financial Execution:** `false` (**NO-GO** — sandbox preview & review only)
- **Production Authorization Status:** `NOT_AUTHORIZED`

---

## 1. Phase 4 Delivered Architecture & Scoped Inventory

### A. Shared Contracts, Readiness & COA (`P4-A`)
- **Unified Readiness & Catalogue:** `lib/nidhi/phase4Setup.ts`, `app/api/nidhi/customer/phase4/route.ts` (`/api/nidhi/customer/phase4` registered across all 3 route allowlists in `lib/nidhi/edition.ts`).
- **Setup Workspace:** `app/nidhi/app/company/setup/Phase4CompanySetupClient.tsx` (`?phase=4` tab in `app/nidhi/app/company/setup/page.tsx`) + CTA in `app/nidhi/app/company/CustomerCompanyClient.tsx`, localized across all 6 locales (`en, ta, hi, te, kn, ml`) with 62 `ph4*` keys.
- **Canonical Calculators:** `lib/nidhi/phase4Calculators.ts` (`FD-V1..V4`, `RD-V2..V3`, `SAV-V1..V3`, `LON-V1..V4`).
- **COA & Posting Plan:** Added `'savings_liability'` (`2125`) in `lib/nidhi/activation.ts` and 6 savings GL posting rules (`savings_receipt`, `savings_cash_receipt`, `savings_withdrawal`, `savings_cash_withdrawal`, `savings_interest_credit`, `savings_closure_paid`) in `lib/accounting/postingKeys.ts` & `lib/accounting/nidhiPostingPlan.ts`.
- **Tenancy & Money Scope:** Registered all 8 Phase 4 models in `SCOPED_MODELS` and 4 monetary models (`NidhiSavingsAccount`, `NidhiSavingsTransaction`, `NidhiSavingsHold`, `NidhiSavingsInterestBatch`) in `MONEY_SCOPED_MODELS` in `lib/scope.ts`.

### B. Product Lifecycle & Canonical Services (`P4-B`..`P4-E`)
- **FD & RD (`P4-B` / `P4-C`):** Preserved prior FD/RD scheme builder, 39-cell RD maturity chart reconciliation, server quotes, consent binding (`NidhiMemberDocumentAcceptance`), certificate issuance/reprint, recurring collection, accrual, and settlement closure (`lib/nidhi/deposits/*`).
- **Savings (`P4-D`):** Migrated `lib/nidhi/deposits/savingsAccount.ts` to canonical Prisma models (`NidhiSavingsSchemeVersion`, `NidhiSavingsAccount`, `NidhiSavingsTransaction`, `NidhiSavingsHold`, `NidhiSavingsInterestBatch`) with row-level `FOR UPDATE` locking, cheque facility prohibition, KYC onboarding verification, uncleared-balance separation, idempotent deposits/withdrawals/interest batches, hold placement & release, linked reversals, closure hold guards, fail-closed in-transaction `NidhiPolicyDecision` + GL postings, and `app/nidhi/app/deposits/SavingsWorkspacePanel.tsx` (`?tab=savings`).
- **Secured Lending (`P4-E`):** Added canonical `NidhiLoanSchemeVersion` lifecycle (`lib/nidhi/loanSchemes.ts` with statutory bounds & window overlap checks) and audit-backed `NidhiCollateralValuation` + `NidhiCollateralCustodyEvent` persistence (`lib/nidhi/collateralCustody.ts`), wired into `app/api/nidhi/customer/lending/route.ts`, `lib/nidhi/customerLending.ts`, and `app/nidhi/app/lending/CustomerLendingClient.tsx`.

---

## 2. Upstream Dependencies Consumed (Phases 1–3)

1. **Phase 1 Statutory Foundation:** Legal identity, applicability cohort, NOF/20x deposit cap, and Rule 14 working-day calendar / reserve readiness (`getPhase1SetupOverview`). Failing Rule 14 or missing statutory inputs hold FD/RD/Savings readiness truthfully (`STATUTORY_COMPLIANCE_INCOMPLETE`).
2. **Phase 2 Operational Infrastructure:** Head Office governance, Maker/Checker authority isolation, CoA role mappings, verified house bank account, and approved opening balance snapshot (`section06BankChannelReady`). Missing Section 06 holds Secured Lending origination (`BANK_SETTLEMENT_NOT_READY`).
3. **Phase 3 Financial Policy Engines:** Active withholding policy (`NidhiWithholdingPolicy`), closure rules (`NidhiClosurePolicyRevision`), disclosure template acceptance (`NidhiMemberDocumentAcceptance`), and company/branch capacity reservations.

---

## 3. Verification & Evidence Summary (`2026-12-16`)

- **Acceptance Register:** [`docs/NidhiCore_Phase4/Phase4_Acceptance_Register.csv`](./Phase4_Acceptance_Register.csv) — **117 PASS / 23 NOT RUN / 0 FAIL** (out of 140 total criteria: Ch 00 `21/22`, Ch 10 `29/30`, Ch 11 `19/30`, Ch 12 `24/24`, Ch 13 `24/34`).
- **Complete HTML Execution Output:** [`docs/NidhiCore_Phase4/PHASE4_ULTRA_DETAILED_TEST_EXECUTION_REPORT.html`](./PHASE4_ULTRA_DETAILED_TEST_EXECUTION_REPORT.html)
- **Automated Suites Verified Passing:**
  - `npm.cmd run test:calc` -> `185/185` passed
  - `npm.cmd run test:nidhi-gates` (incl. `tests/nidhiPhase4Setup.test.ts`) -> `112/112` passed
  - `npm.cmd run typecheck` -> `0` errors
  - `npm.cmd run i18n:check` -> passed (`web: en/ta/hi=5030, te/kn/ml=5173`, `mobile: 1703`)
  - `test:ci:nidhi-phase4` (`tests/e2e-business/nidhiPhase4LifecycleDb.test.ts` on fresh `nidhi_sandbox_phase4_ci`) -> passed (`1/1`) + `prisma migrate diff` exited `0` (`No difference detected.`)
  - `test:ci:nidhi-deposits` (`tests/e2e-business/nidhiDepositsLifecycleDb.test.ts`) -> passed (`1/1`)
  - `test:ci:nidhi-wp23` (`tests/e2e-business/nidhiWp23SavPort.test.ts`) -> passed (`3/3`)
  - `test:ci:nidhi-wp19` (`tests/e2e-business/nidhiWp19LonCol.test.ts`) -> passed (`5/5`)
  - `test:ci:nidhi-phase4-delta63` (`tests/e2e-business/nidhiPhase4Delta63Db.test.ts` on fresh `nidhi_sandbox_phase4_d63`, `37` criteria outcomes in [`delta63-db-results.json`](./evidence/delta63-db-results.json)) -> passed (`1/1`)
  - `test:ci:nidhi-phase4-delta63-browser` (`tests/e2e-business/nidhiPhase4Delta63Browser.test.ts` on fresh `nidhi_sandbox_phase4_d63ui`, `docs/NidhiCore_Phase4/evidence/delta63-browser-results.json`) -> passed (`1/1`, real HTTP 403 Maker/Viewer API enforcement, real Checker UI workflow, 768px layout `0` overflow, keyboard focus check)
  - `tests/e2e-business/nidhiPhase4Browser.test.ts` + `nidhiPhase4Delta63Browser.test.ts` -> Chromium rendered screenshots at `1440px`, `1024px`, `768px`, and `360px` (`<=2px` horizontal overflow, 0 console errors, 0 HTTP 5xx):
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-readiness-1440.png`](./evidence/screenshots/phase4-readiness-1440.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-readiness-1024.png`](./evidence/screenshots/phase4-readiness-1024.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-readiness-768.png`](./evidence/screenshots/phase4-readiness-768.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-readiness-360.png`](./evidence/screenshots/phase4-readiness-360.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-maker-submit-1440.png`](./evidence/screenshots/phase4-maker-submit-1440.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-checker-approved-1440.png`](./evidence/screenshots/phase4-checker-approved-1440.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-savings-1440.png`](./evidence/screenshots/phase4-savings-1440.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-savings-768.png`](./evidence/screenshots/phase4-savings-768.png)
    - [`docs/NidhiCore_Phase4/evidence/screenshots/phase4-lending-1440.png`](./evidence/screenshots/phase4-lending-1440.png)

---

## 4. Open / `NOT RUN` Items Holding Release (Truthful Disclosure)

Per project rules (`NO-FAKE-PASS` / strict sandbox gate):
1. **23 Remaining Acceptance Criteria (`NOT RUN`):** Specialized multi-day RD partial-instalment timing permutations (`400+600`), unknown/replayed external payment webhook edge states, and multi-member overdue loan collateral auction/disposal recovery variants (`Ch 00`: `1`, `Ch 10`: `1`, `Ch 11`: `11`, `Ch 13`: `10`) remain `NOT RUN` in automated harness.
2. **Release Decision:** Branch `feature/nidhi-phase4-products` is ready for operator/code review on sandbox only. Merging, production financial execution (`productionFinancialExecution: false`), and Phase 5 enablement remain **held** until an authorized reviewer approves the diff and completes remaining `P0` negative/API tests listed in `Phase4_Acceptance_Register.csv`.
