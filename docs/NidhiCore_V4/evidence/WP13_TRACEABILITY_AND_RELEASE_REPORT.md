# WP13 — NidhiCore V4 Customer Product Traceability & Release Readiness Report

## Executive Summary
- **Integration Target Branch:** `integration/nidhi-v4-customer-product` (`249abc80c42da4db0b7fc349d04d08c32cfcfaa5`)
- **Release Evidence Branch:** `feature/nidhi-v4-release-evidence` (anchored on `feature/nidhi-v4-governance` `dc36106d21bbfe69fb9d17b869a4079171a66cd6`)
- **Schema & Migrations:** **19 Nidhi SQL migrations**, **0 new V4 schema edits**, **0 schema drift** (`No difference detected` on fresh migrated MySQL 8 sandboxes)
- **Production Execution Gate:** **`productionFinancialExecution: false`** enforced in `lib/nidhi/edition.ts` and API workspace context (`NIDHI-1`..`NIDHI-23` preserved)
- **Production Release Decision:** **NO-GO** (pending external CA/CS/legal, banking/Tally, security/infrastructure, migration, and UAT approvals; CI pass does not authorize live production execution)

---

## Wave 0–7 Branch, Owner & Commit Matrix

| Wave | Package | Owner | Branch Name | Remote / Local Commit SHA | Merge Target & Status |
|---|---|---|---|---|---|
| 0 | WP01 Baseline Repair | Dev 1 | `fix/nidhi-ci-baseline` (merged in `origin/nidhi-care`) | `origin/nidhi-care` `9bd67a758ca912d04ccd3ebcb5013a00d7f5cf08` | Merged into `nidhi-care` (PR #23); ephemeral CI auth secret fixed |
| 1A | WP02 Edition & Contracts | Dev 1 | `feature/nidhi-v4-edition-contracts` | `52012cbdb4713321de805cfc85cb076cf1b4d241` | Merged into `integration/nidhi-v4-customer-product` (PR #24) |
| 1B | WP03 Application Shell | Dev 2 | `feature/nidhi-v4-enterprise-ui` | `d5dbc71173d1e6647dd78a7c637cb56cd76550c6` | Merged into `integration/nidhi-v4-customer-product` (PR #25) |
| 2A | WP04 Provisioning | Dev 1 | `feature/nidhi-v4-provisioning` | `b0f7c95a3a356508b1ddcde05c6cfbbf5dd1856e` | Open PR #26 -> `integration/nidhi-v4-customer-product` |
| 2B | WP05 Auth / Admin / Profile | Dev 2 | `feature/nidhi-v4-staff-experience` | `b4b3400475ab357a1a4396e48cd47af58a4ca068` | Pushed to `origin`; stacked on `integration/nidhi-v4-customer-product` (`249abc80`); open PR recommended -> `integration/nidhi-v4-customer-product` |
| 3A | WP06 Members & Shares | Dev 1 | `feature/nidhi-v4-members-shares` | `d461ce15447ffb47a06393ba974e5e8c680eaee3` | Pushed to `origin`; stacked on WP05 (`b4b34004`) -> retarget/merge after WP05 into `integration/nidhi-v4-customer-product` |
| 4A | WP07 FD / RD / Maturity | Dev 1 | `feature/nidhi-v4-deposits` | `cea20ee4263685d3551043ce0ba86701eb26136a` | Pushed to `origin`; stacked on WP06 (`d461ce15`) -> retarget/merge after WP06 |
| 3B | WP08 Secured Lending | Dev 2 | `feature/nidhi-v4-lending` | `b0058c92ae9a33707282226c31355601fd9c8366` | Pushed to `origin`; stacked on WP07 (`cea20ee4`) -> retarget/merge after WP07 |
| 4B | WP09 Collections & Teller | Dev 2 | `feature/nidhi-v4-collections-teller` | `8b655c0fad9dbf4bb44d58f3d86a00315bd1cd98` | Pushed to `origin`; stacked on WP08 (`b0058c92`) -> retarget/merge after WP08 |
| 5A | WP10 Accounting, Banking & Tally | Dev 1 | `feature/nidhi-v4-finance` | `5fd904ba5f43d77bb4c380dd48bfa5dd9f4ee6d2` | Pushed to `origin`; stacked on WP09 (`8b655c0f`) -> retarget/merge after WP09 |
| 5B | WP11 Approvals, Compliance & Reports | Dev 2 | `feature/nidhi-v4-governance` | `dc36106d21bbfe69fb9d17b869a4079171a66cd6` | Pushed to `origin`; stacked on WP10 (`5fd904ba`) -> retarget/merge after WP10 |
| 6 | WP12 Member Portal (Optional) | Excluded | — | — | **EXCLUDED** pending explicit owner pilot scope approval |
| 7 | WP13 QA & Release Evidence | Dev 1 / Dev 2 | `feature/nidhi-v4-release-evidence` | Head commit created at WP13 close | Pushed to `origin`; merge final after WP04–WP11 land on `integration/nidhi-v4-customer-product` |

> Note: Code has been pushed to feature branches WP05–WP11 and WP13 on `origin`. None of WP04–WP11/WP13 have been merged into `integration/nidhi-v4-customer-product` or `nidhi-care` automatically; merge requires independent code review and explicit owner authorization.

---

## Requirement Traceability Matrix (V2 / V3 / V4)

| Area | Customer Route / Service / Test | Status | Notes & Evidence |
|---|---|---|---|
| **Baseline & Edition Isolation (WP01–WP03)** | `lib/nidhi/edition.ts`, `proxy.ts`, `/nidhi/app`, `/api/nidhi/customer/context` | `verified` | Fail-closed `404` outside `nidhi_customer` mode; `productionFinancialExecution: false`; ephemeral CI secrets only (`tests/nidhiGateA.test.ts` 6/6) |
| **Customer Provisioning (WP04)** | `feature/nidhi-v4-provisioning`, PR #26 (`scripts/provision-nidhi-sandbox.ts`, `/nidhi/activation`) | `partial` (open PR #26) | Dev 1 active PR #26 exists on `origin/feature/nidhi-v4-provisioning`; idempotent MySQL seeding & blueprint checks open for Dev 1/owner merge |
| **Auth, Staff, Authority, Company & Profile (WP05)** | `/nidhi/app/{staff,company,profile}`, `/api/nidhi/customer/{staff,company,profile}` | `verified` | Reuse `WorkspaceShell`, `Sidebar`, `Topbar`, `BranchSwitcher`; last-superadmin block, session revocation, password change & no-invite-leak verified in `nidhiBrowserApi.test.ts` (`WP05_STAFF_EXPERIENCE.md`, `wp05-staff-experience/*.png`) |
| **Members, KYC & Shares / Dividends (WP06)** | `/nidhi/app/{members,shares}`, `/api/nidhi/customer/{members,shares}`, `lib/nidhi/{customerMembers,members,shares}.ts` | `verified` | Unlinked customer candidate list, Maker member application + KYC verification + equity share subscription (`WP06_MEMBERS_SHARES.md`, `wp13-customer-modules/{members,shares}-{1440,390}.png`) |
| **Fixed/Recurring Deposits & Maturity (WP07)** | `/nidhi/app/deposits`, `/api/nidhi/customer/deposits`, `lib/nidhi/{customerDeposits,deposits/*}.ts` | `verified` | Server-only deposit quotation preview, FD/RD application submission, lien/maturity schedule display (`WP07_DEPOSITS_MATURITY.md`, `wp13-customer-modules/deposits-{1440,390}.png`) |
| **Secured Lending (WP08)** | `/nidhi/app/lending`, `/api/nidhi/customer/lending`, `lib/nidhi/{customerLending,lending}.ts` | `verified` | Server-computed LTV/tenure quote (Gold/Property/FD), Maker propose terms, Checker approve terms & disburse loan (`WP08_SECURED_LENDING.md`, `wp13-customer-modules/lending-{1440,390}.png`) |
| **Collections & Teller / Day-End (WP09)** | `/nidhi/app/{collections,teller}`, `/api/nidhi/customer/{collections,teller}`, `lib/nidhi/{customerCollectionsTeller,collections,teller}.ts` | `verified` | Server collection quote, receipt posting & register, Teller session opening, 10-denomination day close preview & cheque register (`WP09_COLLECTIONS_TELLER.md`, `wp13-customer-modules/{collections,teller}-{1440,390}.png`) |
| **Accounting, Banking & Tally (WP10)** | `/nidhi/app/accounting`, `/api/nidhi/customer/finance`, `lib/nidhi/customerFinance.ts` | `verified` | Canonical `Prisma.Decimal` Trial Balance, AccountingPeriod, `NidhiPayoutBatch`, `NidhiBankExportBatch`, Checker `NidhiTallyExportManifest` generation (`WP10_ACCOUNTING_BANKING_TALLY.md`, `wp13-customer-modules/accounting-{1440,390}.png`) |
| **Approvals, Statutory Compliance & Reports (WP11)** | `/nidhi/app/{approvals,compliance}`, `/api/nidhi/customer/governance`, `lib/nidhi/{customerGovernance,reports}.ts` | `verified` | Exception queue counts, `ApprovalRequest` filterable log, Rule 14 / 20x NOF Superadmin Checker snapshot, Maker/Checker statutory inputs, `NIDHI_REPORT_CATALOGUE` (`WP11_COMPLIANCE_APPROVALS_REPORTS.md`, `wp13-customer-modules/{approvals,compliance}-{1440,390}.png`) |
| **Member Self-Service Portal (WP12)** | — | `excluded` (approved rule) | Disabled and unbuilt per spec pending explicit owner pilot scope approval (`01_BRANCH_AND_PR_PLAN.md`) |
| **Theme, Anti-AI UI & 6-Locale Localization** | `app/nidhi/app/customer.css`, `i18n/{en,ta,hi,te,kn,ml}.ts` | `verified` | Uses project CSS custom properties & `WorkspaceShell` classes, zero left-border accent bars, all 6 web (`3234` baseline keys) & mobile locales verified by `i18n:check` |
| **Real-Money Execution, Bank Adapters, External Filings** | — | `blocked` | Disabled intentionally (`productionFinancialExecution: false`); live payments, automated bank APIs, and MCA/NDH external portals remain out of scope / blocked until external gates close |

---

## Verification Matrix (Executed on `feature/nidhi-v4-release-evidence`)

| Suite / Check | Result | Scope & Exact Output |
|---|---|---|
| `npm.cmd run typecheck` | **PASS** | `tsc --noEmit` exited `0` |
| `npm.cmd run i18n:check` | **PASS** | `en` baseline 3234 web keys; `ta`/`hi` 3234; `te`/`kn`/`ml` 3377; mobile 1703 key blocks complete across all 6 locales |
| `npm.cmd run play:policy:check` | **PASS** | Play staff RBAC policy alignment check exited `0` |
| `npm.cmd run test:ci` | **PASS** | All CI unit suites exited `0` (`test:nidhi-journal` 6/6, `test:nidhi-gates` 17/17 across Gates A/E/F/H, `test:calc-run` 185/185) |
| `npm.cmd run test:calc` | **PASS** | 185/185 cases passed, 0 failed (`test-report/calculation-logic.html`) |
| `npm.cmd run test:ci:nidhi` | **PASS** | Fresh disposable MySQL 8 database, all **19 Nidhi migrations** applied, **`No difference detected`**, `tests/e2e-business/nidhiLedger.test.ts` **20/20** passed |
| `npm.cmd run test:ci:nidhi-dev2` | **PASS** | Fresh disposable MySQL 8 database, all **19 Nidhi migrations** applied, **`No difference detected`**, `tests/e2e-business/nidhiDeveloper2.test.ts` **1/1** passed |
| `npm.cmd run test:ci:nidhi-browser` | **PASS** | Fresh disposable MySQL 8 database, all **19 Nidhi migrations** applied, **`No difference detected`**, `tests/e2e-business/nidhiBrowserApi.test.ts` **1/1** passed (`266545ms`); verified HTTP 200 + `Cache-Control: no-store` across all customer APIs and rendered all WP05–WP11 pages at `1440x900` & `390x844` with 0 horizontal overflow |

---

## Visual Evidence Inventory
- **WP05 Staff Experience (`docs/NidhiCore_V4/evidence/wp05-staff-experience/`):** `dashboard-{1920..320}.png`, `drawer-320.png`, `locale-{en,ta,hi,te,kn,ml}-320.png`, `{staff,company,profile}-{1440,390}.png`
- **WP06–WP11 Customer Modules (`docs/NidhiCore_V4/evidence/wp13-customer-modules/`):**
  - `members-1440.png`, `members-390.png`
  - `shares-1440.png`, `shares-390.png`
  - `deposits-1440.png`, `deposits-390.png`
  - `lending-1440.png`, `lending-390.png`
  - `collections-1440.png`, `collections-390.png`
  - `teller-1440.png`, `teller-390.png`
  - `accounting-1440.png`, `accounting-390.png`
  - `approvals-1440.png`, `approvals-390.png`
  - `compliance-1440.png`, `compliance-390.png`

---

## Merge Recommendation (After Owner Review Only)
1. Complete review/merge of Dev 1 **PR #26** (`feature/nidhi-v4-provisioning` -> `integration/nidhi-v4-customer-product`).
2. Review and merge **WP05 -> WP06 -> WP07 -> WP08 -> WP09 -> WP10 -> WP11 -> WP13** sequentially into `integration/nidhi-v4-customer-product` (or cherry-pick/retarget cleanly after each merge) ensuring GitHub Actions (`CI`, `play-checks`, migrated MySQL suites) passes on `integration/nidhi-v4-customer-product` before finalizing integration.
3. Confirm all code lands on canonical `integration/nidhi-v4-customer-product` by commit SHA verification, not GitHub "Merged" UI alone.

---

## Mandatory Production Release Gate — **NO-GO**
Production financial execution remains **strictly disabled (`NO-GO`)** until all external release gates in `13_TEST_RELEASE_AND_ACCEPTANCE.md` are signed off by authorized stakeholders and the repository owner explicitly authorizes release:
- Signed CA / CS / Legal sign-off on Nidhi Rules 2014 compliance (`NDH-1`, `NDH-2`, `NDH-3`, `NDH-4`, Rule 11 NOF multiplier, Rule 14 unencumbered reserve, dividend rules).
- Signed COA & accounting posting matrix, bank integration certifications, and customer Tally XML/manifest validation.
- Independent security audit, production key/secret management, backup/restore & migration runbook drill on production-equivalent infrastructure, and business UAT sign-off.
