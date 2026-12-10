# WP15 Evidence — Financial Rules & Ledger (`GL` + `INT`)

**Branch:** `integration/nidhi-v4-customer-product`  
**Work Package:** WP15 (`US-GL-001`..`US-GL-007`, `US-INT-001`..`US-INT-006`; `13` stories, `26` acceptance criteria)  
**CA/CS Status:** Independently computed Decimal/synthetic reference vectors used throughout (`pending CA/CS signature` until external CA/CS sign-off).

## Implemented Deliverables

1. **Financial Statements, Eliminations, FY Carry-Forward & CSV Parity** (`lib/accounting/nidhiStatements.ts`, `lib/nidhi/customerFinance.ts`, `app/api/nidhi/customer/finance/route.ts`, `app/nidhi/app/accounting/CustomerStatementsPanel.tsx`):
   - Added pure precision-34 `Prisma.Decimal` statement engine `buildNidhiFinancialStatements` generating Trial Balance, Profit & Loss, Balance Sheet (reconciling `totalAssets` vs `totalLiabilitiesAndEquity` including `currentYearSurplus`), and Cash & Bank Book.
   - Added entity-wide consolidated statement mode eliminating inter-office clearing accounts (`1390`/`1190`/`2190`, `clearing`/`interbranch_clearing`) and surfacing non-zero clearing mismatches in `eliminationVariance` without forcing balances.
   - Added `computeFyCarryForwardLines` computing balanced year-end closing entries into Retained Earnings (`3200`).
   - Added `formatStatementCsv` reusing `formatCsvRows` and `withNidhiDemoCsvWatermark`, exposed via `GET /api/nidhi/customer/finance?format=csv&statement=tb|pl|bs|cashbook&consolidated=1` with identical screen/export totals.

2. **Chart of Accounts Controls, Maker-Checker Manual Vouchers, Auto-Reconciliation & FY Carry-Forward** (`lib/accounting/nidhiManualVoucher.ts`, `app/nidhi/app/accounting/CustomerManualVoucherPanel.tsx`):
   - Implemented CoA inspection (`listNidhiCoaWithUsage` with posted journal line counts), `createNidhiCoaAccount` (enforcing unique `(tenantId, code)`), and `deactivateNidhiCoaAccount` (denying deactivation with `NIDHI_COA_REFERENCED_IN_JOURNAL` when posted lines exist).
   - Implemented Maker-Checker manual voucher workflow (`proposeNidhiManualVoucher`, `approveNidhiManualVoucher`, `rejectNidhiManualVoucher`) enforcing fixed 2dp Decimal lines (`prepareDecimalJournal`), open `AccountingPeriod` validation at proposal and approval time (`NIDHI_LEDGER_PERIOD_CLOSED`), control-account override flagging (`[CONTROL_ACCOUNT]`), self-approval prevention (`NIDHI_POLICY_AUTHORITY_DENIED`), idempotent replay, atomic `AccountBalance` bumps, and immutable `AccountingAuditLog` trail.
   - Implemented `runAutoSubledgerReconciliation(actor, businessDate)` computing independent subledger movements and executing `reconcileNidhiLedgerDay` (surfacing unexplained differences via `held: true` without forcing balances).
   - Implemented `requestNidhiFyCarryForward` and `approveNidhiFyCarryForward` requiring all periods in the fiscal year to be `closed` (`NIDHI_FY_OPEN_PERIODS_EXIST`) and posting balanced year-end closing journals idempotently.

3. **Deposit Compounding, Accrual Batch, Calculation Trace & Lending Schedule UI Fix** (`lib/nidhi/deposits/terms.ts`, `lib/nidhi/deposits/calculation.ts`, `lib/nidhi/deposits/accrual.ts`, `lib/nidhi/deposits/accrualBatch.ts`, `lib/nidhi/deposits/calculationTrace.ts`, `lib/nidhi/demoGuards.ts`, `app/nidhi/app/lending/CustomerLendingClient.tsx`, `app/nidhi/app/accounting/CustomerCalcTracePanel.tsx`, `app/nidhi/app/accounting/CustomerAccountingClient.tsx`):
   - Added `COMPOUND_QUARTERLY_ACTUAL_365` calculation mode to `depositTerms`, `calculateDepositPreview`, and `accrual.ts` using exact calendar days / 365 while keeping `SIMPLE_ACTUAL_365` and `SIMPLE_EQUAL_MONTHS` unchanged (`STABLE-1`, `STABLE-2`).
   - Implemented `runNidhiDepositAccrualBatch` in `lib/nidhi/deposits/accrualBatch.ts` plus Checker-scoped `previewNidhiDepositAccrualForBatch` in `lib/nidhi/deposits/accrual.ts`, isolating per-account errors into `failed[]` and skipping already-posted `(accountId, through)` records on retry.
   - Implemented pure `calculationTrace.ts` (`buildDepositCalculationTrace`, `buildLoanCalculationTrace`, `evaluateWithholdingTrace`) covering deposit compounding/leap/month-end vectors, reducing-balance loan schedules with final-instalment residual absorption, and TDS threshold / missing-PAN elevated rate / 15G-15H exemption traces with masked identifiers and deterministic SHA-256 `traceHash`.
   - Added `'previewCalculationTrace'` to `NIDHI_SAFE_READ_POST_ACTIONS` (`lib/nidhi/demoGuards.ts`) and wired interactive UI tabs across `CustomerAccountingClient.tsx`.
   - Fixed mismatched quote property bindings (`maxEligibleAmount`, `ltvPct`, `maxAllowedRatePct`, `totalPayable`, `quoteHash`) and added full instalment schedule table rendering in `app/nidhi/app/lending/CustomerLendingClient.tsx`.
   - Added 47 new keys across all 6 locale dictionaries (`i18n/{en,ta,hi,te,kn,ml}.ts`, `STABLE-5`).

## Verification Evidence (Observed After Final Code Edit)

- `npx.cmd prisma validate`: **PASS** (exit 0)
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm.cmd run i18n:check`: **PASS** (`3,567` web baseline keys complete across `ta`, `hi`, `te`, `kn`, `ml`; `1,703` mobile blocks complete)
- `npm.cmd run test:calc`: **PASS** (`185/185`, failed `0`)
- `npm.cmd run test:ci`: **PASS** (`6/6` `nidhi-journal`, `26/26` `nidhi-gates` including `4` new suites in `tests/nidhiWp15GlInt.test.ts`, and all CI checks green)
- `npm.cmd run test:ci:nidhi-wp15` (`tests/e2e-business/nidhiWp15Ledger.test.ts` on freshly migrated MariaDB `127.0.0.1:3307/nidhi_sandbox_wp15_gl`, 21 SQL migrations, `NIDHI_SKIP_PRISMA_GENERATE=1` on Windows): **PASS** (`4/4` — CoA uniqueness/delete guard & manual vouchers, auto-reconciliation/closed-period rejection/idempotent FY carry-forward, accrual batch failure isolation & retry deduplication)
- `npm.cmd run test:ci:nidhi` (`tests/e2e-business/nidhiLedger.test.ts` on `nidhi_sandbox_wp15_ledger`): **PASS** (`20/20`)
- `npm.cmd run test:ci:nidhi-dev2` (`tests/e2e-business/nidhiDeveloper2.test.ts` on `nidhi_sandbox_wp15_dev2`): **PASS** (`1/1`)
- `npm.cmd run test:ci:nidhi-browser` (`tests/e2e-business/nidhiBrowserApi.test.ts` on `nidhi_sandbox_wp15_browser`): **PASS** (`1/1`)

## Residual Scope / Carried Forward

- `AC-GL-001-02` remains `Partial`: `NIDHI_SANDBOX_COA` and `nidhiPostingPlan` use a signed static version hash (`NIDHI_SANDBOX_LEDGER_MATRIX_SHA256`) rather than a per-product database mapping table; carried forward if dynamic per-product CoA mapping UI is required.
- `AC-INT-001-01` remains `Partial` until external CA/CS signature is recorded on the worked deposit vectors (`pending CA/CS signature`).
- `AC-INT-002-02` remains `Partial`: final-instalment rounding absorption passes in `tests/nidhiWp15GlInt.test.ts` and `tests/nidhiGateE.test.ts`; versioned loan rescheduling history UI/workflow is deferred/documented if required beyond fixed-schedule secured lending.
- Browser E2E checks exercising the new WP15 accounting UI tabs (`Statements`, `Vouchers & Close`, `Calculation Trace`) will run alongside full customer lifecycle E2E in **WP24**.

## WP25 status

The migrated WP15 suite passed its four tests on MySQL 8.4.4. The standalone workflow, per-product GL mappings, complete financial statement reconciliation, versioned loan rescheduling and CA/CS acceptance still require evidence. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
