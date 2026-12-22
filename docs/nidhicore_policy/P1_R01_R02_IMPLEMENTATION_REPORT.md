# NidhiCore Finance — P1-R01 & P1-R02 Implementation Report

**Date:** 22 December 2026  
**Branch:** `integration/nidhi-v4-customer-product`  
**Reference baseline:** Audit `NidhiCore_Policy_Regulatory_Audit.md` (Phase 5 `f6b03821263f99d97457f6066509fe82c707031b`, integration head `ee19dd3dbe6863bb375922deff6cc2e2b409f042`)  
**Schema migration required:** None (zero-migration remediation reusing existing Prisma models, `AuditLog`, and `AppSetting`).  
**Release stance:** Sandbox remediation implemented and verified for unit/static gates; **NO-GO for production or professional legal reliance** until external CA/CS/Legal reviews and official source archive uploads are independently completed and recorded.

---

## 1. Executive Summary

Both remediation packages defined in `NidhiCore_P1_R01_R02_Developer_Remediation_Prompt.md` were implemented additively across the NidhiCore regulatory source governance, effective-date policy lifecycle, enforcement gates, compliance UI, and automated test suite:

- **P1-R01 (Regulatory source & professional governance):** Preserved the historical `SRC-ACT` URL while recording the owner-proposed `indiacode.gov.in` act path as a pending candidate, classified `https://indiacode.gov.in/` root redirects as `PORTAL_HOMEPAGE_ONLY`, added `isSafeDisplayRegulatoryUrl()`, hardened `reviewRegulatorySourceArtifact()` with atomic CAS transitions + forged `reviewerRole` rejection + stale checksum checks, added `revokeOrSupersedeSourceArtifact()` with policy reassessment alerts, enforced verified source artifacts on professional clause/bundle publication with half-open `[from, to)` windows, and fixed `repairNidhiSyntheticFixtures()` to map per-rule URLs instead of substituting `N01`.
- **P1-R02 (Policy lifecycle, effective dates, enforcement & recorded decisions):** Introduced the single reusable effective-policy resolver `lib/nidhi/regulatory/effectiveContext.ts` (Asia/Kolkata business date, half-open `[from, to)` windows, lifecycle separation `reviewStatus` / `effectiveStatus` / `operationalEligibility`, order-invariant canonical policy digest, and ambiguity hold), added `buildN01ToN13Crosswalk()`, added policy revocation (`revokeSandboxPolicyVersion`), updated `evaluator.ts` to fail closed on zero-clause matches and policy conflicts, removed the conditional bypass in `confirmAndFundFixedDeposit`, hardened `assertDecisionValidAndAllow` against revoked policies, added parent-policy effective-window validation in `policyRevisions.ts`, added live readiness recomputation in `reviewReleaseManifest()`, and updated `CustomerComplianceClient.tsx` + all 6 locales (`en, ta, hi, te, kn, ml`).

---

## 2. Audit-to-Code Remediation Matrix

| Audit ID | Severity | Resolution Summary | Key Files |
|---|---|---|---|
| **R01-01** | P0 | Added `CANDIDATE_COMPANIES_ACT_2013_URL` (`candidateUrl` on `SRC-ACT`), preserved `originalUrl`, kept `defaultVerificationState: 'PENDING_ARCHIVE'`, and classified `https://indiacode.gov.in/` root as `PORTAL_HOMEPAGE_ONLY`. | [regulatorySourceCatalogue.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatorySourceCatalogue.ts) |
| **R01-02** | P0 | Added `isSafeDisplayRegulatoryUrl()`, `buildPendingSourceRegister()` (with backwards-compatible `buildVerifiedSourceRegister()` alias), and rejected root discovery portal homepages for operative `PRIMARY_ACT` / `PRINCIPAL_RULES` / `AMENDMENT` / `EXTERNAL_DIRECTIVE`. | [regulatorySourceCatalogue.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatorySourceCatalogue.ts), [sourceLibrary.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/sourceLibrary.ts) |
| **R01-03** | P0 | `reviewRegulatorySourceArtifact()` now rejects any caller-supplied `reviewerRole` conflicting with server-derived authority (`NIDHI_FORGED_REVIEWER_ROLE_REJECTED`). Kept strict separation between `superadmin`, `checker`, `chartered_accountant`, and `company_secretary`/`legal_reviewer`. | [sourceLibrary.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/sourceLibrary.ts), [authority.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/authority.ts) |
| **R01-04** | P1 | Verified `Phase1Section02Applicability.tsx` forwards real `actor.reviewerRole` and `sourceArtifacts` without wiping `reviewerRole` to `null`. Compliance drawer renders unsafe/legacy URLs as inert text with `Unverified / Legacy Link` badge. | [Phase1Section02Applicability.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/company/setup/Phase1Section02Applicability.tsx), [CustomerComplianceClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/compliance/CustomerComplianceClient.tsx) |
| **R01-05** | P0 | Wrapped `reviewRegulatorySourceArtifact()` in a transaction with `updateMany` CAS (`reviewState: 'PENDING_REVIEW'`), optional `expectedChecksumSha256` check (`NIDHI_STALE_SOURCE_DIGEST`), minimum rejection/return reason check, and atomic `AuditLog` write. Added `revokeOrSupersedeSourceArtifact()` generating `PolicyReassessmentAlert` records. | [sourceLibrary.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/sourceLibrary.ts), [route.ts](file:///v:/pers/Freelance/loanapp/app/api/nidhi/customer/regulatory/route.ts) |
| **R01-06** | P0 | `reviewClauseRevision()` uses CAS + half-open `[from, to)` overlap check and requires bound `ARCHIVED_BYTES_VERIFIED` + `PROFESSIONALLY_REVIEWED` artifact for professional review. `publishRegulatoryBundle()` rejects duplicate clauses, unmapped handlers, inverted windows, overlapping bundles, and unverified artifacts (no `'SRC-2014'` fallback in professional mode), binding `bundleDigest` to full clause + artifact hashes. | [bundleService.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/bundleService.ts) |
| **R01-07** | P0 | Fixed `repairNidhiSyntheticFixtures()` to iterate every invalid entry in `policy.sourceRegister`, map each `N01..N13` rule to its matching `COMPATIBILITY_GROUP_METADATA` entry (not `N01`), and flag unknown rule codes as `UNRESOLVED_SOURCE_MAPPING` without fabricating a URL. Dry-run performs zero writes; apply is idempotent and preserves immutable approved records. | [syntheticFixtureRepair.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/syntheticFixtureRepair.ts) |
| **R02-01** | P0 | `classifyPolicyVersionLifecycle()` explicitly tags `NIDHI-SANDBOX-*` / `DEMO-*` / synthetic policies (`isSyntheticTraining: true`, `ELIGIBLE_SANDBOX_SIMULATION`, never `ELIGIBLE_PROFESSIONAL`). UI displays a prominent training provenance notice inside the Policy Version Details drawer. | [effectiveContext.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/effectiveContext.ts), [CustomerComplianceClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/compliance/CustomerComplianceClient.tsx) |
| **R02-02** | P0 | `POST /api/nidhi/customer/governance` (`proposePolicyVersion`, `approvePolicyVersion`) enforces all 13 families `N01..N13` (`NIDHI_POLICY_INCOMPLETE_FAMILIES`) and valid HTTPS non-placeholder URLs, defaulting to `buildPendingSourceRegister()`. `buildN01ToN13Crosswalk()` exposes full clause crosswalk. | [route.ts](file:///v:/pers/Freelance/loanapp/app/api/nidhi/customer/governance/route.ts), [policyStore.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/policyStore.ts), [clauseCatalogue.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/clauseCatalogue.ts) |
| **R02-03** | P0 | Added `computeCanonicalPolicyDigest()`, optional `expectedCanonicalDigest` & `requireCompleteFamilies` verification on `approveSandboxPolicyVersion()`, and append-only `revokeSandboxPolicyVersion()` (`nidhi_policy_version_revoked` `AuditLog`). | [policyStore.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/policyStore.ts), [effectiveContext.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/effectiveContext.ts) |
| **R02-04** | P0 | Created `resolveEffectivePolicyContextInTx()` using Asia/Kolkata business dates, half-open `[from, to)` windows, and `approvedAt`/`publishedAt <= knowledgeAt`. Updated `evaluator.ts`, `policyStore.ts`, `clauseCatalogue.ts`, and `governance/route.ts` (replaced `T23:59:59.000Z` with half-open `T00:00:00.000Z`). | [effectiveContext.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/effectiveContext.ts), [evaluator.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/evaluator.ts), [policyStore.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/policyStore.ts), [route.ts](file:///v:/pers/Freelance/loanapp/app/api/nidhi/customer/governance/route.ts) |
| **R02-05** | P0 | Updated `evaluator.ts` to return `NEEDS_REVIEW` when zero clauses match a command (`NO_REGISTERED_CLAUSES_FOR_COMMAND`) or when overlapping policies conflict (`AMBIGUOUS_OVERLAPPING_POLICIES`), and to mark `MISSING_EVIDENCE` when a published professional clause lacks verified source artifact/page (no `'SRC-NCA-2013'` / `'1'` fallback). | [evaluator.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/evaluator.ts) |
| **R02-06** | P0 | Removed the conditional `if (appProfileExists || statutoryExists || calendarExists)` bypass in `confirmAndFundFixedDeposit()`; execution now always runs `evaluateStatutoryComplianceInTx()`, fails closed on any disposition other than `ALLOW` (`FAIL`, `MISSING_EVIDENCE`, `NEEDS_REVIEW`), and persists the `EXECUTE` snapshot. Hardened `assertDecisionValidAndAllow()` to reject revoked policies and optional policy-version mismatch. | [accounts.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/accounts.ts), [workflowOrchestrator.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/workflowOrchestrator.ts) |
| **R02-07** | P0 | Updated `saveDepositPolicyRevisionDraft()` and `submitDepositPolicyRevision()` to verify the parent `NidhiPolicyVersion` is approved, not rejected/revoked, and effective for `effectiveFrom` (`NIDHI_PARENT_POLICY_NOT_EFFECTIVE_FOR_WINDOW`). | [policyRevisions.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/policyRevisions.ts) |
| **R02-08** | P1 | Upgraded Policy Version Details drawer to display separate `Review`, `Effective` (`SCHEDULED` / `ACTIVE` / `EXPIRED` / `REVOKED`), and `Eligibility` badges, synthetic training notice, revocation notice + Checker revoke form, and relabeled `Statutory Citations & Control Families (N01–N13)` with inert plain-text legacy URLs. | [customerGovernance.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/customerGovernance.ts), [CustomerComplianceClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/compliance/CustomerComplianceClient.tsx) |
| **R02-09** | P0 | Enriched `policyDecisions` with `valueDate` and `businessDate` from `NidhiComplianceEvaluationSnapshot` (or `financialEvent.businessDate`) and separated `Value Date` from `Evaluated At` inside the Recorded Decisions drawer. | [customerGovernance.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/customerGovernance.ts), [CustomerComplianceClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/compliance/CustomerComplianceClient.tsx) |
| **R02-10** | P0 | Updated `reviewReleaseManifest()` (`APPROVE_SCOPED`) to recompute live `evaluateOperationalReadiness()` and count live `OPEN` `NidhiOperationalBlocker` rows at approval time; rejects stale manifests with `NIDHI_RELEASE_PREREQUISITES_DRIFTED`. | [phase5Setup.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/phase5Setup.ts) |

---

## 3. Effective-Date & Crosswalk Contract

- **Timezone:** `Asia/Kolkata` (`formatIndiaBusinessDate()`). Strict `YYYY-MM-DD` validation rejects impossible calendar dates (e.g., `2026-02-30`, `2026-13-01`).
- **Interval Semantics:** Half-open `[from, to)` everywhere (`dateIso >= fromIso && (toIso === null || dateIso < toIso)`). Adjacent windows (`[2026-04-01, 2026-05-01)` and `[2026-05-01, 2026-06-01)`) are allowed; any shared day is rejected.
- **Knowledge Timestamp:** Historical/as-of lookups filter `approval.approvedAt <= knowledgeAt`, `publishedAt <= knowledgeAt`, and terminal `AuditLog` (`revoked`/`rejected`) `createdAt <= knowledgeAt`, preventing post-event approvals from retroactively appearing known.
- **N01–N13 Crosswalk:** Generated directly from `STARTER_STATUTORY_CLAUSES` via `buildN01ToN13Crosswalk()`, verified in automated tests to map all 13 compatibility families (`N01`–`N13`) to `>= 1` clause each.

---

## 4. Localization (All 6 Locales)

Added 11 new keys across `i18n/{en,ta,hi,te,kn,ml}.ts`:
- `policyStatutoryCitationsTitle`
- `policyEffectiveStatusLabel`
- `policyOperationalEligibilityLabel`
- `policyStatusScheduled`
- `policyStatusRevoked`
- `policySyntheticTrainingNotice`
- `policyRevokeBtn`
- `policyRevokeReasonLabel`
- `policyUnverifiedLegacyLink`
- `policyValueDateLabel`
- `policyEvaluatedAtLabel`

Zero inline styles (`UI-4`) and zero hardcoded hex colors (`UI-3`) were introduced.

---

## 5. Verification Results

| Check | Command | Result |
|---|---|---|
| Calculation Guard (`STABLE-6`) | `npm.cmd run test:calc-run` | **185/185 passed, 0 failed** |
| Localization (`STABLE-5`) | `npm.cmd run i18n:check` | **PASS** (`5885` web `en`/`ta`/`hi`, `6028` `te`/`kn`/`ml`, `1703` mobile blocks across all 6 locales) |
| Nidhi Gates (including new `tests/nidhiPolicyRemediationR01R02.test.ts`) | `npm.cmd run test:nidhi-gates` | **148/148 passed, 0 failed** |
| ESLint (17 touched/new TS/TSX files) | `npx.cmd eslint <17 files>` | **0 errors**, 15 pre-existing unused-variable warnings |
| TypeScript Check | `npx.cmd tsc --noEmit` | **PASS (0 errors across repository)** |

### Test Files Updated / Added
- Added [tests/nidhiPolicyRemediationR01R02.test.ts](file:///v:/pers/Freelance/loanapp/tests/nidhiPolicyRemediationR01R02.test.ts) (registered in `package.json` `test:nidhi-gates`), covering `P1-R01-AC01`, `P1-R01-AC02`, `P1-R01-AC08`, `P1-R01-AC10`, `P1-R02-AC01`, `P1-R02-AC02`, `P1-R02-AC04`, `P1-R02-AC05`, and `P1-R02-AC08`.
- Updated [tests/nidhiStatutoryGovernance.test.ts](file:///v:/pers/Freelance/loanapp/tests/nidhiStatutoryGovernance.test.ts#L36-L38) to assert `https://indiacode.gov.in/` (root discovery redirect) is rejected for operative `PRIMARY_ACT` while `CANDIDATE_COMPANIES_ACT_2013_URL` is accepted.

---

## 6. Pending External / Non-Unit Items (Honest Disposition)

The following items from the remediation prompt **cannot** be completed by code alone and remain intentionally **`PENDING`** / **`NOT RUN`**:

1. **Official Legal Archive Bytes & Professional Sign-Offs:** `SRC-ACT` (`indiacode.gov.in/act/f5bbbf6b-.../sections`), `SRC-2019`, `SRC-2020A`, `SRC-2022`, `SRC-2023`, `SRC-2024`, and `SRC-RBI` require genuine downloaded official PDFs/text plus independent CA/CS/Legal verification. No synthetic approval or fabricated legal text was inserted.
2. **Production Authority Matrix Confirmation:** The CA vs CS/Legal vs delegated Checker mapping remains a product governance default-deny policy awaiting owner and professional confirmation.
3. **Live Migrated DB & Browser E2E Suites (`RG-P1-01`..`RG-MIG-01`, 23 Phase 4 carryover retests):** Require a dedicated disposable migrated MySQL sandbox and Playwright runtime; not executed during this static/unit pass.
4. **Historical `NIDHI-TRIAL-HIST-2025` Provenance:** Origin DB was not accessible in this session; remains unverified (`UNKNOWN`).

---

## 7. Files Created / Modified in P1-R01 & P1-R02 Pass

- **Created:**
  - `lib/nidhi/regulatory/effectiveContext.ts`
  - `tests/nidhiPolicyRemediationR01R02.test.ts`
  - `docs/nidhicore_policy/P1_R01_R02_IMPLEMENTATION_REPORT.md`
- **Modified:**
  - `lib/nidhi/regulatorySourceCatalogue.ts`
  - `lib/nidhi/regulatory/sourceLibrary.ts`
  - `lib/nidhi/regulatory/bundleService.ts`
  - `lib/nidhi/regulatory/clauseCatalogue.ts`
  - `lib/nidhi/regulatory/evaluator.ts`
  - `lib/nidhi/syntheticFixtureRepair.ts`
  - `lib/nidhi/policyStore.ts`
  - `lib/nidhi/deposits/accounts.ts`
  - `lib/nidhi/deposits/policyRevisions.ts`
  - `lib/nidhi/workflowOrchestrator.ts`
  - `lib/nidhi/phase5Setup.ts`
  - `lib/nidhi/customerGovernance.ts`
  - `app/api/nidhi/customer/regulatory/route.ts`
  - `app/api/nidhi/customer/governance/route.ts`
  - `app/nidhi/app/compliance/CustomerComplianceClient.tsx`
  - `i18n/{en,ta,hi,te,kn,ml}.ts`
  - `tests/nidhiStatutoryGovernance.test.ts`
  - `package.json`
  - `ENGINEERING_REFERENCE.md`
  - `SESSION_MEMORY.md`
