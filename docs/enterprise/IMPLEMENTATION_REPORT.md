# Enterprise implementation review

Review only. Base merged-all-branches at 296bc110f703911ed2f538ee4385fdbf56eb94df. Implementation 35a8eb3b71875dcd0322013a3c2f9915d2668d94 on feature/enterprise-non-nidhi. Clean worktree at creation, isolated dependencies and generated client. No changes imported from the separate working copy. Nidhi excluded. No deployment, signing, merge or release approval.

## Scope and evidence

| Tickets | Implemented or exercised | Remaining acceptance |
| --- | --- | --- |
| REL-01–03, REL-05 | Deployment branch guard, CI checks and calculation artifact, SDK alignment, service error handling and isolated builds. Removed the SMTP override. | Hosted CI, clean signed builds, installed navigation and review of optional features already on the base. No alternate edition build. |
| REL-04, CH-01 | Shared summary regression for lending and Chits, server date metrics, disabled-module checks, cancelled contribution protection, lifecycle tests including arrears and net payout. | Compare visible ledger and exports to an approved book. Exercise reconnect and concurrent finalization. |
| GPS-01–04 | Short server permission leases, tenant-local overnight windows, owner-bound durable queue, retry acknowledgements, duty-filtered history, reports and maps, configurable gaps and identity-based idle suppression. Concurrent tests verify one persisted retry and one alert. | Privacy approval, physical device matrix, visible stale and overflow states, alert delivery and scheduler evidence. GPS-05 remains discovery. |
| PAR-01–05 | Extended dashboard checks, import navigation and failed-row retry, requester history and submission, server journal filters. Mobile opt-ins default off. | Full business-day and ordered export comparison, individual row retries on devices, postings, statements and reversal comparison. |
| PAR-06–08, ADM-01, INT-01 | Staff and Play separation, translation validation, API role, branch, tenant and selected subscription checks. | Approved action matrix, borrower deep links, upload interruption, provider tests and device accessibility across locales. |
| ML-01, AF-01, GL-01 | Synthetic customer, origination, payment replay, risk, vehicle, pledge and report cases. | Resolve offline payment conflicts, partner and task mobile workflows, custody and repledge approval, auction and dealer reconciliation. |
| PF-01, PR-01 | Transactional collateral controls and audit. Open loans reject release. Two simultaneous releases produce one transition. Recovery reason persists. | Review closure as the authoritative eligibility signal, partial release, handover documents, warranty, resale and dealer ledger exceptions. |
| FIN-01, PAY-01, OPS-01, EXT-01 | Synthetic money movement and payment checks, corrected trial expiry workflow command. Existing GPS purge schedule retained. | Finance-approved reconciliation, provider sandbox, monitored jobs and restart drills, recovery and load tests, separate opt-in approval for each extension. |

## Reproduction

Node 26.13.1, npm 11.20.0, Prisma 5.22.0, Flutter stable 3.50.0, Dart 3.14.0. Hosted verification targets Node 22. Lockfiles unchanged.

- package-lock.json SHA256 CF19AC5643F6DD880F1F8AF62E300A68D2BD9A7AD86C52B743BF9D8953FE82E3
- mobile/pubspec.lock SHA256 0967A0C9B3263BAC270DF65AAAAD2BA173E4B2E55D15A807D88DC24C28477D47
- Local Android debug APK SHA256 C61B9094935D60B73E96B18CD9318469705B2CDE5F465045A9EB22337FDB42D3

1. Run npm ci and npx prisma generate. Run npm run test:calc (185/185 before and after), typecheck, i18n:check, test:enterprise, test:ci and play:policy:check with npm run. All passed. Three changed workflow YAML files parsed locally.
2. Run npm run build separately from database tests. Production build passed. A parallel rerun hit a Windows Prisma DLL lock. Final Next build and postbuild passed using the generated client, 275 pages.
3. Point DATABASE_URL and TEST_DATABASE_URL only at a fresh disposable MySQL database named zolofund_play_staff_test. Use prisma db push for this synthetic schema only, then npm run test:enterprise:db. Business harness logged 108 passes, 7 known gaps, 4 skips and zero unexpected failures. Four Play staff tests and module request checks passed separately within the command. See [defect register](DEFECT_REGISTER.md). No production data or external payment execution.
4. In mobile run flutter analyze --no-fatal-infos (356 info diagnostics), flutter test (92 passed), flutter test --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart (4 passed) and flutter build apk --debug. Android plugins report legacy Kotlin warnings. No device, iOS or signed release qualification.

## Release gate

Keep the branch unmerged until explicit approval. Rotate the previously exposed mail credential and verify server-managed settings. Review open defects and agree on privacy, role and finance fixtures. Rehearse backup and restore, apply 20261224120000_product_repossession_reason before deploying the API, then validate in staging. No production migration was run. The synthetic run does not establish deployed migration state.

For a pilot, enable mobile_customer_import, mobile_module_requests or mobile_journal_filters individually with tenant setting 1. Revert to 0 to hide each entry. Validate GPS windows and trail gap settings before rollout. Compare web and mobile totals and monitor failed uploads and duplicate receipts. Stop on discrepancies. Preserve posted history, disable affected opt-ins and restore the approved app revision while retaining the nullable column and audit records. Never roll back to a build that bypasses privacy or release controls.
