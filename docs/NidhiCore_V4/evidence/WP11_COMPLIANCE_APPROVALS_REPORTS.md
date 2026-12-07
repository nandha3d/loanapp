# WP11 — Customer Approvals, Statutory Compliance & Reports (`feature/nidhi-v4-governance`)

## Branch & Baseline
- **Feature branch:** `feature/nidhi-v4-governance`
- **Target integration branch:** `integration/nidhi-v4-customer-product`
- **Parent branch / SHA:** `feature/nidhi-v4-finance` (`5fd904ba5f43d77bb44d58f3d86a00315bd1cd98`)
- **Schema / migrations added:** None (0 schema changes; 19 existing Nidhi migrations preserved)

## Implemented Scope
1. **Contracts (`lib/nidhi/{edition,customerWorkspace,customerNavigation}.ts`)**:
   - Added `/nidhi/app/approvals`, `/nidhi/app/compliance`, and `/api/nidhi/customer/governance` gated by `getNidhiCustomerProfile()`.
   - Added `viewGovernance` capability and `Insights` navigation items (`Approvals & Exceptions`, `Compliance & Reports`).
2. **Server Governance & Statutory Compliance (`lib/nidhi/customerGovernance.ts`)**:
   - Operational queue counts (`getNidhiOperationalQueueCounts`: pending approvals, held ledger days, settlements in review, unknown payout attempts, teller exceptions) and `ApprovalRequest` register.
   - Versioned `NidhiPolicyVersion`, `NidhiStatutoryInput`, Superadmin Checker authoritative Rule 14 / 20x NOF compliance snapshot (`buildAuthoritativeEntityComplianceSnapshot`), and `NIDHI_REPORT_CATALOGUE`.
3. **Customer API (`app/api/nidhi/customer/governance/route.ts`)**:
   - `GET`: returns approvals queues/requests and compliance policy versions, statutory inputs, snapshot, and report catalogue (`Cache-Control: private, no-store`).
   - `POST`: Maker `proposeStatutoryInput` (`proposeNidhiStatutoryInput`) and Checker `approveStatutoryInput` (`approveNidhiStatutoryInput`) enforcing maker-checker separation and origin verification.
4. **Customer UI & 6 Locales (`app/nidhi/app/approvals/`, `app/nidhi/app/compliance/`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Exception queue cards, filterable Maker-Checker Approval Requests register, Rule 14 compliance KPIs, policy versions table, Maker statutory input proposal form, Checker inline statutory approval action, and Statutory & Operational Report Catalogue across all 6 locales.

## Verification
- `npm run typecheck` passed (`tsc --noEmit`).
- `npm run i18n:check` passed (all 6 web & mobile locales aligned).
- `npm run test:nidhi-gate-a` passed (6/6 tests).
- Full migrated MySQL + Playwright E2E regression runs in Wave 7 (WP13).

## Release Gate
- **Production:** **NO-GO**. Signed CA/CS statutory inputs, NDH-1/2/3/4 external filings, and production CA/CS sign-offs remain external release gates (`13_TEST_RELEASE_AND_ACCEPTANCE.md`).
