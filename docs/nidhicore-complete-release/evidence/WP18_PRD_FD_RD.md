# WP18 Evidence — Deposits & Schemes (`PRD` + `FD` + `RD`)

**Branch:** `integration/nidhi-v4-customer-product`  
**Work Package:** WP18 (`US-PRD-001`..`US-PRD-005`, `US-FD-001`..`US-FD-006`, `US-RD-001`..`US-RD-005`; `16` stories, `32` acceptance criteria)  

## Implemented Deliverables

1. **Pure Product, Certificate & RD Schedule Rules (`lib/nidhi/deposits/productLifecycleRules.ts`)**:
   - Added `productRetirementSchema`, `loanSchemeInputSchema` (enforcing permitted security classes `GOLD_ORNAMENTS` / `PROPERTY_MORTGAGE` / `FD_LIEN` / `GOVT_SECURITIES`, statutory LTV caps, and `REDUCING_BALANCE` rule), `checkEffectiveWindowOverlap`, and `evaluateQuoteValidity`.
   - Added `buildFdCertificatePayload` computing canonical Nidhi disclosures and deterministic SHA-256 `artifactHash`.
   - Added `evaluateRdInstallmentStatus` computing server-side `PAID` / `DUE` / `UPCOMING` / `OVERDUE`, overdue days, and late-fee suggestions.

2. **Product Versioning, Retirement, Loan Schemes & Quote Expiry (`lib/nidhi/deposits/products.ts`, `lib/nidhi/loanSchemes.ts`, `lib/nidhi/customerDeposits.ts`)**:
   - Added Maker-Checker deposit product retirement (`proposeDepositProductRetirement` / `approveDepositProductRetirement`) and `isDepositProductVersionRetiredInTx` blocking new quotes/openings (`NIDHI_PRODUCT_RETIRED`) while preserving existing account servicing.
   - Added `proposeNidhiLoanScheme`, `approveNidhiLoanScheme`, `proposeLoanSchemeRetirement`, and `approveLoanSchemeRetirement` with effective-window overlap rejection (`NIDHI_LOAN_SCHEME_OVERLAP`) and statutory LTV cap enforcement.
   - Extended `quoteNidhiDepositInTx` & `quoteNidhiCustomerDeposit` with `versionCode` and `expiresAt` (`T23:59:59.999Z`).

3. **FD Certificates, Lien Substitution & Settlement Rejection (`lib/nidhi/deposits/fdLifecycle.ts`)**:
   - Implemented `issueOrReprintFdCertificate` (`ISSUE` idempotency, `REPRINT` preserving identical `serialNumber` + incrementing `reprintCount`, Checker `AMEND` generating linked new serial + audit trail).
   - Implemented `placeFdLien`, `releaseFdLien` (checking linked loan settlement or `substitutionRef`), and atomic `substituteFdLienCollateral` swapping `PLEDGE_LIEN` onto replacement active FD of the same member.
   - Implemented `rejectNidhiSettlement` requiring mandatory `reason` and updating status to `REJECTED` without mutating account balances.

4. **RD Installment Schedule Status & Immutable-Schedule Reschedule Overlay (`lib/nidhi/deposits/recurring.ts`)**:
   - Added `getRdScheduleStatus` returning server-evaluated installment statuses, overdue days, and late-fee estimates while respecting the MySQL `IMMUTABLE_NIDHI_RD_SCHEDULE` trigger via cumulative approved reschedule overlays.
   - Added Maker-Checker `proposeRdReschedule` / `approveRdReschedule` preserving all paid `NidhiDepositContribution` and `NidhiDepositAllocation` history.

5. **API, V4.2 UI & 6-Locale i18n (`app/api/nidhi/customer/deposits/route.ts`, `app/nidhi/app/deposits/{CustomerDepositProducts,CustomerDepositLifecyclePanel,CustomerDepositsClient}.tsx`, `lib/nidhi/demoGuards.ts`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Enabled from-scratch initial deposit scheme creation (`proposeDepositProduct`), product retirement, loan scheme governance, FD certificates/liens/substitution, settlement rejection, and RD schedule/reschedule UI with 16 new 6-locale keys (`3,622` web baseline keys).

## Verification Evidence (Observed After Final Code/Test Edit)

- `npx.cmd prisma validate`: **PASS** (exit 0)
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm.cmd run i18n:check`: **PASS** (`3,622` web baseline keys complete across `ta`, `hi`, `te`, `kn`, `ml`; `1,703` mobile blocks complete)
- `npm.cmd run test:calc`: **PASS** (`185/185` passed, `0` failed)
- `npm.cmd run test:ci`: **PASS** (`6/6` `nidhi-journal`, `36/36` `nidhi-gates` including `3` new suites in `tests/nidhiWp18PrdFdRd.test.ts`, and all CI checks green)
- `npm.cmd run test:ci:nidhi-wp18` (`tests/e2e-business/nidhiWp18PrdFdRd.test.ts` on freshly migrated MariaDB `127.0.0.1:3307/nidhi_sandbox_wp18_prd`, 21 SQL migrations, `NIDHI_SKIP_PRISMA_GENERATE=1`): **PASS** (`4/4` — loan/deposit schemes + retirement, FD certs/lien/substitution/reject, RD overdue & Maker-Checker reschedule overlay)
- `npm.cmd run test:ci:nidhi-wp17` (`tests/e2e-business/nidhiWp17SharesClaims.test.ts` on `nidhi_sandbox_wp18_wp17`): **PASS** (`5/5`)
- `npm.cmd run test:ci:nidhi-wp16` (`tests/e2e-business/nidhiWp16OrgSecMem.test.ts` on `nidhi_sandbox_wp18_wp16`): **PASS** (`4/4`)
- `npm.cmd run test:ci:nidhi-wp15` (`tests/e2e-business/nidhiWp15Ledger.test.ts` on `nidhi_sandbox_wp18_wp15`): **PASS** (`4/4`)
- `npm.cmd run test:ci:nidhi` (`tests/e2e-business/nidhiLedger.test.ts` on `nidhi_sandbox_wp18_ledger`): **PASS** (`20/20`)
- `npm.cmd run test:ci:nidhi-dev2` (`tests/e2e-business/nidhiDeveloper2.test.ts` on `nidhi_sandbox_wp18_dev2`): **PASS** (`1/1`)
- `npm.cmd run test:ci:nidhi-browser` (`tests/e2e-business/nidhiBrowserApi.test.ts` on `nidhi_sandbox_wp18_browser`): **PASS** (`1/1`)

## Disclosure Notes

- Synthetic deposit settlement tax treatment (`SYNTHETIC_NO_WITHHOLDING`) in `settlement.ts` remains subject to CA/CS sign-off (`pending CA/CS signature`), while periodic interest payouts use entity-level TDS computation (`computeEntityWithholdingInTx`).

## WP25 status

The migrated WP18 suite passed four tests covering schemes, retirement, certificates, lien and reschedule controls. Full rendered maturity, lien, settlement and RD rescheduling acceptance remains open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
