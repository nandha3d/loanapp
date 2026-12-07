# WP09 — Customer Collections, Teller & Cheques Experience (`feature/nidhi-v4-collections-teller`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-collections-teller`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-lending` (`b0058c92ae9a33707282226c31355601fd9c8366`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/collections`, `/nidhi/app/teller`, `/api/nidhi/customer/collections`, `/api/nidhi/customer/teller` gated by `getNidhiCustomerProfile()`.
   - Added `viewCollections` and `viewTeller` capabilities and Main navigation entries.
2. **Server Read Services (`lib/nidhi/customerCollectionsTeller.ts`)**:
   - Branch-scoped collections register, active loan/RD targets, teller sessions, cash movements, and cheque register.
3. **Customer APIs (`app/api/nidhi/customer/{collections,teller}/route.ts`)**:
   - Collections `POST`: delegates to `quoteNidhiCollectionFromServer`, `postNidhiUnifiedBranchCashCollectionInTx`, `confirmNidhiDigitalCollectionInTx`, `reverseNidhiCollectionReceiptInTx`, and `getReceipt` with strict authority & Checker guards.
   - Teller `POST`: delegates to `openNidhiTellerSessionInTx`, `previewNidhiDayCloseFromServer`, `executeNidhiBusinessDayCloseInTx`, `approveNidhiCashVarianceAndCloseInTx`, and `reopenNidhiBusinessDayInTx` with strict Checker close/reopen enforcement.
4. **Customer UI & 6 Locales (`app/nidhi/app/{collections,teller}/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Collection Quotation Preview + Receipts Register + Printable Receipt view across all 6 locales.
   - Teller Cash Session, 10-Denomination INR Day-End Preview, Cheque Register, and Cash Movements panels across all 6 locales.

## Verification
- `npm run typecheck`, `npm run i18n:check`, `npm run play:policy:check`, `npm run test:ci`, `npm run test:calc` (185/185) executed and verified green.
- Full migrated MySQL + Playwright E2E regression runs in Batch 3 (WP13).

## Release Gate
- **Production:** **NO-GO**. Payment/bank clearing connectors and live cash/teller posting remain disabled (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
