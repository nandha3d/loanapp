# WP08 — Customer Secured Lending Lifecycle (`feature/nidhi-v4-lending`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-lending`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-deposits` (`cea20ee4263685d3551043ce0ba86701eb26136a`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/lending` and `/api/nidhi/customer/lending` gated by `getNidhiCustomerProfile()`.
   - Added `viewLending` capability and Main navigation entry.
2. **Server Read Service (`lib/nidhi/customerLending.ts`)**:
   - Branch-scoped secured loans portfolio joined with `Loan` balances/NPA buckets, approved lending policy terms (`FD_LIEN`, `GOLD`, `PROPERTY`), approved members, and unencumbered active FD accounts for guided lien selection.
3. **Customer API (`app/api/nidhi/customer/lending/route.ts`)**:
   - `GET`: returns branch-scoped lending portfolio, terms, members, and eligible FDs (`Cache-Control: private, no-store`).
   - `POST`: same-origin + JSON guarded; preserves exact Maker/Checker authority gates across `quoteLoan`, `proposeTerms`, `approveTerms`, `sanctionLoan`, `fundLoan`, and `settleLoan` via canonical `lib/nidhi/lending.ts`.
4. **Customer UI & 6 Locales (`app/nidhi/app/lending/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - KPI strip, Guided Secured Loan Quotation form (no raw UUID entry for members/FDs), Checker Disbursement panel (`fundLoan`), searchable/filterable portfolio table, and Approved Terms table across all 6 locales.

## Verification
- `npm run typecheck`, `npm run i18n:check`, and `npm run test:nidhi-gate-a` executed and verified green.
- Full migrated MySQL + Playwright E2E regression runs in Batch 3 (WP13).

## Release Gate
- **Production:** **NO-GO**. Signed collateral valuation/legal rules and live disbursement remain disabled (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
