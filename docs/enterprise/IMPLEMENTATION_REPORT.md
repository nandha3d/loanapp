# Enterprise implementation review

Review only. Base merged-all-branches at 296bc110f703911ed2f538ee4385fdbf56eb94df. Implementation 35a8eb3b, cde85ba4 and 106c55ff with final fixture isolation f64c5300 on feature/enterprise-non-nidhi. Clean worktree at creation, isolated dependencies and generated client. No changes imported from the separate working copy. Nidhi excluded. No deployment, signing, merge or release approval.

## Scope and evidence

| Tickets | Implemented or exercised | Remaining acceptance |
| --- | --- | --- |
| REL-01–03, REL-05 | Deployment branch guard, CI checks and calculation artifact, SDK alignment, service error handling and isolated builds. Removed the SMTP override. | Hosted CI, clean signed builds, installed navigation and review of optional features already on the base. Separate Chit debug preview available. Firebase registration is pending. |
| REL-04, CH-01 | Shared summary regression for lending and Chits, server date metrics, disabled-module checks, cancelled contribution protection, lifecycle tests including arrears and net payout. | Compare visible ledger and exports to an approved book. Exercise reconnect and concurrent finalization. |
| GPS-01–04 | Short server permission leases, tenant-local overnight windows, owner-bound durable queue, retry acknowledgements, duty-filtered history, reports and maps, configurable gaps and identity-based idle suppression. Stale and paused queue states are visible. Concurrent tests verify one persisted retry and one alert. | Privacy approval, physical device matrix, alert delivery and scheduler evidence. GPS-05 remains discovery. |
| PAR-01–05 | Extended dashboard checks, import navigation and failed-row retry, requester history and submission, server journal filters. Mobile opt-ins default off. | Full business-day and ordered export comparison, individual row retries on devices, postings, statements and reversal comparison. |
| PAR-06–08, ADM-01, INT-01 | Staff and Play separation, translation validation, API role, branch, tenant and selected subscription checks. | Approved action matrix, borrower deep links, upload interruption, provider tests and device accessibility across locales. |
| ML-01, AF-01, GL-01 | Versioned offline payment replay, customer enrollment, origination, loss classification, vehicle partner creation, shared follow-ups and independent bank return controls. | Exercise offline recovery and physical custody on devices. Review auction, partner archiving, hire-purchase disposal and dealer reconciliation. |
| PF-01, PR-01 | Transactional collateral controls and audit. Open loans reject release. Two simultaneous releases produce one transition. Recovery reason persists. | Review closure as the authoritative eligibility signal, partial release, handover documents, warranty, resale and dealer ledger exceptions. |
| FIN-01, PAY-01, OPS-01, EXT-01 | Independent branch cash approval, reminder replay, NACH reservation and signed settlement checks, corrected trial expiry workflow command. Existing GPS purge schedule retained. | Finance-approved reconciliation, provider sandbox, monitored jobs and restart drills, recovery and load tests, separate opt-in approval for each extension. |

## Reproduction

Node 26.13.1, npm 11.20.0, Prisma 5.22.0, Flutter stable 3.50.0, Dart 3.14.0. Hosted verification targets Node 22. Lockfiles unchanged.

- package-lock.json SHA256 CF19AC5643F6DD880F1F8AF62E300A68D2BD9A7AD86C52B743BF9D8953FE82E3
- mobile/pubspec.lock SHA256 0967A0C9B3263BAC270DF65AAAAD2BA173E4B2E55D15A807D88DC24C28477D47
- Local Android debug APK SHA256 E211C488E75577129A360645C48EAE4C82DF0D39D29045C85A3C7B2541584B0B

1. Run npm ci and npx prisma generate. Run npm run test:calc (185/185 before and after), typecheck, i18n:check, test:enterprise, test:ci and play:policy:check with npm run. All passed. Three changed workflow YAML files parsed locally.
2. Run npm run build separately from database tests. Production build passed. A parallel rerun hit a Windows Prisma DLL lock. Final Next build and postbuild passed using the generated client, 277 pages.
3. Point DATABASE_URL and TEST_DATABASE_URL only at a fresh disposable MySQL database named zolofund_play_staff_test. Use prisma db push for this synthetic schema only, then run `npm run test:enterprise:db` with `ENTERPRISE_STRICT=1`. The final run logged 123 passes, zero known gaps, zero skips and zero failures. Provider calls used test doubles. Four Play staff tests and module request checks passed separately within the command. See [defect register](DEFECT_REGISTER.md). No production data or external payment execution.
4. In mobile run flutter analyze --no-fatal-infos (362 info diagnostics), flutter test (95 passed), flutter test --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart (4 passed) and flutter build apk --debug. Android plugins report legacy Kotlin warnings. No device, iOS or signed release qualification.

## Release gate

Keep the branch unmerged until explicit approval. Rotate the previously exposed mail credential and verify server-managed settings. Review open defects and agree on privacy, role and finance fixtures. Rehearse backup and restore, apply 20261224120000_product_repossession_reason and 20261224143000_auto_follow_ups before deploying the API, then validate in staging. No production migration was run. The synthetic run does not establish deployed migration state.

For a pilot, enable mobile_customer_import, mobile_module_requests or mobile_journal_filters individually with tenant setting 1. Revert to 0 to hide each entry. Validate GPS windows and trail gap settings before rollout. Compare web and mobile totals and monitor failed uploads and duplicate receipts. Stop on discrepancies. Preserve posted history, disable affected opt-ins and restore the approved app revision while retaining the nullable column, follow-ups and audit records. Never roll back to a build that bypasses privacy or release controls.

## Additional pilot settings

Each tenant setting defaults off. Set the value to `1` only after review. Validate outstanding approvals and reconcile queued work before rollback.

| Setting | Effect |
| --- | --- |
| branch_cash_requires_approval | Independent branch cash review outside hire purchase and agent payouts |
| npa_write_off_enabled | Independent classification of eligible losses for NPA administrators |
| customer_unique_identity | Serialized v1 identity check within tenant and module |
| gold_bank_custody | Bank custody and independent return evidence. Keep enabled while any packet remains with a bank. |
| mobile_auto_office | Staff vehicle partners and branch follow-ups with day-close and revision checks |

The two additive migrations were exercised only on disposable MySQL. Review deployment order and existing data in staging. See the [regression register](DEFECT_REGISTER.md) for boundaries of the automated results.

## Mobile and pricing follow-up, 24 December 2026

Lending combines Micro Lending, Auto Finance and Gold Loan. Chit uses a separate Android package. See [Android setup](../../mobile/android/app/CHIT_BUILD.md). The local Chit preview excludes Firebase. Verify Google sign-in and notifications with the registered client.

- Check the at-risk list against loan balances, including two loans for one customer. Confirm cadence filters, authenticated photos, location permission fallback and recentering on a device.
- Exercise back navigation through each dashboard to the portal. Verify Gold settings, ornaments and reports. Check dealer and broker renames with a stale edit. Vehicle seizure and release run in the Lending app. NACH review is read-only.
- Apply the Chit catalog migration before testing paid upgrades. Confirm free registration, selected plan and cycle at web checkout, provider callback and entitlement changes. Check existing mixed workspaces retain their catalog. Review default rates in developer pricing before publication.

Local checks include TypeScript, production web compilation, local CI, 185 calculation cases, 98 Flutter tests and two debug APK signature and package checks. Migration rehearsal used synthetic MySQL data with a repeated catalog seed and a separate restore database. Production and device checks remain outstanding.

## Native Auto Finance and Gold Loan workflows

Use the Lending app with the matching server revision. The debug APK defaults to the Android emulator host at 10.0.2.2 port 3000. For device testing build with --dart-define=API_BASE_URL pointing to the approved test server's /api/v1. No new schema migration is required by these changes.

| Path | Device acceptance |
| --- | --- |
| Auto Finance → Vehicles → Vehicle recovery | Link a loan for the same customer. Test repo flag, seizure, release with zero and nonzero charges, stale sessions, history, and the updated vehicle and loan. Check RC and insurance uploads. Existing external file links are excluded from authenticated previews. |
| Auto Finance → New loan → Customer → Hire purchase | Check dates, charges, both interest methods, payout split, photos, partners and guarantor warnings. Verify that the review matches the funded loan and that Back preserves terms. The generic loan option remains available. |
| Auto Finance → Loan → Hire purchase | Compare split instalments and totals. Check guarantors, photos and all four printable documents. Bulk payment launches the website and requires an authenticated browser session. |
| Auto Finance → Vehicles → Office | Under mobile_auto_office verify contact fields, commissions, active status and soft deletion. Check a stale revision cannot overwrite a newer edit. |
| Gold Loan → Settings, New loan, Reports | Verify Gold and Silver master entries, tenant rates, fee options, storage details, multi-ornament weights and valuation. Compare the report against the selected branch. |
| Gold Loan → Loan → Servicing | Check pledge PDF, bank terms, maker restrictions, takeover confirmation, part payments, redemption and the updated loan after closing the sheet. |

Mobile checkout and bulk HP payment use the website. Calls, messages, navigation and the Android print or share dialog use their usual device handlers. No deployment or provider transaction was performed.

Web build and local CI passed, including 185 calculation tests. The strict MySQL suite passed 125 tests. Flutter passed 104 tests and analysis with 478 informational diagnostics. The Lending debug APK passed package and signature checks. Android plugins still warn about future Kotlin compatibility. The debug build defaults to the emulator host at http://10.0.2.2:3000/api/v1. Physical device testing needs a reachable test API. Device, printer, browser payment and release signing checks remain open.
