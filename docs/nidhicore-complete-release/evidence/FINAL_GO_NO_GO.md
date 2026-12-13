# NidhiCore Finance GO / NO-GO

> **12 December 2026 follow-up.** The WP28 results below describe an earlier build. See the [current correction checks](WP28_CORRECTIVE_RECHECK.md) and [criterion references](WP28_ASSERTION_CROSSWALK.csv) for the working tree based on `50efd137`. Full release sign-off remains open.

**Release decision on 11 December 2026 (WP26) — GO for Hosted Client Demo Sandbox (`https://nidhi.zolofunds.com/nidhi/login`); NO-GO for Production.**

The register records **253 of 258 criteria passed**, **127 of 129 stories implemented**, **0 failed**, **0 needs verification**, **0 not run**, **0 pending deployment**, **3 partial** (external payment provider/legal & owner RPO/RTO SLA sign-off), and **2 pending approval** (external CA/CS sign-off).

The acceptance evidence review added assertion-level evidence for 126 of the 136 work-package-only Pass records. Ten still lack individual assertions or witnessed verification. The counts above retain the decisions recorded in the release register. The workspace owner confirmed interactive client access for the synthetic demo on 11 December 2026. [Assertion review](WP26_ASSERTION_REVIEW.md) · [Hosted runbook](DEPLOYMENT_RUNBOOK.md)

The isolated VPS recovery rehearsal recovered an encrypted attachment, matched ledger and trigger fingerprints, and booted the prior image. Measured RPO was 2.372 seconds and RTO was 18.082 seconds. The owner and infrastructure team still need to approve targets and verify recurring monitoring and independent key recovery. [Hosted rehearsal evidence](HOSTED_RECOVERY_REHEARSAL.md)

The sandbox payment check exercised a missing bank line, one receipt after verified settlement, replay of that receipt, and one independent bank-evidenced reversal. The production channel, provider callback contract and witnessed provider UAT remain open. [Browser and API assertions](../../../tests/e2e-business/nidhiBrowserApi.test.ts#L1392)

Targeted Chromium verified that the same reversed receipt appears in the member screen and statement in both local HTTPS hosted modes. It also verified read-only payment controls and an interactive payment request that stayed pending. The full Chromium rerun timed out at the staff MFA redirect. Calculation tests passed 185/185, Nidhi gates 60/60, migrated WP20 5/5, and migrated WP22 7/7. [Hosted member assertions](../../../tests/e2e-business/nidhiBrowserApi.test.ts#L3250)

| Gate | Decision | Evidence and remaining conditions |
|---|---|---|
| Local engineering & CI | **PASS** | Revision `ad16fd86ab37dacd763a9b5fb155f62a9dced688`, GitHub Actions run `48762155783` (`11/11` jobs PASS including Linux Chromium `nidhiBrowserApi.test.ts`), `typecheck` (0 errors), `i18n:check` (`3,720` keys across 6 locales), `test:calc` (185/185), `test:ci` (`test:nidhi-gates` 59/59), `test:ci:nidhi` (20/20), `test:ci:nidhi-dev2` (1/1), and all 9 migrated MySQL suites (`wp15`–`wp23`) passed. |
| Hosted client sandbox (`nidhi.zolofunds.com`) | **GO** | Isolated Docker stack (`nidhicore-demo-app-1` + `nidhicore-demo-db-1`) live at `https://nidhi.zolofunds.com` (`NIDHI_CORE`, `hosted_demo`, `productionExecutionDisabled: true`); staff login `/nidhi/login` (`200`), member login `/nidhi/member/login` (`200`), legacy `/login` blocked (`404`), `/api/health` & cron routes denied (`404`), ZoloFunds ERP `app.zolofunds.com/login` undisturbed (`200`). Backup/restore drill passed (`BACKUP_SHA256=5a87c2798b4080c4f0e8a1c3f567aef11c29cb3067d21ea327f9f9bfa420e31e`, `BACKUP_MS=2644`, `RESTORE_MS=294750`, table/trigger parity verified). Named 2-day expiring `demo_viewer` invite issued. |
| Production | **NO-GO** | External CA/CS (`AC-GL-001-02`, `AC-INT-001-01`), payment provider & legal (`AC-PORT-004-01`, `AC-PORT-004-02`), and owner-signed RPO/RTO SLA (`AC-PLT-005-02`) remain pending. `productionExecutionDisabled: true` stays enforced. |

## Evidence

- [WP26 Completion Report](WP26_COMPLETION_REPORT.md) and [WP26 Acceptance Evidence](WP26_ACCEPTANCE_EVIDENCE.md)
- [Current requirement totals](REQUIREMENT_COMPLETION_MATRIX.md), [129-story traceability](../completion-traceability.csv), and [258-row acceptance register](../acceptance-test-results.csv)
- [WP25 defect register](WP25_FINAL_DEFECT_REGISTER.md), [rendered browser report](WP25_BROWSER_E2E_REPORT.md), [original isolated restore](wp25-local-restore.json), and [nominee proof restore](wp25-nominee-proof-restore.json)
- [Side-by-side deployment](DEPLOYMENT_RUNBOOK.md) and [named demo credentials](DEMO_CREDENTIALS_GUIDE.md)
- [Unsigned sign-off mockups with official references](APPROVAL_MOCKUPS.md)
- [Hosted recovery and application rollback rehearsal](HOSTED_RECOVERY_REHEARSAL.md)
- [WP28 Completion Report](WP28_COMPLETION_REPORT.md) and [WP28 Defect Register](WP28_DEFECT_REGISTER.md)
- [WP28 Corrective Completion Report](WP28_CORRECTIVE_COMPLETION.md), [WP28 Corrective Defect Register](WP28_CORRECTIVE_DEFECT_REGISTER.md), and [WP28 Browser Journeys](WP28_BROWSER_JOURNEYS.md)
- [WP29 Completion Report](WP29_COMPLETION_REPORT.md), [WP29 Defect Register](WP29_DEFECT_REGISTER.md), [WP29 Legal Source Inventory](WP29_LEGAL_SOURCE_INVENTORY.md), [WP29 Clause Traceability](WP29_CLAUSE_TRACEABILITY.md), [WP29 Browser E2E Report](WP29_BROWSER_E2E_REPORT.md), and [WP29 Migration Rehearsal](WP29_MIGRATION_REHEARSAL.md)
- [Membership Onboarding Completion Report](MEMBERSHIP_ONBOARDING_COMPLETION.md), [Membership Defect Register](MEMBERSHIP_ONBOARDING_DEFECTS.md), [Membership Browser E2E Report](MEMBERSHIP_ONBOARDING_BROWSER_E2E.md), [Membership 56-AC Register](MEMBERSHIP_ONBOARDING_ACCEPTANCE.csv), [Membership Migration Report](MEMBERSHIP_ONBOARDING_MIGRATION.md), and [Staff HTML User Guide](MEMBERSHIP_ONBOARDING_USER_GUIDE.html)

## WP28 Corrective Business-First UI/UX Update (12 December 2026)

- **G1 — Local Engineering & Rendered Browser Gate:** **PASS** on `3898a8db` + verified local WP28 corrective changes (`43/43` stories implemented; `84/86` WP28 ACs `Pass` & `2` `Partial` for hosted VPS verification; `23/24` corrective regressions `Pass` & `WP28-COR-24` `Partial` awaiting hosted deploy approval). Verified checks: `tsc --noEmit` (`0` errors), `prisma validate`, `i18n:check` (`3,890` EN/TA/HI keys), ESLint (`0` errors on 51 modified files), `test:calc-run` (`185/185`), `test:ci` (`test:nidhi-gates` `70/70`), all migrated MySQL suites (`test:ci:nidhi`, `test:ci:nidhi-dev2`, `wp15`–`wp23`, `test:ci:nidhi-provisioning`), Chromium E2E suites (`test:ci:nidhi-browser`, `test:ci:nidhi-wp28`), `render-nidhi-release-matrix.py --check` (`253 Pass / 5 external open` intact), and `WP28-F01`..`F10` remediated.
- **G2 / G3 — Hosted Client Demo Sandbox (`https://nidhi.zolofunds.com`):** **READY FOR DEPLOYMENT — AWAITING EXPLICIT OWNER APPROVAL** — Live stack currently remains on previously verified WP26 build (`ad16fd86`). Commit/push to `integration/nidhi-v4-customer-product` and deployment of WP28 Corrective (`scripts/repair-nidhi-synthetic-fixtures.ts --apply` on synthetic tenant + live VPS verification + backup/rollback check) are blocked on explicit owner deployment approval.
- **G4 — Production Gate:** **NO-GO** (unchanged; external CA/CS statutory sign-offs, live payment provider legal/UAT, and owner-signed RPO/RTO SLA remain open; `productionExecutionDisabled: true` enforced).

## WP29 Statutory Regulatory Rule Engine & Compliance UI/UX Update (12 December 2026)

- **Scope & Registers:** Baseline `50efd137` + verified local WP29 implementation (`47/47` WP29 stories implemented across WP29-A..WP29-H; `94/94` WP29 ACs recorded: `92` sandbox-verified with external CA/CS/legal sign-off still pending on statutory items, `2` `WP29-AC-H-04-01/02` partial awaiting hosted deploy & external CA/CS/legal review; `12/12` WP29 defects `WP29-D01`..`D12` resolved in sandbox; `13/13` regulatory sources catalogued; `32` executable clauses `WP29-CLAUSE-C-01`..`F-08` + `4` non-executable scope boundaries implemented; `172/172` prior requirement impact rows verified regression-free).
- **Verified Checks (Post-Edit):** `tsc --noEmit` (`0` errors), `prisma validate` (`0`), `i18n:check` (`3,993` EN/TA/HI keys, `4,136` TE/KN/ML keys, `1,703` mobile keys), scoped ESLint (`42` files, `0` errors), `test:calc-run` (`185/185`), `test:ci` (`test:nidhi-gates` `75/75`), migrated MySQL 8.0 sequential schema (`No difference detected.` through `20261212100000_nidhi_regulatory_engine`), `test:ci:nidhi-wp29` (`1/1`), `test:ci:nidhi-wp29-browser` (`1/1`, `34.6s`, 6 Chromium screenshots for `S29-01`..`S29-07`, `0` console errors, `0` HTTP 500s), `test:ci:nidhi` (`20/20`), `test:ci:nidhi-dev2` (`1/1`), `test:ci:nidhi-browser` (`1/1`), `test:ci:nidhi-wp28` (`1/1`), `test:ci:nidhi-provisioning` (`1/1`), `test:ci:nidhi-wp15`..`wp23` (`42/42` across 10 suites), and `render-nidhi-release-matrix.py --check` (`253 Pass / 5 external open` intact).
- **Hosted Sandbox Deployment:** **AWAITING EXPLICIT OWNER APPROVAL** (no automatic deploy or force push performed).
- **Production Gate:** **NO-GO** (`productionExecutionDisabled: true` strictly enforced; `PROFESSIONALLY_REVIEWED` external CA/CS/legal sign-off, complete live MCA/eGazette byte archival including G.S.R. 114(E), live payment provider UAT, and owner-signed RPO/RTO SLA remain **PENDING**).

## Membership Onboarding & KYC Corrective Closure (12 December 2026)

- **Scope & Registers:** Integrated guided membership onboarding (`cb221f5d`) atop `7ec66159d5ef48c4a1408be65f3ff4576621251d`, wired seeding/CI/unit/browser coverage, and fixed `M13` (`shareAllotment` optional `resolutionHash` parity in `lib/nidhi/customerPolicyDecision.ts`). `13/13` defects (`M01`–`M13`) closed; `55/56` criteria `MEM-AC-01`..`55` verified **PASS** on migrated MySQL 8.0 and Chromium (`MEM-AC-56` remains `PENDING_HOSTED_DEPLOY`).
- **Verified Checks:** `tsc --noEmit` (`0`), `prisma validate` (`0`), `i18n:check` (`4111`/`4254` web keys, `1703` mobile blocks), scoped ESLint (`0` errors), `test:calc-run` (`185/185`), `test:ci` (`test:nidhi-gates` `80/80` including `tests/nidhiMembershipOnboarding.test.ts`), `test:ci:nidhi-membership` (`164.6s`, 17 screenshots in `screenshots/membership-onboarding/`, 6 locales, 6 viewports `320..1920`, CLI migration dry-run + 2x idempotent apply), `test:ci:nidhi-wp16` (`6/6`), `test:ci:nidhi-wp28` (`122.1s`), `test:ci:nidhi-wp29` (`1/1`), `test:ci:nidhi-wp29-browser` (`33.0s`), `test:ci:nidhi-provisioning` (`1/1`), `test:ci:nidhi` (`20/20`), and `test:ci:nidhi-dev2` (`1/1`).
- **Hosted Sandbox Deployment:** **AWAITING EXPLICIT OWNER APPROVAL** (`MEM-AC-56` pending push/deploy).
- **Production Gate:** **NO-GO** (`productionExecutionDisabled: true`; external CA/CS/legal & electronic KYC integrations remain **PENDING**).
