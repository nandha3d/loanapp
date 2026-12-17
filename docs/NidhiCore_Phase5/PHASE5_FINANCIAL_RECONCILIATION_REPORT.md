# NidhiCore Phase 5 — Financial Reconciliation Report

- **Branch / Commit SHA**: `feature/nidhi-phase5-operational-readiness` @ `02cc8569` (baseline `9e8dcb3f`)
- **Business Date**: `2026-12-17`
- **Execution Mode**: `productionFinancialExecution = false` (**SANDBOX ONLY**)
- **Primary Evidence**: `docs/NidhiCore_Phase5/evidence/phase5-lifecycle-db-results.json` (`npm run test:ci:nidhi-phase5`)

## 1. General Ledger Before / After Summary

| Metric | Amount (INR) | Verification |
|---|---|---|
| Before Cumulative Day Snapshot (DR / CR) | 0.00 / 0.00 | Clean post-migration base balance |
| After Cumulative Day Snapshot (DR / CR) | 124200.00 / 124200.00 | **Balanced** (`balanced: true`) |
| Delta Turnover | 124200.00 | 8 cash/bank events (`124,100.00`) + share allotment reclass (`100.00`) |
| Unexplained Ledger Suspense / Diff | **0.00** | Zero variance across subledgers, teller & bank |

## 2. Transaction & Balance Tie-Out (Chapter 15 Cumulative Day Fixture)

| Event | Journey | Amount (INR) | Accounting Effect | Post-Event Position |
|---|---|---|---|---|
| Incremental Share Purchase & Allotment (+10 x Rs. 10) | J04 | 100.00 (Bank) + 100.00 (Reclass) | DR Bank +100 -> CR Share App 100 -> CR Share Capital 100 | 15 preserved + 10 = **25 shares / Rs. 250.00** |
| Fixed Deposit Funding | J05 | 50,000.00 | DR Bank +50,000 / CR FD Liability +50,000 | FD Principal: **Rs. 50,000.00** |
| RD Initial Receipt (#1) | J06 | 1,000.00 | DR Bank +1,000 / CR RD Liability +1,000 | RD Posted: **Rs. 1,000.00** |
| RD Subsequent Receipt (#2) | J06 | 1,000.00 | DR Bank +1,000 / CR RD Liability +1,000 | RD Posted: **Rs. 2,000.00** |
| Savings Initial Receipt | J07 | 5,000.00 | DR Bank +5,000 / CR Savings Liability +5,000 | Cleared **5,000.00**; Rs. 500 Hold -> **4,500.00 avail** |
| Savings Authorized Withdrawal | J07 | 2,000.00 | DR Savings Liability 2,000 / CR Bank 2,000 | Closing Savings Balance: **Rs. 3,000.00** |
| Gold Secured Loan Disbursement | J08 | 60,000.00 | DR Loan Principal Receivable +60,000 / CR Bank 60,000 | Principal Outstanding: **Rs. 60,000.00** |
| Gold Loan Partial Principal Repayment | J08 | 5,000.00 | DR Bank +5,000 / CR Loan Principal Receivable 5,000 | Closing Principal: **Rs. 55,000.00** |

- **Net Bank Delta**: `+100 + 50,000 + 1,000 + 1,000 + 5,000 - 2,000 - 60,000 + 5,000 = +100.00 INR`
- **Net Asset Delta vs Liability+Equity Delta**: Asset (`+100 Bank + 55,000 Loan Principal = +55,100.00`) equals Liability+Equity (`+100 Share Capital + 50,000 FD + 2,000 RD + 3,000 Savings = +55,100.00`).
- **Interest-First Repayment Vector Verified**: `Rs. 5,600.00` receipt allocates `600.00` interest + `5,000.00` principal -> `55,000.00`; `Rs. 550.00` interest-only payment leaves principal `55,000.00` unchanged.

## 3. RD Comparator Parity & Actual/365 Separation (`P5-14-AC13A/B`)

- **Equal-month conditional parity** (`evaluateRdComparatorParity()`): verified `comparable: false` between equal-month fixture variance (`+15.00`, `+140.00`, `+635.00`) and canonical `actual/365` RD-V2 vector (`12,516.00`). Neither method falsifies or replaces the other.

## 4. Teller, Bank & Post-Close Delayed Callback Reconciliation

- **Day-End Close Hold (`SB-12`)**: Active `UNKNOWN` / `PENDING_RECONCILIATION` payment intent blocked `executeNidhiBusinessDayCloseInTx` with `EXCEPTION_REVIEW` + `UNKNOWN_PAYMENT_PENDING_RECONCILIATION`.
- **Resolution & Close**: Once the signed sandbox webhook confirmed settlement, day close completed atomically (`CLOSED`) matching opening/counted cash equation with zero variance.
- **Post-Close Callback (`P5-15-AC35A/B`)**: Subsequent delayed webhook for closed business date `2026-12-17` reconciled with `reconciledAfterDayClose: true`, retaining `valueDate = "2026-12-17"` while assigning `bookingDate != "2026-12-17"` (next open date) without reopening closed `NidhiDayClosingLog`.
