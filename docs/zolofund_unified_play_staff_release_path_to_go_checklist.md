# ZoloFund Unified Play Staff Release — Path to GO Checklist

> **Current Status:** `NO-GO` (Baseline: 28 November 2026)  
> **Target Branch / Baseline:** `feature/play-unified-staff-release` → `merged-all-branches` (`40cfc52a58e0af876aca4578c03579f601533253`)  
> **Target Package:** `com.zolofund.app`  
> **Developer Entity:** Animazon (Sole Proprietorship of Nandhakumar Ganesan · Udyam `UDYAM-TN-07-0135439`)  
> **Target Distribution:** Google Play Store — India (Initial Launch)

This document defines every mandatory deliverable required to transition the unified staff Play build (`PLAY_RELEASE=true`) from **NO-GO** to **GO**. Do not upload an AAB, submit a Play review request, or enable `PLAY_STAFF_ENABLED` in production until all seven gates (**G0–G6**) are signed off with linked evidence.

---

## Executive Rule: Do Not Reuse Legacy v1 Declarations

The existing `PLAY_STORE_SUBMISSION.md` reflects the legacy v1 micro-lending build (which declared GPS location, camera/KYC uploads, voice entry, offline writes, and Digio/bureau sharing). The unified staff profile **excludes** all of those features. Every Play Console answer, store screenshot, permission form, and Data Safety entry must be generated strictly from the final signed unified staff AAB.

---

## Gate G0 — Legal Classification, Scope & Capability Policy

**Owner:** Product / Legal  
**Objective:** Lock the exact launch scope, establish lawful Indian/Play classification, and replace the empty capability grant matrix with an approved, versioned policy.

### 0.1 Legal & Regulatory Signoff
- [ ] Complete written Indian legal and Google Play financial-services classification for the B2B staff-only operating model (referencing Google Play Financial Services Policy, India personal-loan requirements, and RBI Digital Lending Directions).
- [ ] Document developer vs. regulated partner/tenant responsibilities, customer contracts, and licence/DLA verification requirements.
- [ ] Confirm and freeze the release-wide exclusions for v1:
  - No borrower authentication or loan applications
  - No public recruitment or chit enrolment
  - No SaaS signup, billing, or checkout
  - No new loan origination or disbursement
  - No credit bureau or KYC checks
  - No file exports or downloads
  - No location, contacts, camera/media, or microphone access
  - No offline money writes

### 0.2 Six-Module Launch Scope Decision
For each module in `types/modules.ts`, record an explicit **Include in v1** or **Defer** decision and close open parity/legal items for every included module:

| Module | Launch Decision | Mandatory Legal & Parity Prerequisites Before Granting Access | Status |
|---|---|---|---|
| **Micro Lending** | `[ ] Include  [ ] Defer` | Lawful servicing/recovery basis; due/overdue filters, official receipts, and statement/report parity. | `[ ]` |
| **Auto Finance** | `[ ] Include  [ ] Defer` | Product classification and servicing basis; full HP/vehicle review, statements, and settlement parity. | `[ ]` |
| **Chit Funds** | `[ ] Include  [ ] Defer` | Operator registration and group sanctions; member/statement validation. Keep **agent** role excluded unless explicitly cleared. | `[ ]` |
| **Gold Loan** | `[ ] Include  [ ] Defer` | Eligible lender/pawnbroker basis; valuation/data evidence; pledge issue/release and statement parity. | `[ ]` |
| **Property Loan** | `[ ] Include  [ ] Defer` | Mortgage/lender basis; document handling rules; full secured loan records and statements. | `[ ]` |
| **Product Finance** | `[ ] Include  [ ] Defer` | BNPL/lender/facilitator classification; dealer roles; EMI balance, receipts, and reconciliation. | `[ ]` |

### 0.3 Capability Policy Activation
- [ ] Update the versioned capability policy file with only the approved read-only grants and record formal product, legal, security, QA, and release-owner approval references.
- [ ] Regenerate the Dart module registry from the updated policy:
  ```bash
  npm run play:policy
  ```
- [ ] Verify policy consistency and release gate enforcement (must now **pass** with zero errors):
  ```bash
  npm run play:policy:check
  npm run play:policy:release
  ```

---

## Gate G1 — Play Console Organization, Package & Signing Continuity

**Owner:** Account Owner / DevOps  
**Objective:** Satisfy Google Play's Organization account mandate for financial apps and lock down release signing.

### 1.1 Play Console Organization & Ownership
- [ ] Create and verify a Google Play Console **Organization** developer account named exactly **Animazon** (personal accounts are ineligible for financial-services apps).
- [ ] Request and complete **D-U-N-S** number verification for Animazon (plan for up to 30 days lead time).
- [ ] Verify domain contact email (`support@zolofunds.com`) and website (`https://zolofunds.com`).
- [ ] Confirm ownership of application ID `com.zolofund.app` and verify the highest existing `versionCode` across all Play tracks (Internal, Closed, Open, Production).
- [ ] Enrol `com.zolofund.app` in **Play App Signing** and confirm upload certificate continuity (no debug-signing fallback permitted).

### 1.2 Protected CI Environment (`google-play`)
- [ ] Create/configure the GitHub Actions protected environment `google-play` with mandatory human reviewers and trusted-ref deployment rules (`merged-all-branches` only).
- [ ] Populate required environment variables and secrets in `google-play` (never commit keys or secrets to git or logs):
  - [ ] `PLAY_SIGNOFF_EVIDENCE`
  - [ ] `PLAY_UPLOAD_CERT_SHA256`
  - [ ] `LAST_PLAY_VERSION_CODE`
  - [ ] `BUNDLETOOL_SHA256`
  - [ ] `ANDROID_KEYSTORE_*` and `ANDROID_KEY_*` (all four existing signing credentials)

---

## Gate G2 — Security Hygiene, Privacy & Data Safety Audit

**Owner:** Security / Privacy  
**Objective:** Close known credential/transport exposures, verify privacy/deletion workflows end-to-end, and prove zero unauthorized SDK traffic.

### 2.1 Credential & Transport Remediation
- [ ] Rotate the `noreply@zolofunds.com` mailbox password (historically exposed in git history) and update `SMTP_PASS` on the VPS. *(Do not paste credentials into any evidence log or ticket.)*
- [ ] Audit and remediate SMTP TLS / certificate-validation settings on deployment hosts.
- [ ] Confirm production TLS configuration on all fixed HTTPS endpoints used by the Play staff client.

### 2.2 Public Legal Pages & Account Deletion End-to-End Test (Staging)
- [ ] Review all five public pages (`privacy`, `security`, `terms`, `refund`, `delete-account`) to ensure they accurately describe the unified staff Play build (not legacy v1).
- [ ] Execute a complete staging test of the staff deletion flow from **Profile → Privacy → Request account deletion** and directly via `https://zolofunds.com/delete-account`:
  - [ ] Tracked reference generated and logged
  - [ ] Identity verification completed
  - [ ] Authorized operator handling confirmed
  - [ ] **All active Play and legacy sessions revoked**
  - [ ] Eligible personal data deleted; mandatory statutory/financial retention exceptions applied accurately
  - [ ] Confirmation/acknowledgement sent to requester
- [ ] Configure scheduled DB maintenance to purge expired Play session rows per the approved retention policy.

### 2.3 Compliance Controls & Evidence Vault
- [ ] Integrate controlled evidence storage (opaque references) for `/api/admin/play-staff-verification/{module}`.
- [ ] Finalize the admin verification workflow and notification process for maker/checker approvals, future expiry enforcement, and tenant/module suspension.

### 2.4 Runtime SDK, Permission & Network Traffic Audit
- [ ] Capture live outbound network traffic from the signed candidate AAB on a test device:
  - [ ] Confirm staff credentials/TOTP go only to the fixed HTTPS API and session tokens remain memory-only on device (server stores hash only).
  - [ ] Confirm zero Aadhaar, PAN, KYC document, or customer phone number fields leak in API responses (run synthetic negative fixtures).
  - [ ] Confirm zero payment initiation, checkout, or merchant/bureau traffic occurs.
  - [ ] Confirm Firebase/push initialization and auto-init providers remain completely disabled and emit no unexpected device IDs or diagnostics.
  - [ ] Confirm denied runtime permissions (location, photos, contacts, microphone, camera) cause zero crashes or degraded navigation.

---

## Gate G3 — Backend Staging, QA & Six-Module Parity

**Owner:** QA / Backend Engineering / DBA  
**Objective:** Rehearse safe database rollout, validate all approved modules on real devices, and confirm zero regression to existing web and non-Play clients.

### 3.1 Database & Backend Staging Rollout
- [ ] Review the additive migration `20261128101500_add_play_staff_access` (two empty tables, no backfill) with the DBA and compare generated DDL against the migration file.
- [ ] Rehearse a full staging database backup and restore.
- [ ] Apply the reviewed migration to staging and document the DBA-approved production procedure (do **not** run destructive Prisma migration reconciliation against production's schema-push history).
- [ ] Deploy backend to staging with `PLAY_STAFF_ENABLED` unset/off; verify health checks and run full regression for existing web and non-Play mobile apps using synthetic accounts.
- [ ] Deploy the matching approved capability policy to staging backend and enable `PLAY_STAFF_ENABLED=true` on staging only.
- [ ] Enable AppSetting `play_staff_enabled=true` only for verified synthetic staging tenants and assign `PLAY_STAFF_REVIEWER_IDS` (active superadmins within the tenant).

### 3.2 Automated CI & Static Analysis Verification
- [ ] Run and archive GitHub Actions runner results for all required checks:
  - [ ] `npm run test:calc` (must maintain 185/185)
  - [ ] `npm run test:ci`
  - [ ] `npm run typecheck`
  - [ ] `npm run i18n:check`
  - [ ] `npm run play:policy:check` & `npm run play:policy:release`
  - [ ] `npm run test:play-staff` & `npm run test:play-staff:db`
  - [ ] `flutter test --no-pub`
  - [ ] `flutter test --no-pub --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart`
  - [ ] `python tests/play_bundle_verifier_test.py`
- [ ] Resolve or formally triage and document signoff for the 150 pre-existing `flutter analyze` issues in unchanged files so CI quality gates are unambiguous.

### 3.3 Functional UAT, Workspace & Accessibility Verification
- [ ] Execute internal staging smoke testing on a clean emulator before release signing:
  ```bash
  flutter run \
    --dart-define=PLAY_STAFF_INTERNAL=true \
    --dart-define=PLAY_STAFF_STAGING_API=https://your-staging-host/api/v1/play
  ```
- [ ] Complete role-based UAT (`agent`, `admin`, primary `admin`, `superadmin`, restricted roles) across every approved module:
  - [ ] Single-workspace and multi-workspace switching
  - [ ] Branch scoping and cross-tenant/wrong-module denial
  - [ ] Policy mismatch handling, session revocation, and neutral unavailable states
  - [ ] Preference stability across full app process restarts
  - [ ] Dashboard KPIs and bounded detail ledger parity
  - [ ] Six-locale UI verification (English, Tamil, Hindi, Telugu, Kannada, Malayalam) and accessibility audit (320 px viewport, dark mode, 1.6x text scaling, TalkBack/contrast)

---

## Gate G4 — Release-Signed AAB Build & 16 KB Device Verification

**Owner:** DevOps / Mobile Engineering  
**Objective:** Produce an immutable, verified release AAB and prove Android 15+ / 16 KB page-size compatibility.

### 4.1 Protected Signed Build
- [ ] Merge approved changes cleanly into `merged-all-branches`.
- [ ] Trigger GitHub Actions workflow **Build Android APK** on `merged-all-branches` with:
  - `play_bundle = true`
  - `play_version_code` strictly higher than `LAST_PLAY_VERSION_CODE`
- [ ] Archive build outputs from the protected job:
  - [ ] Signed `app-release.aab`
  - [ ] Artifact SHA-256 checksum
  - [ ] Final merged `AndroidManifest.xml`
  - [ ] Bundle verifier & ABI/ZIP/ELF validation report

### 4.2 Artifact Inspection & Device Matrix Testing
- [ ] Verify the uploaded AAB SHA-256 hash matches the CI-archived artifact checksum.
- [ ] Audit the final merged manifest and binary:
  - [ ] Zero sensitive permissions (`ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`, `CAMERA`, `RECORD_AUDIO`, `READ_MEDIA_IMAGES`, contacts, SMS, call logs)
  - [ ] `usesCleartextTraffic` disabled
  - [ ] Exported components minimized and intentional
  - [ ] Full inventory of bundled native `.so` libraries and third-party SDKs recorded
- [ ] Confirm **16 KB memory page-size compatibility** (ELF alignment verified via bundle verifier + runtime verification on a real 16 KB Android device/emulator).
- [ ] Test **clean install** and **upgrade install** from the previous release across supported Android API levels and target API requirements.

---

## Gate G5 — Play Console Declarations, Store Assets & Reviewer Readiness

**Owner:** Product / Compliance  
**Objective:** Ensure every Play Console metadata field, declaration, and reviewer path matches the signed unified AAB 1:1.

### 5.1 Store Listing Assets (Generated Strictly from Signed AAB + Synthetic Data)
- [ ] App title (≤30 chars): **ZoloFund – Finance ERP**
- [ ] Short description (≤80 chars): **Finance operations for staff at approved organisations**
- [ ] Full description: Lists **only** approved v1 modules and read-only staff operations; explicitly states B2B staff-only use (no consumer loans).
- [ ] High-res icon: `512 × 512 px` PNG
- [ ] Feature graphic: `1024 × 500 px`
- [ ] Phone screenshots (`1080 × 1920+`, minimum 4): Organisation sign-in, workspace/branch selector, approved module read view, Profile/Privacy screen (no borrower screens, pricing, or excluded modules).
- [ ] Exact release notes matching the verified bundle.

### 5.2 Mandatory Play Console Declarations
- [ ] **App Content → Privacy Policy:** `https://zolofunds.com/privacy`
- [ ] **App Content → Ads:** No
- [ ] **App Content → Target Audience:** 18 and over only
- [ ] **App Content → Content Rating (IARC):** Completed accurately (expected Everyone / 3+)
- [ ] **App Content → News / Government / Health:** No
- [ ] **App Content → Financial Features Declaration:**
  - [ ] Declared accurately (not "Personal loans" if strictly B2B staff servicing; include exact developer & regulated partner/tenant roles per G0 legal signoff)
  - [ ] Supporting documents ready on demand (Udyam certificate `UDYAM-TN-07-0135439`, address proof, `https://zolofunds.com/terms`)
- [ ] **App Content → Data Safety:** Completed strictly from the G2 runtime audit of the unified AAB:
  - [ ] Encryption in transit: Yes
  - [ ] Deletion URL: `https://zolofunds.com/delete-account`
  - [ ] Exact collected/shared data types matching actual verified payloads (remove all legacy v1 location/photo/KYC/bureau/push entries unless verified present)
- [ ] **Permissions Declarations:** Confirmed consistent with the merged AAB manifest.

### 5.3 Reviewer Demo Tenant & App Access Instructions
- [ ] Provision an isolated **synthetic** demo tenant (completely separate from production data and accounts).
- [ ] Create disposable staff accounts covering every approved workspace, branch, and role, plus one restricted-role account to prove access boundaries.
- [ ] Configure the approved test-only MFA arrangement for reviewer accounts while leaving production MFA enforcement untouched.
- [ ] Enter clear step-by-step **App Access** instructions in Play Console:
  1. Synthetic organisation identifier and reviewer login credentials
  2. Switching workspaces and branches
  3. Opening sample records in each approved module
  4. Verifying a restricted-role account
  5. Navigating to **Profile → Privacy → Request account deletion**
- [ ] Dry-run the exact reviewer instructions on a fresh install of the signed AAB to confirm zero friction.

---

## Gate G6 — Pilot Validation, Operational Readiness & Go-Live Signoff

**Owner:** Release Owner / Operations  
**Objective:** Validate Play-signed delivery on real devices and establish live monitoring and instant rollback controls before production launch.

### 6.1 Internal & Closed Track Pilot
- [ ] Upload the verified AAB to the **Internal testing** track (India distribution).
- [ ] Install Play-signed builds on real devices across the team and record pilot feedback.
- [ ] Review Google Play Console **Pre-launch report** (crashes, ANRs, accessibility, security warnings) and resolve all blockers.
- [ ] Run **Closed track** validation if required by release policy and archive pilot test evidence.

### 6.2 Monitoring, Alerting & Incident Runbook
- [ ] Establish staging baselines and live alert thresholds for:
  - Sign-in error rate
  - Workspace/module denial spikes
  - API latency
  - Client crashes and Android ANRs
- [ ] Verify telemetry/diagnostics strictly exclude passwords, session tokens, customer identifiers, and financial record payloads.
- [ ] Assign named **on-call**, **support**, and **escalation** owners with defined severity levels (cross-scope exposure, double posting, or incorrect settlement = immediate release blocker).
- [ ] Verify all kill switches and rollback paths are tested and ready:
  - Global API kill switch: `PLAY_STAFF_ENABLED=false`
  - Tenant kill switch: AppSetting `play_staff_enabled=false`
  - Module kill switch: Suspend tenant module verification via `/api/admin/play-staff-verification/{module}`
  - Backend rollback: Compatible code rollback keeping additive DB tables intact
  - Financial corrections: Approved accounting reversal process only (no direct destructive edits)

### 6.3 Production Cutover & Submission
- [ ] Apply reviewed DBA migration in production with `PLAY_STAFF_ENABLED` off; confirm legacy web/mobile health.
- [ ] Enable `PLAY_STAFF_ENABLED=true` and tenant opt-ins only for verified tenants matching the deployed policy version.
- [ ] Submit the verified release for Google Play review (Release Owner only) and record all Play policy case numbers and review outcomes.

---

## Final Release Signoff Matrix (Required for GO)

> **Rule:** A **GO** decision is valid only when every row below is marked **APPROVED** with linked evidence and dated signoff.

| Gate | Scope | Owner Role | Signoff Name | Evidence Reference / Link | Date | Status |
|---|---|---|---|---|---|---|
| **G0** | Legal classification & approved capability policy | Product / Legal | | | | `[ ] PENDING` |
| **G1** | Organization Play account, D-U-N-S, package & CI signing | Account Owner / DevOps | | | | `[ ] PENDING` |
| **G2** | SMTP rotation, TLS, deletion UAT & runtime SDK/traffic audit | Security / Privacy | | | | `[ ] PENDING` |
| **G3** | Staging DB rehearsal, CI tests, six-module UAT & legacy regression | QA / Engineering | | | | `[ ] PENDING` |
| **G4** | Protected signed AAB, checksum, manifest & 16 KB device proof | DevOps / Mobile | | | | `[ ] PENDING` |
| **G5** | Updated Console declarations, assets & verified reviewer demo | Product / Compliance | | | | `[ ] PENDING` |
| **G6** | Play pilot, pre-launch report, alerts, on-call & launch approval | Release Owner | | | | `[ ] PENDING` |

**Final Decision:** `[ ] NO-GO` · `[ ] GO`  
**Release Owner Signature & Timestamp:** ___________________________