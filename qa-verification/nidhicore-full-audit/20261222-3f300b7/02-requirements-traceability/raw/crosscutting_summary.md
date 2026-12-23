# NidhiCore Cross-Cutting Specs & Evidence Closure Summary

**Audit Snapshot Date:** 2026-12-22  
**Primary Closure Branch / State:** `integration/nidhi-v4-customer-product` (HEAD `3f300b7` + dirty working copy)  
**Overall Prior Posture (`evidence_closure/12`):** **NO-GO** for production financial execution and legal/regulatory reliance; **READY (Local Sandbox Only)** for synthetic walkthroughs.

## Spec Hierarchy
1. `ENGINEERING_REFERENCE.md` (normative: `SCOPE-1..18`, `MONEY-1..35`, `NIDHI-1..49`, `UI-1..7`, `X-1..32`)
2. `AGENTS.md`
3. `docs/**` (product/feature specs: V2 -> V3 -> V4/V4.1/V4.2 -> Complete Release -> WP28 -> WP29 -> `evidence_closure/`)
4. `.planning/**` (superseded)

## Prior NOT RUN / BLOCKED / FAILED / PARTIAL Items
- Playwright CI (`09_Playwright_Test_Execution_Report.md`): 0/8 suites run post-tightening.
- Live MySQL (`08_MySQL_Test_Execution_Report.md`): `nidhiWp29MigratedEngine.test.ts` FAIL line 221 (`NIDHI_CS_AUTHORITY_REQUIRED`); 6 lifecycle DB suites `NOT RUN` post-patch.
- Phase 1-5 Register (`07_Phase1_5_Acceptance_and_Regression_Register.csv`, 57 rows): 45 `NOT RUN` (incl. 23 Phase 4 carryover ACs), 1 `PARTIAL` (`RG-CROSS-01`), 11 `PASS`.
- Browser Role Log (`13_Browser_Role_Verification_Log.md`): `#1-4,#8` FIXED, `#6` PARTIALLY FIXED (CA/CS/Legal admin label/sidebar, Teller Phase 1 URL), `#5` OPEN (`nidhi_checker` overlaps `superadmin`), `#7` OPEN (`NIDHI-SANDBOX-V1` timestamp/limit mismatch).
- Complete Release CSVs: `acceptance-test-results.csv` 253 Pass / 2 Pending approval / 3 Partial; `wp28` 84/2 Partial; `corrective` 23/1 Partial; `wp29` 92/2 Partial.
- External blockers: `EXT-01..EXT-12` (source archives, synthetic CA/CS/Legal credentials, board matrix resolution, ClamAV, prod creds).

## Key Conflicts
1. Repayment allocation order: `MONEY-10` today-first ML vs Nidhi reducing-balance vs RD liability vs `NIDHI-23` no-LIFO reversal.
2. Rounding/day-count: `CHIT-3` floor-to-foreman vs `DB-13` final-instalment residual vs `SIMPLE_ACTUAL_365` / `SIMPLE_EQUAL_MONTHS` / `COMPOUND_QUARTERLY_ACTUAL_365` vs legacy `pledgeInterest.ts`.
3. Branch scope vs entity-wide aggregation (`SCOPE-3`/`NIDHI-2` vs NOF/Rule 14/Rule 15(2)/`NIDHI-29`).
4. Role overlap (`lib/roles.ts` hierarchy vs `evidence_closure/06` orthogonal 6-role matrix; `nidhi_checker` + `superadmin`).
5. Statutory tensions: client requests vs Nidhi Rules 2014/2022, RBI 90-day IRACP vs Rule 20 NPA, `DEF-001` min 5 vs 10 FD shares, `MONEY-14` dual penalty accrual.
