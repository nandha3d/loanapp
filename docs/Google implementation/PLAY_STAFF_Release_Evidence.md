# Unified Play staff release evidence

**Decision on 28 November 2026 — NO-GO.** The checked-in policy grants no
module capabilities. The global API switch defaults off. No deployment,
protected signing, Play upload, review request or publication took place.

Branch `feature/play-unified-staff-release` starts at
`40cfc52a58e0af876aca4578c03579f601533253`, the verified tip of the local
baseline branch's tracked `upstream/merged-all-branches`. At the start, the
checked-out branch was 12 commits behind that tip. The named `origin` fork
pointed to the older ancestor `f174f4cfee551035268ebe19bfa76173f8ccd7fb`.
The calculation baseline on the selected tip passed 185/185.

## Inventory and capability decisions

The canonical module registry is `types/modules.ts`. Existing compatibility
flows use `lib/api/v1-auth.ts`, the mobile JWT entry points under
`app/api/v1/auth`, `lib/branch.ts`, `lib/loanPolicy.ts`,
`lib/subscription.ts` and the web NextAuth staff session. Roles are
`agent`, `admin`, `superadmin` and `developer`. Primary admin is a flag on
`admin`. The existing Flutter router contained a developer exception and
module paths for loans, vehicles, chits and gold reports. Property and
product finance previously used shared loan screens. The existing
`build-apk.yml` offered a `play_bundle` option and could fall back to debug
signing.

All listed Play reads are implementation candidates behind the empty
release ceiling. All writes, file downloads, exports and public flows remain
outside the candidate. Confirm licence, data use and contract obligations for
each row before granting access.

| Module | Existing repository surface | Candidate staff reads and evidence | Open parity and classification |
|---|---|---|---|
| Micro Lending | `/api/v1/loans`, `/api/v1/customers`, collections and reports; Flutter loan and collection screens | Scoped customer/loan summary, schedules, recorded payments. Synthetic SQL projection verified. | Due/overdue filters, official receipts, statement/report coverage, lawful servicing and recovery basis. |
| Auto Finance | `/api/v1/vehicles`, HP record and mobile vehicle screens | Contract, schedule, recorded payments, vehicle make and model. Synthetic SQL projection verified. | Full HP and vehicle review, statements, settlement, product classification and servicing basis. |
| Chit Funds | `/api/v1/chits`, subscriptions, auctions and dividend ledger; Flutter group and auction screens | Registered groups, members, dues, recorded auctions and available dividend/receipt data. Synthetic SQL scope verified. | Full member and statement validation, operator registration and group sanctions. Agent access stays excluded until reviewed. |
| Gold Loan | `/api/v1/gold/reports`, collateral fields on loans; Flutter gold reports | Pledge loan and schedule, net weight and stored valuation. Synthetic SQL projection verified. | Pledge issue/release and statements, eligible lender or pawnbroker basis, valuation and data evidence. |
| Property Loan | `PropertyCollateral`, generic loan and property release API | Mortgage type, stored market value, loan schedule and payments. Synthetic SQL projection verified. | Full secured loan records and statements, mortgage/lender basis, document handling. |
| Product Finance | `ProductFinanceItem`, generic loan and product repossession API | Product, brand, dealer, financed amount, schedule and payments. Synthetic SQL projection verified. | EMI balance and receipts, dealer roles, BNPL/lender/facilitator classification and reconciliation. |

Release-wide exclusions include borrower authentication and applications,
public recruitment or chit enrolment, SaaS signup and checkout, new
origination and disbursement, bureau and KYC, file export and download,
location, contact/media access, and offline money writes. Dashboard KPIs
and large detail ledgers still need parity work. Current detail lists are
bounded.

## Phase results

| Phase | Changes and verification | Remaining gaps and blockers |
|---|---|---|
| P0 Classification and identity | Verified source baseline, package in Gradle, and official policy sources. Recorded module and capability decisions as pending. | Written Indian legal/Play classification, operating model, contracts, licences/DLA, package ownership, organisation verification, and signing continuity. |
| P1 Registry and session | Generated six-module Dart registry from checked-in policy. Dedicated staff API, separate session format, password/TOTP, replay resistance and revocation. Unit and synthetic SQL tests passed. | Approved immutable grants, staged grant enablement, policy mismatch and revocation UAT. |
| P2 Routing and workspace | Separate Play router, organisation sign-in, workspace and branch selection, neutral unavailable state, restricted routes, profile and privacy. Six-locale checks and a 320 px dark-mode workspace switch at 1.6 text scale passed. | Verified single/multi-workspace device runs, stable preferences across process restart and full accessibility evidence. |
| P3 Six-module parity | Conservative read projections for every module. Synthetic MySQL verified tenant and branch boundaries and wrong loan module denial. Existing finance services and calculations retained. | Full reviewed vertical parity above, official receipt/report surfaces, functional acceptance per role, and approved operations only. |
| P4 Compliance controls | Additive verification records, same-tenant superadmin API, designated independent checker, revision checks, expiry and suspend. Synthetic SQL tested maker/checker denial and audit rows. | Evidence vault integration, admin console and notification workflow, migration signoff and explicitly reviewed tenant verification. |
| P5 Security, payments and privacy | Staff-only, memory-only sessions and views. Scoped negative tests. Existing public deletion path linked from app. All five public legal pages returned HTTP 200. | Test identity verification, request completion, all-session revocation and retention in staging. Confirm mail credential rotation, TLS configuration, SDK traffic and data controls. Approved offline writes require a separate reviewed implementation and idempotency evidence. |
| P6 Android | Source overlay removes sensitive permissions and disables cleartext. Signing fails closed and validates the upload certificate. Source XML and artifact verifier unit tests passed. | Final AAB manifest and permissions, SDK behavior, exported components, native libraries, supported devices and 16 KB confirmation. |
| P7 Deployment | Additive, default-off backend and rollback runbook. Prisma generated and validated the schema. Schema pushed only to a new isolated loopback MySQL database. | Staging restore rehearsal, reviewed production DDL, old/new-client canary, backups and operator signoff. |
| P8 QA | Existing CI tests and calculation suite passed locally. Added Play policy, MySQL, artifact verification and Flutter coverage. Existing Chit contract assertions passed after initializing an isolated Hive test fixture. | Full Flutter analysis stops on 150 issues in unchanged files. GitHub runner evidence, approved six-module UAT, device and upgrade coverage, and full web/non-Play staging regression are outstanding. |
| P9 Signed bundle | Protected manual AAB path, expected cert/version, final manifest, ABI/ZIP/ELF checks and checksum metadata. | Protected environment setup, key continuity, highest Console version, approved policy and signed bundle. |
| P10 Console and reviewer | Draft metadata, data inventory and reviewer flow below. | Console identity, actual listing assets/declarations, signed synthetic reviewer demo and valid classified scope. |
| P11 Pilot | Internal and closed-track steps recorded. | Play-signed test installs, real-device pilot evidence and pre-launch report. |
| P12 Launch and operations | Runbook includes restrictive controls, rollout and recovery. | Accepted Play review, pilot validation, deployed alerts, on-call ownership and release signoff. |

## Executed checks

| Check | Result |
|---|---|
| `npm run test:calc` | 185/185 on the selected baseline and after the changes. |
| `npm run test:ci`, `npm run typecheck`, targeted ESLint, and `npm run i18n:check` | Passed. |
| `npm run play:policy:check` and `npm run test:play-staff` | Generated policy matched. Five unit tests passed. |
| `npm run test:play-staff:db` on isolated loopback MySQL | Three integration tests passed. They cover staff sessions and MFA, verification and audit, and the six data projections and scoping. Prisma schema comparison found no difference. |
| `flutter test --no-pub` | 78 passed on the workflow's Flutter SDK. The two existing failures due to an uninitialized Hive test fixture were fixed without changing production code or assertions. |
| `flutter test --no-pub --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart` | Three tests passed. |
| Targeted `flutter analyze --no-pub` | Clean. Full-project analysis reported 150 issues and flagged none of the changed files. |
| `python tests/play_bundle_verifier_test.py` and workflow YAML parse | Four verifier tests passed and the workflow parsed. |
| `npm run play:policy:release` | Rejected as designed. Reviewed grants and approval evidence are missing. |
| Unauthenticated HTTPS GET of the five public legal pages | All returned HTTP 200. No production deletion request was sent. |

Windows package resolution completed before Flutter's plugin symlink step
reported a host limitation. Widget tests and analysis ran against the resolved
packages with `--no-pub`. Device and native build validation remains open.

## Data safety evidence to collect

| Data or integration | Candidate behavior seen in source | Required evidence |
|---|---|---|
| Staff identity and login | Organisation, username and password sent to fixed HTTPS API. TOTP is sent only when configured. Session token stays in memory and persists on server only as a hash. | Network observation, auth data flows, retention and revoked session cleanup. |
| Customer and financial records | Scoped read contracts can return customer name/reference, amounts and payment/schedule/collateral fields after reviewed access. | Record exact approved fields, collection and sharing by Google taxonomy, retention, rights, and scope results. |
| Government IDs and KYC | Candidate projections omit Aadhaar, PAN, KYC documents and phone numbers. | Verify final responses and traffic with synthetic negative fixtures. |
| Payment/repayment and SaaS purchase | No Play payment or purchase route. Existing recorded payments can be displayed if reviewed. | Confirm no transaction initiation or merchant traffic in the final package. |
| Location, photos, contacts and microphone | Candidate router and overlay exclude access. Native plugins from the shared source still require artifact and runtime audit. | Check every merged module and test all application paths with denied permissions and capture traffic. |
| Firebase/device IDs/diagnostics | Play entry point skips Firebase and push initialization and disables provider auto-init in the overlay. | Verify actual native SDK behavior, package inventory and outbound network destinations before declaring collection or sharing. |
| Public deletion request | The public page reports a tracked reference. No request was submitted against production during verification. | In staging, verify receipt, identity, authorised handling, session revocation, completion, retention exceptions and acknowledgement. |

## Submission draft

Proposed title after approval is **ZoloFund – Finance ERP**. Proposed
description is **Finance operations for staff at approved organisations**.
Use India distribution first. Choose the actual category and all financial
declarations. Include the developer and regulated partner roles where
required. Only include modules and operations present in the verified bundle.
Prepare a 512 px square icon, 1024 × 500 feature graphic, approved phone
screenshots and exact release notes after the signed candidate exists.

App access instructions should provide the synthetic organisation identifier
and assigned staff credentials, then cover selecting each approved branch
and module, opening sample records and testing a restricted role. Include
Profile → Privacy → Request account deletion. Use approved reviewer
credentials in Play Console only. Record policy case numbers and responses
when available. Review links, ads, target audience, content rating, permissions
and Data safety with the release owner.

## Mandatory gate owners

- **G0** Product/legal. Signed classification and documented capability decisions are outstanding.
- **G1** Account owner/DevOps. Organisation, package and signing continuity are outstanding.
- **G2** Security/privacy. A historical deployment mail credential and SMTP
  certificate-validation setting require operational verification and remediation.
  Do not copy the credential into evidence. SDK traffic, data handling and
  staged authorization evidence are outstanding.
- **G3** QA. Approved module parity, financial/offline scope validation and old-client staging regression are outstanding.
- **G4** DevOps. Signed AAB, final audit, device/16 KB evidence and package checksum are outstanding.
- **G5** Product/compliance. Accurate Console declaration and reviewer verification are outstanding.
- **G6** Release owner. Pilot, accepted review, operational readiness and publication signoff are outstanding.

References verified during preparation include the
[Play financial services policy](https://support.google.com/googleplay/android-developer/answer/9876821),
[India personal-loan requirements](https://support.google.com/googleplay/android-developer/answer/16604194),
[RBI Digital Lending Directions](https://www.rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12848),
[Play payment policy](https://support.google.com/googleplay/android-developer/answer/9858738),
[account deletion rules](https://support.google.com/googleplay/android-developer/answer/13327111),
[target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
and [Android 16 KB compatibility guidance](https://developer.android.com/guide/practices/page-sizes).
