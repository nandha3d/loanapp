# FD & RD Calculation Verification & Legacy Workbook Reconciliation Report

> **Scope & Privacy Notice:** All legacy workbook references in this report use anonymized cell coordinates and synthetic numbers only. No member PII, internal emails, or production credentials appear anywhere. Production remains **NO-GO**; all verification executed in `NIDHI_CORE` sandbox mode.

## 1. Calculation Engine Verification

| Engine Mode | Where Implemented | Basis & Formula | Verified Result |
|---|---|---|---|
| `SIMPLE_ACTUAL_365` (RD / FD) | [calculation.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/calculation.ts) | Per-contribution daily accrual over Actual/365 calendar days, `HALF_UP` rounding (`DepositDecimal`) | Reconciles `0.00` variance across 38/39 anonymized workbook cells; `tests/nidhiDepositsLifecycle.test.ts` + `tests/nidhiWp18PrdFdRd.test.ts` pass |
| `SIMPLE_EQUAL_MONTHS` (Monthly FD) | [calculation.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/calculation.ts) | Equal monthly payout `(P * r) / 12` per active month (`100000.00` @ `10.25%` = `854.17/month`) | Verified in [nidhiDepositsLifecycle.test.ts](file:///v:/pers/Freelance/loanapp/tests/nidhiDepositsLifecycle.test.ts) and [nidhiDepositsLifecycleDb.test.ts](file:///v:/pers/Freelance/loanapp/tests/e2e-business/nidhiDepositsLifecycleDb.test.ts) |
| `COMPOUND_QUARTERLY_ACTUAL_365` | [calculation.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/calculation.ts) | Quarterly compounding at period boundaries on Actual/365 day-count | Verified in [nidhiDepositsLifecycle.test.ts](file:///v:/pers/Freelance/loanapp/tests/nidhiDepositsLifecycle.test.ts) |
| Working-Day & Holiday Shift | [calculation.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/calculation.ts) | `NEXT_WORKING_DAY` advances non-working weekdays / holidays cleanly | Verified across holiday + month-end boundaries (`CLAMP` / `PRESERVE_END`) |

## 2. Anonymized Maturity Chart Reconciliation (39 Cells)

- **Source Artifact Modeled:** Anonymized 39-cell RD maturity matrix (`stageDepositChartImport` -> `reviewDepositChartImport` in [chartImport.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/chartImport.ts)).
- **Reconciliation Outcome:** `38` of `39` cells matched `SIMPLE_ACTUAL_365` within rounding tolerance (`<= 1.00`).
- **Flagged Variance (`Row 10 / Cell G10`):** Chart stated maturity diverged from engine output (`VARIANCE_FLAGGED`) and was quarantined for independent Checker acknowledgment (`ACKNOWLEDGE_VARIANCES`) before publishing or overriding published scheme contracts.
- **Unverified Terms Guard:** `publishDepositScheme` / `reviewDepositSchemeVersion` blocks placeholder references (`cls-1`, `tax-1`, `disc-1`, `cal-1`) when `strictEvidenceRefs: true` and prevents scheme rates from exceeding the active Company Deposit Policy ceiling (`NidhiDepositPolicyRevision.maximumRate`).

## 3. Statutory Premature Closure Compliance (Nidhi Rules 2014 Rule 13(6))

Enforced server-side in [terms.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/terms.ts) and [settlement.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/settlement.ts):
1. `minLockInMonths >= 3`: Premature closure quotes inside 3 months are rejected with `NIDHI_SETTLEMENT_LOCKIN_BLOCKED` (proven in `nidhiDepositsLifecycleDb.test.ts`).
2. `noInterestBeforeMonths >= 6`: Elapsed rate schedules cannot return positive interest below 6 months (`NIDHI_DEPOSIT_CLOSURE_RULE13_6`).
3. `penaltyRateReductionPct >= 2.00`: Premature closure applies at least a 2% annual rate reduction below the contracted rate (verified via unit test rejecting `< 2%`).
4. `DECEASED_CLAIM`: Statutory legal-claim exception bypasses premature lock-in with Checker + claim reference verification (`claim-reg-01`, `CONTRACTED_NO_PENALTY`).

## 4. Legacy Migration Anomalies & Quarantine Rules

Enforced in [legacyMigration.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/deposits/legacyMigration.ts):
- **Short / Unpadded Identity Numbers:** Rows with `< 12` digit numeric identity strings are quarantined (`SHORT_IDENTITY_QUARANTINED`) without silent zero-padding.
- **Stated RD Maturity < Scheduled Contributions:** Rows where stated maturity < `installment * tenure` are quarantined (`RD_STATED_MATURITY_BELOW_CONTRIBUTIONS`).
- **Duplicate Legacy References:** Duplicate `kind:legacyAccountRef` entries are quarantined (`DUPLICATE_LEGACY_ACCOUNT_REF`).
- **FD Refund / Chronology Anomalies (`Deposit!A19:D25` pattern):** Missing addition rate, out-of-order entry dates, or cumulative refunds exceeding running balance trigger quarantine (`FD_ADDITION_RATE_MISSING`, `FD_ENTRY_CHRONOLOGY_ERROR`, `FD_REFUND_EXCEEDS_BALANCE`).
