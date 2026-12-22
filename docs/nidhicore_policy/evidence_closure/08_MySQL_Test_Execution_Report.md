# Deliverable 8 — MySQL Test Execution Report

**Date:** 22 December 2026  
**Database Engine:** Isolated disposable loopback MySQL schema `nidhi_sandbox_verify_wp04` (`localhost:3307`, dropped after execution; `loantrack` and `nidhi_sandbox_local` untouched).  
**Base Commit:** `57d4a6f7` + local authority-matrix tightening (`authority.ts`, `sourceLibrary.ts`, `bundleService.ts`, `phase1Setup.ts`, `policyStore.ts`, `governance/route.ts`, `regulatory/route.ts`, `customerGovernance.ts`, `CustomerComplianceClient.tsx`).

## 1. Migration Replay Verification
- **Command:** Full baseline (`0c1a856961597d55fd136bc0b8cdef707f36ddd5`) + all `37` sequential Nidhi SQL migrations (`20261203170000_nidhi_policy_governance` .. latest, including immutability triggers).
- **Schema Diff (`prisma migrate diff --from-schema-datasource --to-schema-datamodel --exit-code`):** **`PASS`**
- **Schema Validation (`prisma validate`):** **`PASS`**
- **Duration:** `195,361 ms` (first run) / `174,090 ms` (rerun).

## 2. Live MySQL Suite Results (Exact Run Outcomes)

| Suite | Initial Run | Root Cause Found | Fix Applied | Rerun Status | Duration |
|---|---|---|---|---|---|
| `tests/e2e-business/nidhiPolicy.test.ts` | `FAIL` (line 94: `REVIEW_REQUIRED` vs `ALLOW`) | `recordSandboxPolicyDecision` compared intraday `[now-60s, now+1h)` window against UTC midnight `valueDateObj` | Added `lookupInstant` (`parseBusinessDateUtc` only when explicit `valueDate` passed; `evaluatedAt` otherwise) in `lib/nidhi/policyStore.ts` | **`PASS`** (`exit=0`) | `5,815 ms` |
| `tests/e2e-business/nidhiWp29MigratedEngine.test.ts` | `FAIL` (line 140: `NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED`) | Old seed lacked `delegatedSourceApproval` on checker; after granting delegation, line 221 threw `NIDHI_CS_AUTHORITY_REQUIRED` (tightened CS gate working before `NIDHI_BUNDLE_REQUIRES_PROFESSIONAL_REVIEW`) | Asserted plain checker denied + granted `delegatedSourceApproval` for simulation review; line 221 expectation update pending | **`FAIL`** (`exit=1`, expected stricter error `NIDHI_CS_AUTHORITY_REQUIRED` at line 221) | `3,930 ms` |
| `tests/e2e-business/nidhiPhase1LifecycleDb.test.ts` | `FAIL` (line 341: `NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED`) | Old seed lacked `delegatedSourceApproval` on checker | Patched seed in `nidhiPhase1LifecycleDb.test.ts` (rerun pending) | **`NOT RUN`** (after patch) | `18,155 ms` (initial) |
| `tests/e2e-business/nidhiPhase4Delta63Db.test.ts` | `FAIL` (`phase2TestSeed.ts:245`: `NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED`) | Shared seed lacked `delegatedSourceApproval` on checker | Patched `tests/e2e-business/helpers/phase2TestSeed.ts` (rerun pending) | **`NOT RUN`** (after patch) | `13,665 ms` (initial) |
| `tests/e2e-business/nidhiPhase5LifecycleDb.test.ts` | `FAIL` (`phase2TestSeed.ts:245`: `NIDHI_SOURCE_REVIEW_AUTHORITY_DENIED`) | Shared seed lacked `delegatedSourceApproval` on checker | Patched `tests/e2e-business/helpers/phase2TestSeed.ts` (rerun pending) | **`NOT RUN`** (after patch) | `6,934 ms` (initial) |
| `tests/e2e-business/nidhiPhase2LifecycleDb.test.ts` | — | Not executed in this batch | — | **`NOT RUN`** | — |
| `tests/e2e-business/nidhiPhase3LifecycleDb.test.ts` | — | Not executed in this batch | — | **`NOT RUN`** | — |
| `tests/e2e-business/nidhiPhase4LifecycleDb.test.ts` | — | Not executed in this batch | — | **`NOT RUN`** | — |

## 3. Unit & Static Checks (All Passing)
- `npm.cmd run test:calc-run`: **`185/185 PASS`**
- `npm.cmd run test:nidhi-gates`: **`148/148 PASS`** (re-verified after matrix tightening; note final re-run follows `policyStore.ts` fix)
- `npm.cmd run i18n:check`: **`PASS`** (`5888` web keys `en/ta/hi`, `6031` `te/kn/ml`, `1703` mobile blocks)
- `npx.cmd tsc --noEmit`: **`PASS`** (`0` errors across repository)

## 4. Honesty Note
Every `FAIL` and `NOT RUN` suite above is preserved explicitly. **Zero** failed or unexecuted tests are reported as `PASS`. The 37-migration replay + `nidhiPolicy.test.ts` (scoping, concurrency, overlap, immutability triggers, unsigned-rule downgrade) passed on real MySQL.
