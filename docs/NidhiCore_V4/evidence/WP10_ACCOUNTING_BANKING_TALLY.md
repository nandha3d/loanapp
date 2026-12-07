# WP10 — Customer Accounting, Banking, Payouts & Tally (`feature/nidhi-v4-finance`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-finance`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-collections-teller` (`8b655c0fad9dbf4bb44d58f3d86a00315bd1cd98`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/accounting` and `/api/nidhi/customer/finance` gated by `getNidhiCustomerProfile()`.
   - Added `viewFinance` capability and `Insights` navigation entry.
2. **Server Finance Aggregation (`lib/nidhi/customerFinance.ts`)**:
   - Server-computed `Prisma.Decimal` Trial Balance across active `Account` + branch-scoped posted `JournalLine` totals (`totalDebit`, `totalCredit`, `isBalanced`).
   - Branch-scoped `AccountingPeriod`, `NidhiPayoutBatch`, `NidhiBankExportBatch`, and `NidhiTallyExportManifest` registers.
3. **Customer API (`app/api/nidhi/customer/finance/route.ts`)**:
   - `GET`: returns branch-scoped Trial Balance, periods, payout batches, bank exports, and Tally manifests (`Cache-Control: private, no-store`).
   - `POST`: Checker-only `exportBankPayout` (`exportNidhiBankPayoutFile`) and `exportTallyManifest` (`exportNidhiTallyManifest`).
4. **Customer UI & 6 Locales (`app/nidhi/app/accounting/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - KPI strip, Trial Balance table, Payout Batches panel, and Checker Tally Manifest Export panel across all 6 locales.

## Verification
- `npm run typecheck`, `npm run i18n:check`, and `npm run test:nidhi-gate-a` executed and verified green.
- Full migrated MySQL + Playwright E2E regression runs in Batch 3 (WP13).

## Release Gate
- **Production:** **NO-GO**. Signed CA COA/posting matrix, production bank adapters, and Tally customer certification remain external release gates (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
