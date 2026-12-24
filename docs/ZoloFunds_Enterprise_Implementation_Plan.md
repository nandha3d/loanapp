# ZoloFunds enterprise implementation plan

24 December 2026 · Engineering, QA, finance operations and release management · Proposed backlog

**Release decision.** Hold unrestricted rollout. Start with a scoped Micro Lending pilot after its blocking checks pass. Qualify each other product and mobile distribution separately. Keep Nidhi financial execution under its own approval process.

This plan converts the repository audit into implementation tickets. All boxes start open. Evidence is tied to the revisions below. A missing test result means verification is required. A missing screen in a source search does not establish that a feature is absent in every build.

## 1. Choose the correct release target

| ID | Snapshot reviewed | Work that belongs here |
|---|---|---|
| M | origin/merged-all-branches at `ebef9ea2` | Multi-product web, v1 API, Flutter and deployment pipeline |
| C | nidhi-care at `9bd67a75` plus local changes | Micro Lending, Nidhi sandbox, incomplete local extensions |
| N | integration/nidhi-v4-customer-product at `ea62f2be` | Advanced Nidhi customer workspace and execution controls |

The VPS workflow targets merged-all-branches. The actual live revision was not established. M registers six products in `types/modules.ts`. C intentionally registers only Micro Lending. N has a separate workspace and execution mode. Do not merge product registries, databases, generated clients or deployment settings across editions to make tests pass.

### Work order

| Stage | Dependencies | Exit evidence |
|---|---|---|
| 0. Reproduce | None | Pinned revisions, clean builds, edition matrix, known failures reproduced |
| 1. Correct blockers | Stage 0 | Passing regression tests for affected builds and GPS policy |
| 2. Verify shared workflows | Stage 1 | Matched web, Flutter, API and ledger evidence for pilot scope |
| 3. Qualify each product | Shared contracts stable | Product-specific exception and reversal cases signed off |
| 4. Pilot and expand | Relevant release gates passed | Reconciliation, operational monitoring and recovery exercise accepted |

**P0** blocks the affected release. **P1** must pass before enabling that workflow for enterprise customers. **P2** is an optional enhancement subject to product approval. Lead roles below are suggested assignments. Each ticket needs a named owner and reviewer before work begins.

## 2. Rules for every change

- Read `SESSION_MEMORY.md`, `ENGINEERING_REFERENCE.md` §16.0, §§0–5 and §17, plus the installed Next.js guide for the affected surface. Read §10 in full for financial changes. Follow DOC-1 if a rule changes.
- STABLE-1/2 require a reproduced defect before changing shipped logic. New behavior is additive, tenant-controlled and off by default. Preserve older clients and existing records.
- STABLE-3 and SCOPE-1 through SCOPE-18 apply to list, detail, totals, exports, background jobs and writes. Preserve tenant, module, branch and role restrictions, including privileged branch scope. Use the existing approval visibility rules for requests without a branch column.
- STABLE-4/8 require configured business parameters and server-produced calculations. Clients render amounts, counts, comparisons and eligibility from the shared service. Preserve loan snapshots, rounding rules and historical entries.
- STABLE-5/7 require six locales (en, ta, hi, te, kn, ml), Flutter strings, responsive charts and theme fidelity. Reuse the module hero, cards and buttons. Use body portals with fixed, viewport-clamped positioning for floating UI. Avoid accent bars and raw JSON inputs.
- STABLE-6 requires a green calculation baseline before and after each change. Preserve evidence outside the commit unless the project requires an updated fixture.
- Use synthetic records in an isolated test environment. Never copy live member, borrower or location data into tickets, screenshots or fixtures.

## 3. Reproduce and fix release blockers

### REL-01 · P0 · Release engineering · M/C/N

- [ ] Record commit, dirty files, lockfile, Node, Flutter, Dart and Prisma versions, database migration state, app flavor and enabled features for each target.
- [ ] Build in separate clean worktrees with their own dependencies and generated clients. Compare `.github/workflows/deploy.yml`, `build-apk.yml` and `nidhi-integration.yml` with the intended release branches.
- [ ] Keep local forecast, copilot, owner summary, GPS map, search, route split, KYC and thermal receipt work out of the release until each has a complete API, client, navigation path and tests.
- [ ] Make calculation, translation, type, mobile and relevant workflow checks prerequisites for deployment. Publish results with the exact artifact revision.

**Pass when** a clean checkout produces the intended web and mobile artifacts without relying on another edition's generated files or untracked source. Record deployed web revision and app build separately.

### REL-02 · P0 · Backend · C/N

C's schema had 45 Nidhi models while the installed generated client had none. TypeScript reported missing Nidhi delegates in `scripts/provision-nidhi-sandbox.ts`.

- [ ] Compare generator settings, schema path, imports and client output for each edition. Regenerate from the correct schema in isolation. Do not apply database migrations as a typecheck fix.
- [ ] Recheck policy, membership and provisioning types. Verify sandbox binding and production mode independently against non-live fixtures.
- [ ] Classify Gold test imports missing in C as edition mismatches. Keep the tests required in M.

**Pass when** the edition builds cleanly, its expected delegates are present, and the wrong client fails the build check before packaging.

### REL-03 · P0 · Flutter · C/M

- [ ] Resolve missing endpoint getters including `analyticsForecast` and `ownerDailySummary` in C. Inspect `mobile/lib/shared/constants/endpoints.dart` and the actual handlers. Either complete the gated feature or exclude its unfinished files from the candidate.
- [ ] Review asynchronous error handling warnings in announcements and Chit services. Check for the same issue across the diagnostics before changing any existing flow.
- [ ] Run analysis and tests with a writable Flutter SDK cache. Exercise enterprise and Play variants independently. Verify startup, sign-in, module selection and navigation on installed artifacts.

**Pass when** no analyzer errors remain, CI warning policy passes, each flavor's tests pass and unsupported screens stay inaccessible through deep links.

### REL-04 · P0 · Accounting and QA · M

`tests/chitAccountingSummary.test.ts` expects an explicit Chit summary variant in `app/(dashboard)/[module]/accounting/actions.ts`.

- [ ] Reproduce the failure. Trace the action, page, accounting client and underlying service. Determine whether the summary moved or the UI lost the required behavior.
- [ ] Seed a group with contributions, receivables, prize payouts and dividends. Compare the visible values and export with the approved ledger fixture.
- [ ] Restore missing behavior or update a stale assertion with equivalent behavioral coverage. Retain a regression test for ordinary lending accounts.

**Pass when** the Chit summary and ledger agree, other products are unaffected, and the failing test or its reviewed replacement passes.

### REL-05 · P0 for inclusion · Backend and QA · C

- [ ] Resolve the failed expected error in the untracked `tests/ilendproParity.test.ts` against the documented handling of unreadable protected fields. Review `lib/pii.ts` with the data owner.
- [ ] Define an explicit unavailable-data response for affected screens and exports. Verify with synthetic fixtures and keep protected values out of logs.
- [ ] Rerun the complete file. Its first failure prevented later assertions from establishing extension readiness.

**Pass when** the approved error contract is covered and every included extension passes its own tests.

## 4. GPS and field operations

### Current baseline

M has live, history, individual agent, collection, ping and idle-check endpoints under `app/api/v1/gps/`. Web includes trails and route progress. Flutter includes a map, geolocation checks and persistent offline batching. The observed defaults were a 20 metre distance filter, a 30 second upload interval and a 1,000 point FIFO queue. These describe the reviewed implementation, not proposed business limits.

### GPS-01 · P0 · Mobile and API · Tracking permission

- [ ] Reproduce the disabled-setting path in `mobile/lib/features/collection/collection_screen.dart` around lines 343–377. It starts the pinger even in the disabled branch.
- [ ] Define the approved policy for continuous tracking separately from a single collection proof. Check tenant entitlement, current role, assigned shift and device permission on start and resume.
- [ ] Enforce the same policy in `app/api/v1/gps/ping/route.ts` and review `app/api/gps/heartbeat/route.ts`. Stop acquisition on sign-out, disabled tracking, expired shift or account change.
- [ ] Specify treatment of queued points when access changes. Prevent an old queue from uploading under a different user or tenant.

**Pass when** disabled tracking creates no continuous location stream or accepted tracking records, including after resume and reconnect. Separately authorized collection proof still follows its configured policy.

### GPS-02 · P0 · Backend and privacy owner · Duty windows

- [ ] Review server duty stamping in the ping handler, heartbeat, `lib/gps/locationVerifier.ts` and `app/api/v1/gps/history/[id]/route.ts`. History lacked an explicit duty filter and collection pings were marked on duty.
- [ ] Establish a single approved policy for collection, visibility, retention and export. Resolve shift boundaries in tenant time, including overnight shifts and delayed uploads. Apply the same visibility to history, live views, trails, reports and playback.
- [ ] Verify the GPS purge job and actual scheduler results. Document exceptions and how existing records will be handled before any data change.

**Pass when** synthetic points before, at and after shift boundaries yield identical policy outcomes across all surfaces. No excluded coordinate appears in map data or exports.

### GPS-03 · P1 · Flutter · Reliable shifts and offline delivery

- [ ] Current pinger lifetime follows the collection screen. If shift tracking is approved, introduce an opt-in shift lifecycle independent of screen disposal. Respect OS restrictions, visible tracking indicators and user stop controls.
- [ ] Review `mobile/lib/core/gps/gps_pinger.dart` and `gps_service.dart`. Persist each pending batch until confirmed. Support retry-safe submission and explicit partial acknowledgement. Display stale status and queue overflow without exposing coordinates.
- [ ] Test foreground, background, lock, battery saver, denied permission, forced stop, reboot and reconnect on physical Android and iOS devices. Document unsupported states instead of promising uninterrupted tracking.

**Pass when** accepted points appear once, unsent points remain attributable to the correct shift, and unsupported background states display a clear interruption and recovery path.

### GPS-04 · P1 · Maps and operations · Playback and alerts

- [ ] Confirm whether a scheduler invokes idle-check. The audit found the endpoint but no invocation in the reviewed application or deployment files. Add an approved schedule only if missing. Avoid duplicate notifications.
- [ ] Validate the uncommitted route-map API, `lib/gps/mapAnalytics.ts`, `route_map_provider.dart`, `route_playback_bar.dart` and `ultra_fleet_map_view.dart` before connecting them to production.
- [ ] Implement shared date and agent filters, play/pause, timeline scrub, collection markers, stale data labels and visible gaps in recorded trails. Keep distance, route completion and stop duration server-derived.
- [ ] Configure idle, deviation, geofence entry/exit and missed-check-in alerts. Distinguish weak accuracy and missing signal from actual deviation. Include acknowledgement and escalation history.

**Pass when** a saved route fixture produces matching web and mobile markers, ordered playback, no fabricated segments over missing intervals and one alert per qualifying incident.

### GPS-05 · P2 · Product discovery

Evaluate vehicle-mounted hardware separately from the agent phone. Require a supported provider, device-to-vehicle assignment history, telemetry freshness, service outage handling and a pilot vehicle before advertising vehicle GPS. Evaluate SOS, travel expenses, battery reporting and route optimization as separately approved features.

## 5. Web and mobile parity backlog

The M inventory in `docs/parity/microlending-feature-parity.json` classified 15 groups as full, five partial, one system-only and one mobile-only. Revalidate those classifications per role. The inventory is not a project-wide completion percentage.

For every row record edition, app flavor, feature flag, role, branch, route, service, expected result, observed result and evidence. Use **matched**, **partial**, **missing**, **intentional difference** or **unverified**. Intentional differences require a named product decision. A screen hidden by distribution policy must remain hidden.

| Ticket | Lead | Work and acceptance evidence |
|---|---|---|
| PAR-01 · P1 | Dashboard | Compare every visible due, overdue, collected and portfolio total on the same frozen dataset and business date. Extend coverage beyond the three staff book totals. |
| PAR-02 · P1 | Flutter | Connect the authorized customer import screen in settings. Provide file selection, preview, row errors and retry. Verify successful rows are not duplicated. |
| PAR-03 · P1 | Admin | Match eligible module-request submission and history. Keep developer review separate. Verify approved, rejected and pending states after refresh. |
| PAR-04 · P1 | Reporting | Inventory each report, filter, timezone, export and sharing option. Compare ordered rows, totals and file contents, including empty results and pagination. |
| PAR-05 · P1 | Accounting | Add approved journal date and rejected-status filters to Flutter. Verify posting, reversal, statement totals and branch selection. |
| PAR-06 · P1 | Flutter and API | Trace Auto partners/tasks, Gold repledge and Nidhi operations from navigation through API to persisted outcome. Implement only approved role-specific actions. |
| PAR-07 · P1 | QA | Verify borrower login, payment status, receipts, notifications and staff separation in supported builds. Exercise expired sessions, interrupted uploads and deep links. |
| PAR-08 · P1 | Design and QA | Test all six locales, narrow screens, large text, dark mode, accessible controls, loading, retry and empty states. Check tooltip clipping and chart overflow. |

Primary entry points include `mobile/lib/core/router/app_router.dart`, `mobile/lib/data/services/`, `app/(dashboard)/[module]/` and `app/api/v1/`. Compare the same data snapshot before and after each write. A route registration alone is insufficient.

## 6. Product implementation tickets

### ML-01 · P1 · Micro Lending · Collections and lending teams · M/C

- [ ] Trace customer creation, KYC, approval, loan disbursement and schedule generation. Exercise daily and weekly plans, partial payment, preclosure, penalty and NPA scenarios against approved fixtures.
- [ ] Follow `app/api/v1/collection/run/` through open, sheet, collect, reconcile and close. Validate agent float, photo/QR proof, receipt, wallet movement, handover and accounting entry.
- [ ] Exercise `mobile/lib/data/local/offline_queue.dart` with dropped responses, repeated taps, offline collection followed by web payment and reassignment during sync. Surface conflicts for explicit resolution.
- [ ] Verify self-payment, payment notification and collection confirmation reference the same transaction. Check reversal and reprint behavior.

**Pass when** one accepted collection produces one receipt and intended postings. Replaying it adds nothing. Conflicts are visible. Closing totals match server records on both platforms.

### AF-01 · P1 · Auto Finance · Vehicle and finance teams · M

- [ ] Start with `lib/autofinance/`, the finance-partners and pending-tasks web pages, `vehicles_service.dart` and the Flutter vehicle screens. Identify which partner and task actions require a shared API.
- [ ] Validate vehicle onboarding, hire-purchase quote, payout split, dealer allocation, disbursement, overdue allocation and day closing. Add permitted partner and task operations to mobile with owner, due date and status.
- [ ] Verify registration, insurance, permit, hypothecation, expiry reminders and closure documentation. Determine missing capabilities with operations before adding new fields.
- [ ] Walk through authorized repossession, custody, expenses, sale proceeds, settlement and NOC. Preserve approval history and supporting documents.

**Pass when** the approved hire-purchase fixture reconciles to partner, customer and ledger balances. Mobile task updates are visible on web. A closed case cannot be settled a second time.

### GL-01 · P1 · Gold Finance · Pledge and custody teams · M

- [ ] Trace `lib/gold/`, `app/api/v1/gold/` and `mobile/lib/data/services/gold_service.dart`. Verify rate source, timestamp, purity, deductions, net weight, LTV, pledge receipt and valuation snapshot.
- [ ] Test interest, part payment, redemption and bank repledge. Review the existing repledge route and actual schema before applying any proposed migration. Expose approved mobile actions and server-supplied eligibility.
- [ ] Verify packet identity, vault/locker location, transfer, physical stock count, exception resolution and dual-control release. Add missing custody events with actor and timestamp.
- [ ] Exercise revaluation, overdue notices, auction approval, sale, expenses, loan adjustment and surplus settlement using finance-approved fixtures.

**Pass when** every packet has one current custody position, its history is traceable, and redemption or auction reconciles with the loan, repledge and accounting records. A blocked packet cannot be released.

### NI-01 · P0 before real financial execution · Nidhi · Nidhi backend and finance controls · N

- [ ] Review `lib/nidhi/execution/router.ts`, `app/nidhi/app/` and the current edition's engineering rules. Verify sandbox separation, branch binding, prerequisite evaluation and the financial execution setting. Do not toggle production execution during this exercise.
- [ ] Test member onboarding, KYC renewal, nominee, share issue/transfer/exit, maker-checker review and rejected applications. Compare like-for-like roles and database fixtures.
- [ ] Validate FD/RD opening, installment collection, accrual, correction, maturity, renewal, preclosure and payout. Reconcile principal, interest and journals at each event using policy snapshots.
- [ ] Exercise secured loan, repayment, cheque return, collection reversal, teller opening, cash transfers, discrepancy and day close. Follow NIDHI-23 where applicable. Missing original allocation evidence must route to reconciliation without estimated repayment changes.
- [ ] Compare compliance reports and financial statements with independently approved expected results. Obtain qualified financial and regulatory review for the intended deployment.

**Pass when** every financial event has approval, source reference and balanced postings as applicable. Repeated submissions do not create duplicate movements. Missing prerequisites keep execution disabled. Finance signs the end-of-day reconciliation.

### NI-02 · P1 · Nidhi mobile · Flutter and Nidhi API · N

The reviewed `mobile/lib/features/nidhi/nidhi_workspace_screen.dart` accesses members, deposits and schedules. The web workspace is broader.

- [ ] Agree a role matrix for teller, maker, checker, manager and administrative users. Identify desktop-only tasks explicitly.
- [ ] Add approved read views first, followed by eligible deposit requests, share operations, teller actions, approval queues and compliance views. Reuse server execution rules.
- [ ] Require visible pending, approved, rejected, posted, failed and reversed outcomes where applicable. Re-read authoritative status after interrupted submission.

**Pass when** each required role can complete its approved workflow in the intended build. Read-only users cannot trigger writes and the same person cannot approve their own controlled operation.

### CH-01 · P1 · Chit Funds · Chit and accounting teams · M

- [ ] Resolve REL-04. Trace `lib/chit/`, `lib/chits/`, the Foreman workspace and mobile Chit screens.
- [ ] Exercise group creation, member enrollment, contributions, auction/lottery, bidding cutoff, winner confirmation, dividend, payout and settlement. Test reconnect and concurrent finalization.
- [ ] Reconcile customer summary, group period report, foreman view, receipts and accounting totals. Verify offline contributions and finalization cannot duplicate postings.

**Pass when** each period has one valid outcome and all amounts reconcile to approved expected results across views.

### PF-01 · P1 · Property Finance · Collateral operations · M

- [ ] Trace property servicing and the property-release loan endpoint. Verify title and ownership documents, valuation versions, legal review, mortgage state, insurance reminders and custody.
- [ ] Test partial release, final release and attempted release with unresolved obligations. Require the server's eligibility decision and record document handover evidence.

**Pass when** released and retained collateral remain distinguishable and every release is linked to its authorization and loan state.

### PR-01 · P1 · Product Finance · Dealer operations · M

- [ ] Trace product servicing and the product-repossession endpoint. Validate dealer, serial number, invoice, down payment, disbursement and settlement.
- [ ] Verify warranty information, cancellation, return, recovery, resale proceeds and adjustments. Confirm the original transaction remains identifiable.

**Pass when** inventory, dealer settlement, customer obligation and ledger agree after normal completion and every supported exception.

## 7. Shared systems and optional enhancements

| Ticket | Implementation and acceptance |
|---|---|
| FIN-01 · P1 | Compare journal, cashbook, bank reconciliation, wallet, trial balance and financial statements against an approved synthetic book. Include reversals, date cutoffs, closed periods and multi-branch reporting. Require no unexplained difference. |
| PAY-01 · P1 | Use provider sandboxes for supported payment and mandate flows. Replay pending, failed, duplicated and delayed notifications. Verify one final financial outcome and an actionable unresolved-payment queue. |
| OPS-01 · P1 | Inventory scheduled reminders, penalties, NPA, balance recomputation, GPS purge, subscription and reporting jobs. Record last success, duration, retry and exception owner. Verify restart after an interrupted run. |
| ADM-01 · P1 | Check branch switching, staff assignment, approvals, subscription entitlements, billing, affiliate and package behavior in each build. Compare menus, requests, notifications and exports against the approved role matrix. |
| INT-01 · P1 | Verify KYC, document uploads, push notifications and receipt generation with test providers. Exercise timeout, retry and unavailable-provider states. Preserve a support reference without logging personal documents. |
| EXT-01 · P2 | Treat forecast, copilot, owner summary, action center, universal search, route split, KYC extensions, legal notice assistance and thermal printing as individual opt-in releases. Require a service contract, six locales, role checks, failure handling and a disable path for each. |

For forecasts and copilot responses, label estimates, show data freshness, validate against historical test sets and keep financial posting and customer communication under explicit human control.

## 8. Test execution and evidence

### Baseline from the audit

| Scope | Recorded result | Follow-up |
|---|---|---|
| C and M | 185/185 calculation cases on each | Re-run before and after each implementation change |
| C | Translation check passed. TypeScript failed. Dart reported 325 diagnostics including errors. | REL-02 and REL-03 |
| M | TypeScript passed using local dependencies. Dart reported 304 diagnostics and zero errors. | Repeat on a clean locked install |
| M | Focused Auto HP, Gold ornaments/valuation/servicing, GPS, geofence, vehicle/wallet, Chit settlement/customer summary, penalty and module balance checks passed | Extend to full workflows |
| M | Chit accounting summary failed | REL-04 |
| C | Nidhi journal passed. Untracked parity assertion failed. | REL-05 and NI-01 |
| Flutter | Runtime suite blocked by SDK cache lockfile permissions | Rerun in a writable build environment |

### Suggested commands

Run from the selected clean worktree. Use the project's pinned tools. Run each command separately and retain exit codes. Confirm edition-specific scripts exist before invoking them. Use an isolated test database for any database-dependent test.

```powershell
git rev-parse HEAD
git status --short
npm.cmd ci
npx.cmd --no-install prisma generate
npm.cmd run test:calc
npm.cmd run i18n:check
npx.cmd --no-install tsc --noEmit --incremental false
```

Focused M regression set from the repository root:

```powershell
$checks = @(
  'autoFinanceHp', 'goldOrnaments', 'goldValuation', 'goldServicing',
  'gpsTracking', 'geofence', 'vehiclesWalletNotifications',
  'chitSettlement', 'chitCustomerSummary', 'chitAccountingSummary',
  'penaltySettlement', 'accountingModuleBalances',
  'mobileParityRoutes', 'desktopMobileParity'
)
$failed = @()
foreach ($check in $checks) {
  npx.cmd --no-install tsx "tests/$check.test.ts"
  if ($LASTEXITCODE -ne 0) { $failed += $check }
}
if ($failed.Count) { throw ($failed -join ', ') }
```

From the mobile directory, run the applicable flavor checks. Confirm the Play test exists on the selected branch.

```powershell
flutter pub get
flutter analyze --no-fatal-infos
flutter test
flutter test --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart
```

Repeat the calculation suite from the repository root after implementation. Run the release build and edition-specific integration checks from that revision's CI workflow. A source assertion, passing typecheck or API count cannot replace a device or ledger test.

### Minimum acceptance scenarios

| Case | Setup and action | Required evidence |
|---|---|---|
| QA-01 | Two synthetic tenants, two branches, multiple modules, assigned and unassigned staff. Compare lists, totals and export fixtures. | Only authorized records appear, even for branch-scoped managers. |
| QA-02 | Submit a collection, interrupt the response and retry after reconnect. | One accepted receipt, one intended ledger outcome, correct agent float. |
| QA-03 | Post on web while an offline mobile collection is pending. | Deterministic resolution or visible review case with no silent overwrite. |
| QA-04 | Compare the same book at a tenant day boundary in web, Flutter and export. | Dates, amounts and counts match the approved server fixture. |
| QA-05 | Disable GPS during a shift, switch user and reconnect. | No continued acquisition or queue attribution to the next user. |
| QA-06 | Replay an overnight route with poor accuracy, missing points and an idle interval. | Correct visibility, marked gaps, matched totals and no duplicate alerts. |
| QA-07 | Attempt to release pledged collateral before and after authorized settlement. | Blocked first action, one recorded release after approval. |
| QA-08 | Reverse a Nidhi receipt with and without original allocation evidence. | Exact reversal or reconciliation exception without guessed entries. |
| QA-09 | Finalize a Chit period concurrently, then refresh reports. | One outcome, matching dividend and payout totals. |
| QA-10 | Restore an isolated backup and replay approved reconciliation checks. | Measured recovery time, recovery point and signed totals. |

## 9. Production rollout and recovery

- [ ] **Performance.** Agree expected concurrent agents, peak collection rate, GPS volume, report size and response-time objectives with operations. Test normal load, peak, burst and recovery using synthetic data. Record p95/p99 latency, errors, queue age, database utilization and financial discrepancies.
- [ ] **Reliability.** Assign on-call ownership. Monitor payment exceptions, duplicate attempts, reconciliation differences, stalled jobs, stale GPS, failed uploads and mobile crashes. Test that an alert reaches its owner in the approved test channel.
- [ ] **Recovery.** Agree recovery point and time objectives. Restore a backup into an isolated environment, compare row counts and ledger totals, and record actual elapsed time. Exercise rollback with the previous supported client.
- [ ] **Pilot.** Select an approved tenant and limited branch cohort. Enable only signed-off modules. Compare daily close, open exceptions and support incidents through a complete operational cycle before expanding.
- [ ] **Stop conditions.** Pause affected workflows on unexplained ledger variance, duplicate posting, scope mismatch, unauthorized tracking or failed recovery. Preserve evidence and reconcile in-flight transactions before resuming.
- [ ] **Rollback.** Disable the affected feature, revert compatible application artifacts and reconcile queued work. Avoid destructive schema rollback and deletion of posted financial records. Use approved corrective entries. Require fresh acceptance evidence before re-enabling.

### Release sign-off template

| Field | Record for each candidate |
|---|---|
| Edition and build | Commit, artifact ID, app flavor, schema and migration versions |
| Scope | Modules, tenant cohort, roles, enabled flags and intentional differences |
| Test record | Case ID, fixture, expected vs observed result, redacted proof, reviewer |
| Exceptions | Defect, impact, containment, owner and review date |
| Financial approval | Reconciliation report and finance approver |
| Operational approval | Monitoring, restore drill, rollback owner and support contact |
| Decision | Hold, limited pilot or expand, with approver and date |

**Completion rule.** Close a ticket only after its acceptance evidence is attached to the intended build. Keep blocked tests open. Remaining unknowns include live deployment state, device behavior, provider integrations, production reconciliation, recovery performance and independent regulatory assessment.
