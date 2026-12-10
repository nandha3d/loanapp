# Delivery plan, developer ownership, verification and acceptance

## Baseline gate
Fetch current integration and PR32. Observed 8 Dec: integration `ce178a05`, failed run 48022194500 (authenticated browser/API assertion); PR32 `ef3a65f0` open with failed runs 48040136200 / 48040136194. Inspect exact logs and fix genuine failing assertions, not test suppression. Complete earlier V4.1 package and independently review PR32 before starting dependent page changes. No force-push or overwriting existing uncommitted work. If owner requests parallel discovery, UI inventory/design decisions may proceed read-only, but feature implementation should start from green, synchronized integration. Record current SHA and actual PRs; do not guess status.

## Proposed branch and PR waves
Retain `integration/nidhi-v4-customer-product` as base. Use new feature branches directly targeting it; do not create another financial fork. Assign one integration owner; shared CSS/components/navigation serialized or isolated contracts. All branch names below are proposals. If owner prefers one developer, execute same sequence with focused commits. No merge without independent review and explicit owner authorization.

| Wave | Owner | Proposed branch | Scope |
|---|---|---|---|
| 0 | Dev1 + Dev2 | Existing `fix/nidhi-v4-final-customer-readiness` | Finish PR32, green exact-head CI, preserve corrections |
| 1 | Dev2 | `feature/nidhi-ui-global-foundation` | 01–03 shell, tokens, components, nav, accessibility; 02 contracts with Dev1 |
| 2A | Dev2 | `feature/nidhi-ui-auth-dashboard-admin` | 04,05,15–18 login/dashboard/admin/developer screens |
| 2B | Dev1 | `feature/nidhi-ui-members-shares` | 06–07 member/share details and transactions |
| 3A | Dev1 | `feature/nidhi-ui-deposits-finance` | 08,12 products, deposits, ledger, banking/payouts |
| 3B | Dev2 | `feature/nidhi-ui-lending-collections-teller` | 09–11 loan, payment and teller workflows |
| 4 | Dev2 (Dev1 reviews finance) | `feature/nidhi-ui-governance-reports` | 13–14 approvals and compliance/report UX |
| 5 | both | `feature/nidhi-ui-acceptance` | Cross-module details/print, QA, evidence and release |

Wave 1 merge before parallel page work. Dev1 owns schema/migrations, domain services, accounting and authorization contracts, Dev2 shared UI; coordinate modifications to `app/globals.css`, `customer.css`, shell/navigation, `i18n` and API contracts. No migration unless a justified service gap requires it; never edit applied SQL. Keep presentation refactors distinct from financial corrections. Existing routes, feature flags, auth and production guards retained. Merge each direct PR after latest target sync, exact-head CI, independent review and owner authorization. Verify actual postmerge CI. Release PR from V4 to `nidhi-care` separate after accepted local UAT; no production deployment by merge.

## Mandatory inventories before coding
1. Screen/route inventory: existing routes, roles, active nav, screenshots, actions and state. Include 14 supplied, developer and auth recovery, all proposed subviews. Match screenshot SHA if available; otherwise mark unknown. For maker/checker/teller/admin/read-only capture separately.
2. Global component map: existing reusable component, target API, token mapping, affected legacy consumers, test. Do not add near-duplicates. Compare current microlending screens before modifying shared primitives.
3. UI-to-service matrix: action, source component, exact customer command, input source, authority, policy/evidence, state transitions, output, reversal, test. Missing command must be implemented through canonical service or blocked explicitly. Maintain V4.1 F01–F06 matrix and reconcile PR32 corrections.
4. Navigation and route manifest: actual path/tab, parent, capability, permitted roles, direct route denial, locale, mobile entry, detail and return paths.

## QA acceptance matrix
Actual customer journeys using Playwright rendered form controls (not just context.request.post). API/DB assertions may validate results; do not manually mutate business state to simulate success. Use synthetic seeded records, approved synthetic policies, multiple isolated branches and role accounts, meaningful nonzero data, pending records, historical entries, errors and empty data. Do not copy demo credentials into production forms. See included V4.1 spec for 16 mandatory scenarios. Minimum page coverage:

| ID | Scenario |
|---|---|
| UX01 | Developer registry → isolated local provision → invite → staff sign-in/MFA/reset |
| UX02 | Dashboard role variants, branch switch, metric reconciliation, deep links |
| UX03 | New member, KYC evidence, checker approval, nominee, eligible exit and denied outstanding obligation |
| UX04 | Shares request/payment/allot/certificate/transfer, dividend preview/approval/payout |
| UX05 | Approved FD/RD products, open/fund, RD contributions, reversals and accrual correction |
| UX06 | Maturity/renewal/early closure/unclaimed cases, lien blocked, exact settlement |
| UX07 | FD/gold/property loans quote, sanction, funding, repay, release and recovery exception |
| UX08 | Cash/digital collection, cheque pending, receipt print, exact reversal |
| UX09 | Teller session, vault/handover, cheque clearance/return, count/variance/close/reopen |
| UX10 | COA, journal detail, historical trial balance, periods and ledger reconciliation |
| UX11 | Bank statement import/error/duplicate/match/split/return, payout approval/export/confirm/retry, Tally |
| UX12 | Maker queue, evidence verification, checker review, exact intent execution, review-only cannot post |
| UX13 | Compliance input/policy, missing evidence, report scope and historical/current correctness |
| UX14 | Company/branch admin, staff invitation/authority grant/revoke, last admin, profile and sessions |
| UX15 | All routes and role actions, keyboard/focus, 200% zoom, 6 locales, responsive, theme presets |
| UX16 | Legacy LoanApp and engineering sandbox compatibility; production writes disabled |

For each applicable financial action test independent reviewer, no self approval, current role revocation, branch/tenant isolation, duplicate exact replay, conflicting replay, concurrency, pending evidence, expired/stale intent, locked period/day, compensating reversal and zero unexplained differences. Test actual uploaded/selectable document evidence; no default PASS, synthetic hash or prefilled financial amounts outside deliberate test fixture. Tests must demonstrate success and negative outcomes.

## Visual acceptance checklist
Compare before/after with same viewport/role/fixture. Capture desktop 1440 and 1920, tablet 768/1024 and mobile 390/320, populated and empty. Confirm sidebar scroll and company/profile discovery; global topbar identity/branch/date; each page one clear primary action, no form wall; amounts aligned, table overflow local only; coherent headings, no blank panels; business labels, no user-entered UUID/hash/policy ID; status and error clarity; tabs/deep links preserve filters; no dead buttons; correct keyboard navigation and focus. Use screenshot regression tooling if available; keep baseline stable and independently review visual diffs, not automatic acceptance. Include all six languages and theme presets. Test ordinary microlending and original sandbox unchanged. No hardcoded colors outside central tokens or per-page global overrides. Real environment banner retained.

## Required CI and release evidence
Inspect actual package.json and workflow; run supported typecheck, lint, localization, build, backend/policy, security, financial calculations, migrated ledger, Developer2, provisioning, customer browser and retained Flutter regression. Prior baseline 185 calculation / 20 ledger / 21 Nidhi SQL migrations; verify latest counts and zero schema drift, never hardcode passing counts. Clean DB and supported upgrade path, no direct DB push or modified applied migration. Required checks must run, no hidden skips, no weakening security or assertions. Capture exact SHA, workflow/job URLs and counts, actual screenshots and traces, component inventory, route-to-API matrix, role matrix, localization/responsive/a11y report, financial reconciliation and gap/exception register. Update `docs/NidhiCore_V4` evidence and `SESSION_MEMORY.md`; do not modify Notion unless requested.

## Definition of done
All 14 existing screens and required additional surfaces redesigned, global patterns shared, current V4.1 corrections preserved, real local synthetic UI workflows proved, no critical authorization or financial gaps, all required tests and independent review green. Every page and action is verified or explicitly blocked/excluded with owner and reason. No customer acceptance based only on screenshots. Owner approves release PR, then postmerge verification. Local synthetic UAT remains scope; production execution strictly disabled pending signed legal/CA/CS policies, actual bank/Tally acceptance, migration and security/recovery, infrastructure, customer sign-off and separate capability release. No estimate of percentage completion without measured requirements.
