# WP21 Evidence — Recovery & Reporting (`REC` & `RPT`)

## Summary
- **Modules Covered:** `REC` (`US-REC-001..005`, 5 stories / 10 ACs) and `RPT` (`US-RPT-001..005`, 5 stories / 10 ACs).
- **CA/CS Policy:** Provisioning & asset classification vectors use Nidhi statutory synthetic percentages (`pending CA/CS signature`).
- **Implementation:**
  - `lib/nidhi/recoveryProvisioningRules.ts`: Pure aging bucket math (`CURRENT`, `1-30`, `31-60`, `61-90`, `90+`), asset classification (`STANDARD`..`LOSS`), provisioning delta calculation (`CHARGE`/`REVERSAL`/`NONE`), OTS/write-off schema, recovery follow-up schema, and deterministic export SHA-256 checksums.
  - `lib/nidhi/recoveryLifecycle.ts`: Persisted historical loan asset classification (`recordLoanClassificationRun`) with Maker-Checker override approval (`approveLoanClassificationOverride`), idempotent provisioning batch posting (`runIdempotentProvisioningBatch`), recovery follow-up & dispute freeze logging (`logRecoveryFollowUp`), Maker-Checker OTS/write-off settlement (`proposeOtsSettlement`, `approveOtsSettlement`), and branch-scoped tracked masked exports (`createTrackedReportExport`).
  - API, V4.2 UI & 6-Locale i18n: Wired 7 new commands into `app/api/nidhi/customer/governance/route.ts`, exposed `recoveryAndExports` in `lib/nidhi/customerGovernance.ts`, added `components/nidhi/CustomerRecoveryReportsPanel.tsx` in `app/nidhi/app/compliance/CustomerComplianceClient.tsx`, and added 10 new 6-locale keys (`i18n/{en,ta,hi,te,kn,ml}.ts`, `3,655` web baseline).

## Verification Results (Post-Final Edit)
- `npm.cmd run typecheck`: `0` errors
- `npm.cmd run i18n:check`: passed (`3,655` web keys across `en, ta, hi, te, kn, ml`)
- `npm.cmd run test:nidhi-gates`: `49/49` passed (including `tests/nidhiWp21RecRpt.test.ts` `3/3`)
- `npm.cmd run test:calc`: `185/185` passed
- `npm.cmd run test:ci`: `6/6` journal tests passed
- `npm.cmd run test:ci:nidhi-wp21` (fresh MariaDB `127.0.0.1:3307/nidhi_sandbox_wp21_main`, 21 migrations): `2/2` passed

## WP25 status

The migrated WP21 suite passed two tests. Current business-date scheduled classification now derives days past due from scoped instalments. Historical statements, provisioning, recovery settlement and write-off still require criterion-level reconciliation evidence. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
