# 07 — Daily and monthly recurring deposits

**Depends on:** 03–05; shared DepositAccount schema from 06 must be coordinated. **Output:** daily/monthly contribution schedules, accrual and maturity.

## Implementation sequence

1. Extend deposit account with RD contribution amount, scheduled frequency/calendar, contractual number of contributions, due date convention, maturity date, rule version and missed/advance handling. Add `DepositInstallment` with unique account + sequence, original due date, due amount, allocation/settled amount, status and immutable schedule history. Add contribution allocation linking receipt to schedule. Never reuse `Instalment` loan semantics: deposit is a liability, not receivable. Missed RD contributions are not loan defaults or NPAs.
2. Build deterministic server schedule generation for daily and monthly plans. Frequency is independent from legal maturity. Calendar determines holidays/branch working days, handling leap days, short month, and due-day shift. Define whether daily means 365/366/calendar/business days per contract. Support advance contribution, partial/missed payment, catch-up and permitted excess based on signed rules. Do not silently move value date to original due date. Do not create negative dues; prevent funding past contracted maximum unless approved policy permits.
3. Compute interest by actual eligible contribution value dates and balance intervals under signed formula. For simple illustrative actual/365, each contribution earns from its approved value date to cutoff, sum contributions separately; no assumption that all contributions earned full year. Compounding and payment allocation conventions require signed fixture. Display principal deposited, planned contributions, pending due, gross projected interest (clearly marked forecast), accrued interest and actual payouts separately. No client arithmetic; use shared server projections.
4. Process collection commands atomically with contribution, allocation, ledger journal and event. Idempotency per payment. Late/advance/partial allocation policy explicit, not copied from loan today-first logic. Apply member/company eligibility on acceptance; illegal fresh collection held as exception with approved handling. Reversal restores contribution and schedule and adjusts interest via compensating events. Reconcile account ledger to allocation sum and bank/cash. Work with 09 unified receipt.
5. Maturity and premature closure reuse FD settlement infrastructure with RD-specific balance and actual accrual. Do not assume full scheduled amount was paid. Compute missed instalment outcome (reduced maturity, extension, closure, etc.) only from approved rules; no automatic unlawful extension. Death and nominee route as approved. Loan-linked RD exception optional, disabled initially.
6. Screens: RD account creation and preview, daily/monthly calendar, member passbook, collection due list, agent receipt history, maturity/closure, exception report. Branch/date/agent filters server-side and paginated. Agents only see authorized collection routes and limited PII. APIs reuse deposit commands and add schedule/contributions/statement endpoints.

## Acceptance scenarios

- Synthetic ₹100 per day over 365 scheduled days = ₹36500 planned, after 120 paid ₹12000 contributed, ₹24500 planned remaining; interest not simply ₹36500 × annual rate. Leap-year and holidays use signed calendar.
- Partial ₹40+₹60 on same due, catch-up and advance allocation, duplicate offline sync, cancellation/reversal, late date interest adjustment. No loan principal/penalty ledger touched.
- Monthly due on 31st handles February according to policy. Member with multiple RDs and FD has separate balances and account numbers. Maturity after missed contributions matches CA-approved figure.
- Load-test 10,000 due-account rows (requirement assumption, confirm actual counts); indexed pagination, no N+1 lookup, no full-table scan on agent screen. See 14 targets.

## Gate

Client signs daily/monthly calendars, partial/advance rules and interest examples. Shared FD/RD posting and reconciliation tests pass before unified collections.
