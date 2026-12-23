# Prioritized Defect Remediation Plan (Proposal Only — No App Code Edited)

Run ID: `20261222-3f300b7` | Branch: `integration/nidhi-v4-customer-product` | Commit: `3f300b75bebdadf8862e38b042a2ce5ae3e19956` (+ dirty tree)

## Priority 1 — Immediate Security & CI Blockers (P1)
- **D-002 — `POST /api/nidhi/customer/phase2` `grantAuthority` persists corrupted grant with missing `role`**
  - Root cause (Confirmed): `dispatchPhase2Action` in `lib/nidhi/phase2Setup.ts` casts unvalidated `body` directly to `grantNidhiFinancialAuthority` parameters with no Zod schema check for `targetUserId` / `authorityRole`.
  - Recommended fix: Add strict Zod validation schema (`z.enum(["maker","checker","teller"])`, `targetUserId`, `branchId`, `reason`) before calling `grantNidhiFinancialAuthority`.
  - Files: `lib/nidhi/phase2Setup.ts; lib/nidhi/authority.ts`
- **D-004 — 4 Migrated CI DB suites (`nidhi-phase1..4`) fail with `NIDHI_CERTIFICATION_REQUIRES_VERIFIED_PROFESSIONAL`**
  - Root cause (Confirmed): Authority-matrix tightening (P1-R01/R02, `3f300b7`) now requires verified professional designations for Phase 1 certification; shared test seed helpers (`phase2TestSeed.ts` and Phase 1 test) were not updated to provision verified synthetic professional designations.
  - Recommended fix: Update test fixtures to seed verified professional designation grants (or explicitly confirm certification gate behavior) and re-run all CI suites.
  - Files: `lib/nidhi/phase1Setup.ts:1312; tests/e2e-business/helpers/phase2TestSeed.ts:336; tests/e2e-business/nidhiPhase1LifecycleDb.test.ts:480`
- **D-005 — `npm audit --omit=dev` reports 28 production dependency vulnerabilities (3 Critical, 13 High)**
  - Root cause (Confirmed): Outdated direct/transitive dependency pins in `package-lock.json`. Reachability in production Linux/standalone runtime not yet triaged.
  - Recommended fix: Assess exploitability and upgrade `next` (to 16.5.3+), `sharp` (0.35.6+), `mysql2`, `zod`, `exceljs`/`unzipper`, and transitive packages.
  - Files: `package.json; package-lock.json`

## Priority 2 — Authorization, Migration, Build & Governance (P2)
- **D-001 — Fresh `prisma migrate deploy` fails on empty MySQL DB (P3018)**
  - Root cause (Confirmed): Historical migration assumes an index name that does not exist when replayed from 20260515000000_initial_baseline. Repo scripts bypass this by building baseline schema from commit 0c1a8569 and running only Nidhi migrations (37/37 PASS).
  - Recommended fix: Add conditional index-existence guard or align baseline migration per DEPLOY-4.
  - Files: `prisma/migrations/20260926000000_scope_premium_gl_journals/migration.sql`
- **D-003 — `nidhi_teller` (`agent`) receives HTTP 200 on all 6 governance/setup APIs & all 14 `/nidhi/app/*` UI routes**
  - Root cause (Confirmed): Read handlers check only tenant/module/branch session membership (`getNidhiCustomerWorkspace`) instead of requiring `reviewerRole` / `superadmin` / professional designation for governance and setup reads.
  - Recommended fix: Enforce role/capability checks on governance and setup GET routes and SSR page loaders.
  - Files: `app/api/nidhi/customer/{governance,phase1..5}/route.ts; app/nidhi/app/*/page.tsx`
- **D-006 — Production `next build` fails under Turbopack (os error 5) and offline Webpack (Google Fonts)**
  - Root cause (Confirmed): Build imports `next/font/google` requiring outbound HTTPS at build time; Windows sandbox denies symlink/junction creation for Turbopack.
  - Recommended fix: Self-host font files with `next/font/local` or document online CI build requirement.
  - Files: `app/layout.tsx; app/(marketing)/layout.tsx; components/zolofunds/ZoloFundsShell.tsx`
- **D-007 — `npm run lint` fails with 15,882 repo errors (6 errors inside NidhiCore files)**
  - Root cause (Confirmed): ESLint config does not exclude generated/scratch/mobile directories; 6 lint errors remain in Nidhi files.
  - Recommended fix: Ignore `scratch/`, `mobile/`, generated files in `eslint.config.mjs` and fix the 6 Nidhi lint errors.
  - Files: `eslint.config.mjs; app/nidhi/app/deposits/SavingsWorkspacePanel.tsx; lib/nidhi/phase4Calculators.ts`
- **D-008 — `/nidhi/reset-password` contains 4 inline `style` attributes violating `UI-4`**
  - Root cause (Confirmed): Password visibility wrapper uses inline JSX `style={{ ... }}` instead of CSS classes in `customer.css` / `globals.css`.
  - Recommended fix: Move the 4 rules into shared CSS classes.
  - Files: `app/nidhi/reset-password/ResetPasswordForm.tsx`
- **D-010 — `nidhi_checker` overlaps `role: "superadmin"` in provisioned sandbox DB**
  - Root cause (Confirmed): Intentional sandbox constraint noted in `evidence_closure/13` (#5) because entity-wide snapshot approval checks `role === "superadmin" && checker`.
  - Recommended fix: Decouple entity snapshot approval from `role === "superadmin"` and provision `nidhi_checker` as `admin`.
  - Files: `scripts/provision-nidhi-sandbox.ts; lib/nidhi/customerGovernance.ts`
- **D-011 — Phase 5 criterion `P5-14-AC15A` marked `PASS` despite `LOCAL_ONLY` hosted parity**
  - Root cause (Confirmed): Conflation of local sandbox parity with remote hosted deployment verification.
  - Recommended fix: Update register status to `BLOCKED` / `NOT RUN` until hosted VPS smoke test executes.
  - Files: `docs/NidhiCore_Phase5_PRD_User_Stories/Phase5_Acceptance_Register.csv`
- **D-013 — External statutory archives, verified human CA/CS/Legal sign-offs, ClamAV & live adapters pending**
  - Root cause (Confirmed): External regulatory/infrastructure prerequisites not yet provisioned; intentional safe fail-closed sandbox posture.
  - Recommended fix: Complete EXT-01..EXT-12 checklist prior to any production GO decision.
  - Files: `docs/nidhicore_policy/evidence_closure/11_Outstanding_External_Dependencies_Register.md`

## Priority 3 — Accessibility, Traceability & Localization Verification (P3)
- **D-009 — `/nidhi/app/accounting` contains 1 unlabeled visible form input**
  - Root cause (Confirmed): Suspected toolbar/filter control missing `aria-label` or `<label htmlFor>`.
  - Recommended fix: Bind `<label htmlFor>` or localized `aria-label`.
  - Files: `app/nidhi/app/accounting/CustomerAccountingClient.tsx`
- **D-012 — Prior Phase 1–5 registers contain stale build SHAs, text vector errors, 18 broken paths & inspection-only PASS**
  - Root cause (Confirmed): Manual updates to CSV registers drifted from PRD specs and refactored module file paths.
  - Recommended fix: Regenerate traceability matrices directly from CI test metadata and update vector narratives.
  - Files: `docs/NidhiCore_Phase{1..5}_PRD_User_Stories/*.csv`
- **D-014 — Locale cookie sweep returned identical `nonAscii` count across all 6 locales on `/nidhi/app`**
  - Root cause (Suspected): Suspected test-harness cookie mismatch rather than missing translations (`i18n:check` passes 100%). Needs manual verification via in-app language switcher.
  - Recommended fix: Verify using the in-app topbar language switcher and document the canonical locale cookie/key.
  - Files: `app/nidhi/app/CustomerWorkspaceFrame.tsx; i18n/`