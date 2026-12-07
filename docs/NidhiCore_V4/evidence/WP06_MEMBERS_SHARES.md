# WP06 — Customer Members, KYC & Share Capital (`feature/nidhi-v4-members-shares`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-members-shares`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-staff-experience` (`b4b3400475ab357a1a4396e48cd47af58a4ca068`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/members`, `/nidhi/app/shares`, `/api/nidhi/customer/members`, `/api/nidhi/customer/shares` gated by `getNidhiCustomerProfile()`.
   - Added `viewMembers` and `viewShares` capabilities and Main navigation entries.
2. **Server Read & Command Adapters (`lib/nidhi/customerMembers.ts`)**:
   - Branch-scoped member directory with masked contact (`******XXXX`), nominee counts, active share counts, linked deposit counts, active loan counts, and approved share terms.
   - Branch-scoped shares register: applications, allotments, share certificates, transfers, dividend declarations, and member exits.
3. **Customer APIs (`app/api/nidhi/customer/{members,shares}/route.ts`)**:
   - `POST /api/nidhi/customer/members`: Maker-gated `submitMembership` (delegates to `submitNidhiMembership`) and Checker-gated `approveMembership` (delegates to `approveNidhiMembership`).
   - `POST /api/nidhi/customer/shares`: Maker-gated `requestShares` (`requestNidhiShares`) and `prepareDividendBatch` (`createNidhiDividendPayoutBatch`).
4. **Customer UI & 6 Locales (`app/nidhi/app/{members,shares}/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Searchable/status-filterable Member Directory + Maker-gated New Member Application form (using existing customer selector, no raw UUID text input).
   - Share Subscription Request form + Applications, Certificates & Dividends tables.
   - Full 6-language translations (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## Verification
- `npm run typecheck`: Pass (0 errors)
- `npm run i18n:check`: Pass (all 6 locales complete)
- `npm run test:nidhi-gate-a`: Pass (incl. WP06 route & proxy fail-closed assertions)
- Full migrated MySQL + Playwright E2E regression runs in Batch 3 (WP13) alongside WP07–WP11 customer routes.

## Release Gate
- **Production:** **NO-GO**. Statutory KYC/legal approvals and live financial activation remain disabled (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
