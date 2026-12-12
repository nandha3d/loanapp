# WP28 Corrective Completion Report — Business-First UI/UX & Release Readiness

> **12 December 2026 follow-up.** The WP28 results below describe an earlier build. See the [current correction checks](WP28_CORRECTIVE_RECHECK.md) and [criterion references](WP28_ASSERTION_CROSSWALK.csv) for the working tree based on `50efd137`. Full release sign-off remains open.

**Date:** 2026-12-12
**Branch:** `integration/nidhi-v4-customer-product`
**Baseline Commit:** `3898a8db` (plus verified local WP28 corrective changes)
**Target Mode:** Sandbox-only (`DEPLOYMENT_EDITION=NIDHI_CORE`, `productionExecutionDisabled: true`)

---

## 1. Executive Summary

WP28 Corrective completed all findings **`WP28-F01` through `WP28-F10`**, all **43 WP28 user stories**, **86 WP28 acceptance criteria** (`84 Pass` locally + `2 Partial` gated on hosted VPS deployment approval), and **24 corrective regression cases** (`23 Pass` locally + `WP28-COR-24 Partial` pending pinned push & owner-approved hosted VPS deployment).

Ordinary branch staff now perform candidate onboarding, KYC, membership admission, share subscription/allotment, FD quotes/opening/funding, RD installments, secured loan appraisal/sanction/disbursement, collections, teller day-close, and manual vouchers inside their business screens with **zero manual `decisionId` dropdowns, zero SHA-256 `evidenceHash` copy/paste inputs, and zero `"Finalize Compliance & Unlock Action"` technical clicks**.

---

## 2. Core Implementation & Defect Fixes Completed Since Baseline `3898a8db`

1. **Client Bundle & Regulatory Catalogue Safety (`WP28-F05`):**
   - Split server-side `computeSyntheticFixtureDigest` (`node:crypto`) out of [`lib/nidhi/regulatorySourceCatalogue.ts`](../../../lib/nidhi/regulatorySourceCatalogue.ts) into [`lib/nidhi/syntheticFixtureRepair.ts`](../../../lib/nidhi/syntheticFixtureRepair.ts) so Client Components (`CustomerComplianceClient.tsx`) import reviewed MCA/India Code metadata safely without pulling `node:crypto` into webpack client chunks.
   - Extended `sourceRegister` Zod validation in [`lib/nidhi/policyStore.ts`](../../../lib/nidhi/policyStore.ts) (`title`, `statuteRef`, `reviewStatus`) and [`app/api/nidhi/customer/governance/route.ts`](../../../app/api/nidhi/customer/governance/route.ts) (case-insensitive `policyVersionReference` normalization).
2. **Idempotent Non-Destructive Fixture Repair (`WP28-F06`):**
   - Added [`scripts/repair-nidhi-synthetic-fixtures.ts`](../../../scripts/repair-nidhi-synthetic-fixtures.ts) backed by `repairNidhiSyntheticFixtures` (`--apply` optional dry-run). Preserves historical approved policy hashes (`HIST-AUDITED-V1` skipped) and achieves zero changes on repeat execution (`repaired === 0` on second pass).
3. **Drawer Focus & 320px/390px Responsive Containment (`WP28-F07`):**
   - Stabilized `onClose` via `onCloseRef` in [`components/nidhi/ui/Drawer.tsx`](../../../components/nidhi/ui/Drawer.tsx) so parent state updates do not pull focus away from active form fields inside drawers.
   - Updated [`app/nidhi/app/customer.css`](../../../app/nidhi/app/customer.css) for single-column `.workspace-metrics` (`<= 360px`), grid/flex `min-width: 0; max-width: 100%`, and wrapping `.nidhi-notice`.
4. **Server Workflow Orchestration, Replay Idempotency & Unified Inbox (`WP28-F01`, `F02`, `F03`, `F04`, `F08`, `F09`):**
   - [`lib/nidhi/workflowOrchestrator.ts`](../../../lib/nidhi/workflowOrchestrator.ts): normalized auto-generated `evidenceRef` (`wf-...` / `evid-...`) to lowercase `[a-z0-9_.-]`, added `isFinancialReplay` (`stage === 'EXECUTED' && Boolean(financialEventId)`) & `allowConsumedFinancialEvent` for idempotent FD funding & RD receipts, tightened `resolveDecisionIdForOperation` subject/target matching, and enriched `getUnifiedApprovalsInbox` with human-readable `loanCode` + `memberName`.
   - Aligned `resolveDecisionIdForOperation` subject/target bindings across `shares`, `teller`, `collections`, `deposits`, `finance`, and `company` routes (`app/api/nidhi/customer/*`) and updated `teller/route.ts` `executeDayClose` so `EXCEPTION_REVIEW` cash variances stay open for `approveCashVarianceClose`.
   - Updated [`app/nidhi/app/approvals/CustomerApprovalsClient.tsx`](../../../app/nidhi/app/approvals/CustomerApprovalsClient.tsx) with localized `PENDING` / `APPROVED` stage labels across all 6 languages and preserved `"Unknown (legacy record)"` attribution for historical rows missing creator accounts.
5. **UI, Static, Migrated MySQL & Rendered Chromium Test Alignment (`WP28-F10`):**
   - Fixed async `assert.rejects` in [`tests/e2e-business/nidhiWp16OrgSecMem.test.ts`](../../../tests/e2e-business/nidhiWp16OrgSecMem.test.ts) and updated `computeSyntheticFixtureDigest` import in [`tests/nidhiWp28WorkflowSimplification.test.ts`](../../../tests/nidhiWp28WorkflowSimplification.test.ts).
   - Built comprehensive rendered Chromium suite [`tests/e2e-business/nidhiWp28CorrectiveBrowser.test.ts`](../../../tests/e2e-business/nidhiWp28CorrectiveBrowser.test.ts) and updated [`tests/e2e-business/nidhiBrowserApi.test.ts`](../../../tests/e2e-business/nidhiBrowserApi.test.ts).

---

## 3. Verified CI & Migrated Test Results

| Suite / Command | Target / Database | Exact Outcome |
|---|---|---|
| `node ./node_modules/typescript/bin/tsc --noEmit` | Full TypeScript tree | **PASS** (`0` errors, `TSC_EXIT:0`) |
| `npx prisma validate` | `prisma/schema.prisma` | **PASS** (`PRISMA_EXIT:0`) |
| `npm run i18n:check` | 6 web locales + mobile | **PASS** (`3,890` EN/TA/HI keys, `4,033` TE/KN/ML keys, `1,703` mobile blocks, `I18N_EXIT:0`) |
| `node ./node_modules/eslint/bin/eslint.js <51 modified files>` | All modified `.ts`/`.tsx` | **PASS** (`0` errors, `36` unused-var/hook warnings, `ESLINT_EXIT:0`) |
| `npm run test:calc-run` | Core financial math | **PASS (`185/185`, `0` failed, `CALC_EXIT:0`)** |
| `npm run test:nidhi-gates` | All 17 Nidhi pure/gate files | **PASS (`70/70`, `0` failed, `GATES_EXIT:0`)** |
| `npm run test:ci` | Full local unit, security, money, routing & Nidhi gates | **PASS (`CI_EXIT:0`)** |
| `npm run test:ci:nidhi` + `test:ci:nidhi-dev2` + `test:ci:nidhi-wp15..wp23` | Disposable MySQL 8.0 (`27` Nidhi migrations, zero Prisma drift) | **PASS** (`wp16` 6/6, `wp17` 5/5, `wp18` 4/4, `wp19` 5/5, `wp20` 5/5, `wp21` 2/2, `wp22` 7/7, `wp23` 3/3, `ALL_WP16_WP23_PASSED:0`) |
| `npm run test:ci:nidhi-provisioning` | Two separate MySQL schemas (`nidhi_sandbox_prov_ctrl` + `nidhi_sandbox_prov_target`) | **PASS (`1/1`, `0` failed, `PROV_EXIT:0`)** |
| `npm run test:ci:nidhi-browser` | MySQL `nidhi_sandbox_browser` + Next.js + Chromium | **PASS (`1/1`, `0` failed, `BROWSER_EXIT:0`)** |
| `npm run test:ci:nidhi-wp28` | MySQL `nidhi_sandbox_wp28` + Next.js + Chromium | **PASS (`1/1`, `0` failed, `WP28_E2E_EXIT:0`, 18 screenshots captured)** |
| `python scripts/render-nidhi-release-matrix.py --check` | 129-story / 258-AC matrix | **PASS (`MATRIX_EXIT:0`, 253 Pass / 5 external open unchanged)** |
| `npm run build` | Next.js 16.3.0 Turbopack production build | **Blocked offline (`BUILD_EXIT:1`)** on `next/font/google` fetch (`Inter`, `Outfit`, `Plus Jakarta Sans` from `fonts.googleapis.com`); zero JS/TS/webpack compilation errors (`tsc --noEmit` & Chromium `dev --webpack` builds clean). Linux CI production build pending branch push. |

---

## 4. Updated Registers, Evidence & User Manual

- [WP28 Corrective Defect Register](WP28_CORRECTIVE_DEFECT_REGISTER.md) (`WP28-F01`–`F10`)
- [WP28 Browser Journeys & Before/After Screenshots](WP28_BROWSER_JOURNEYS.md) (`wp25-browser/` baseline vs 18 PNGs in `screenshots/wp28-corrective/`)
- [24-Row Corrective Regression Register](../../NidhiCore_WP28_Corrective_UI_UX/corrective-regression-tests.csv) (`23 Pass`, `WP28-COR-24 Partial` awaiting hosted deploy approval)
- [86-Row WP28 Acceptance Register](../../NidhiCore_WP28_Business_Workflow_Simplification/wp28-acceptance-tests.csv) (`84 Pass`, `2 Partial` for `WP28-AC-08-04-01/02` hosted deploy verification)
- [Updated Client Training Walkthrough](../../NidhiCore_WP28_Business_Workflow_Simplification/11-client-demo-walkthrough.md)
- [Release Decision](FINAL_GO_NO_GO.md)

---

## 5. Pending Gates Requiring Explicit Approval

1. **Hosted Sandbox Deployment (`https://nidhi.zolofunds.com`):** Commit/push `integration/nidhi-v4-customer-product` for GitHub Actions verification and deploy to Hostinger VPS `187.127.177.121` (running `scripts/repair-nidhi-synthetic-fixtures.ts --apply` on synthetic tenant + backup/rollback check). Blocked solely on **explicit owner deployment approval**.
2. **Production Release (`G4`):** Remains **NO-GO** until genuine external CA/CS statutory sign-offs, live payment provider legal/UAT, and owner-signed production RPO/RTO SLA are completed. `productionExecutionDisabled: true` stays enforced.
