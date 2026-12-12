# WP29 Completion Report — Statutory Regulatory Rule Engine & Compliance UI/UX

- **Date:** 2026-12-12
- **Reviewed Baseline Commit:** `50efd137` (`origin/integration/nidhi-v4-customer-product`)
- **Work Scope:** WP29-A through WP29-H (`47` user stories, `94` acceptance criteria, `12` defects `WP29-D01`..`WP29-D12`, `7` compliance screens `S29-01`..`S29-07`)
- **Production Execution Flag:** `productionExecutionDisabled: true` (Production remains **NO-GO**)
- **Professional Legal Sign-Off Status:** `SIMULATION_REVIEWED` only (`PROFESSIONALLY_REVIEWED` externally signed CA/CS/legal sign-off remains **PENDING**)

## 1. Summary of Delivered Engineering Changes

1. **Additive Schema & Immutability Triggers:**
   - Added `NidhiRegulatorySourceArtifact`, `NidhiStatutoryClauseRevision`, `NidhiRegulatoryBundle`, `NidhiCompanyApplicabilityProfile`, `NidhiComplianceEvaluationSnapshot`, and `NidhiProvenanceAnnotation` in [prisma/schema.prisma](../../../prisma/schema.prisma).
   - Added MySQL migration [20261212100000_nidhi_regulatory_engine](../../../prisma/migrations/20261212100000_nidhi_regulatory_engine/migration.sql) with `BEFORE UPDATE` and `BEFORE DELETE` immutability triggers protecting `nidhi_compliance_evaluation_snapshots` and `nidhi_provenance_annotations`.
2. **Official Source Library & URL Defect Guard:**
   - [regulatorySourceCatalogue.ts](../../../lib/nidhi/regulatorySourceCatalogue.ts) catalogues `13` instruments (`SRC-ACT` through `SRC-2023-LEAD`), enforces `ALLOWED_REGULATORY_HOSTS`, classifies URL defects (`RESERVED_EXAMPLE_DOMAIN`, `BROKEN_LEGACY_MCA_PATH`, `PORTAL_HOMEPAGE_ONLY`, `UNSAFE_SCHEME`, `INVALID_SYNTAX`), and aligns `COMPATIBILITY_GROUP_METADATA` (`N01`–`N13`).
   - [sourceLibrary.ts](../../../lib/nidhi/regulatory/sourceLibrary.ts) stores archived byte payloads with SHA-256 checksums, verifies bytes on read, and blocks `DISCOVERY_PORTAL` items from acting as authoritative regulatory documents.
3. **Versioned Clause Engine & Legal Hierarchy:**
   - [clauseCatalogue.ts](../../../lib/nidhi/regulatory/clauseCatalogue.ts) defines `36` catalogued entries (`32` executable handlers `C01`–`F08` plus `4` explicit non-executable scope boundaries) linked to official page anchors and effective dates.
   - [bundleService.ts](../../../lib/nidhi/regulatory/bundleService.ts) enforces `validateCompanyPolicyAgainstStatutoryBounds` so company settings and product versions can tighten limits inside statutory bounds but can never relax statutory floors/ceilings.
   - [clauseEvaluators.ts](../../../lib/nidhi/regulatory/clauseEvaluators.ts) performs `BigInt` paise/basis-point calculations for cohort classification, capital/NOF 20:1 capacity, Rule 13 tenures/rates, Rule 14 second-preceding-month working-day reserve, Rule 15 loan tiers/LTV/concentration, Rule 16 `+7.50%` interest spread, branch eligibility/closure, Rule 18 dividends, Rule 20 NPA provisioning, and NDH filings.
4. **Canonical Execution Locks & Non-Destructive Historical Provenance:**
   - [evaluator.ts](../../../lib/nidhi/regulatory/evaluator.ts), [workflowCompliance.ts](../../../lib/nidhi/workflowCompliance.ts), [workflowOrchestrator.ts](../../../lib/nidhi/workflowOrchestrator.ts), [products.ts](../../../lib/nidhi/deposits/products.ts), [accounts.ts](../../../lib/nidhi/deposits/accounts.ts), and [lending.ts](../../../lib/nidhi/lending.ts) share versioned compliance evaluation, re-check payload integrity (`canonicalJsonHash`) and capacity before execution, and record `SUBMIT`/`REVIEW`/`EXECUTE` snapshots.
   - [syntheticFixtureRepair.ts](../../../lib/nidhi/syntheticFixtureRepair.ts) and [repair-nidhi-synthetic-fixtures.ts](../../../scripts/repair-nidhi-synthetic-fixtures.ts) repair synthetic fixtures non-destructively via immutable `NidhiProvenanceAnnotation` records requiring `--tenant`, `--approval-ref`, and `--backup-ref`.
5. **Seven Compliance UI/UX Screens (`S29-01`–`S29-07`) & 6-Locale Parity:**
   - Implemented [RegulatoryLibraryPanel.tsx](../../../components/nidhi/regulatory/RegulatoryLibraryPanel.tsx), [CompanyApplicabilityPanel.tsx](../../../components/nidhi/regulatory/CompanyApplicabilityPanel.tsx), [PolicyComparisonPanel.tsx](../../../components/nidhi/regulatory/PolicyComparisonPanel.tsx), [TransactionComplianceDrawer.tsx](../../../components/nidhi/regulatory/TransactionComplianceDrawer.tsx), [HistoricalProvenanceBanner.tsx](../../../components/nidhi/regulatory/HistoricalProvenanceBanner.tsx), and updates in [CustomerComplianceClient.tsx](../../../app/nidhi/app/compliance/CustomerComplianceClient.tsx) & [CustomerApprovalsClient.tsx](../../../app/nidhi/app/approvals/CustomerApprovalsClient.tsx) across all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## 2. Verification Summary (Sandbox / Local CI)

- `npx.cmd tsc --noEmit`: exit `0`
- `npx.cmd prisma validate`: exit `0`
- `npm.cmd run i18n:check`: exit `0` (`3,993` EN/TA/HI keys, `4,136` TE/KN/ML keys, `1,703` mobile keys)
- Scoped `npx.cmd eslint` across 42 modified/created `.ts`/`.tsx` files: `0` errors
- `npm.cmd run test:calc-run`: `185/185` passed
- `npm.cmd run test:ci`: exit `0` (`test:nidhi-gates`: `75/75` passed, including `tests/nidhiWp29RegulatoryRules.test.ts`)
- `npm.cmd run test:ci:nidhi-wp29`: `1/1` passed on migrated MySQL 8.0 (`No difference detected.`)
- `npm.cmd run test:ci:nidhi-wp29-browser`: `1/1` passed in Chromium (`34.6s`, `6` screenshots saved, `0` console errors, `0` HTTP 500s)
- Regression suites passed on branch: `test:ci:nidhi` (`20/20`), `test:ci:nidhi-dev2` (`1/1`), `test:ci:nidhi-browser` (`1/1`), `test:ci:nidhi-wp28` (`1/1`), `test:ci:nidhi-provisioning` (`1/1`), `test:ci:nidhi-wp15`..`test:ci:nidhi-wp23` (`42/42` across 10 runs).
- `python scripts/render-nidhi-release-matrix.py --check`: exit `0`.

## 3. Open External / Deployment Prerequisites

- External CA, CS, and legal practitioners have **not** reviewed or signed official Gazette PDFs, clause interpretations, or production statutory inputs (`SIMULATION_REVIEWED` only; `PROFESSIONALLY_REVIEWED` = `0`).
- Live acquisition of the underlying G.S.R. 114(E) PDF behind `SRC-2020B` and full byte-for-byte MCA/eGazette archival for all instruments remains pending external compliance review.
- Hosted sandbox deployment is pending explicit owner approval after review of this package.
