# WP07 — Customer Deposit Products, FD, RD & Maturity Experience (`feature/nidhi-v4-deposits`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-deposits`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-members-shares` (`d461ce15447ffb47a06393ba974e5e8c680eaee3`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/deposits` and `/api/nidhi/customer/deposits` gated by `getNidhiCustomerProfile()`.
   - Added `viewDeposits` capability and Main navigation entry.
2. **Server Read & Quotation Services (`lib/nidhi/customerDeposits.ts`)**:
   - Branch-scoped active FD/RD counts, approved deposit product versions, deposit accounts register with active lien/reservation indicators, accrual corrections, and maturity settlements.
   - `quoteNidhiCustomerDeposit` computes authoritative decimal previews via canonical `calculateDepositPreview` and returns server-signed `quoteHash` with explicit `quoteOnlyDisclaimer: true`.
3. **Customer API (`app/api/nidhi/customer/deposits/route.ts`)**:
   - `GET`: returns branch-scoped deposits summary, products, accounts, corrections, and settlements (`Cache-Control: private, no-store`).
   - `POST`: same-origin + JSON guarded; supports `quoteDeposit` (server calculation, no mutation) and Maker-gated `applyDeposit` (delegates to `applyNidhiDepositAccount`).
4. **Customer UI & 6 Locales (`app/nidhi/app/deposits/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - KPI strip, Server Deposit Quotation Calculator, Maker-gated Deposit Application form, searchable/filterable FD/RD Accounts table, and Accrual Corrections / Settlements panels across all 6 locales.

## Verification
- `npm run typecheck`, `npm run i18n:check`, `npm run play:policy:check`, `npm run test:ci`, `npm run test:calc` (185/185) executed and verified green.
- Full migrated MySQL + Playwright E2E regression runs in Batch 3 (WP13) covering WP06–WP11 together.

## Release Gate
- **Production:** **NO-GO**. Signed deposit policy/withholding rules and live financial activation remain disabled (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
