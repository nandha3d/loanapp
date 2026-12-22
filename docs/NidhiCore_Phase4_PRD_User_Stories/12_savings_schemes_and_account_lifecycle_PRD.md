# 12 — Savings schemes & account lifecycle PRD

**Phase 4 | P0 if enabled/applicable | Proposed | Sandbox only**

## Goal
Provide a reviewed savings product and controlled member cash-flow lifecycle, not a generic balance mutation drawer. If savings is outside the company's approved scope, record reviewed Not applicable (or Held if unresolved). Do not infer permission from an existing UI or table. Do not provide cheque facility in the proposed product; any new channel requires applicable legal and operational approval.

## 1. Configuration (P4-S17)

| Field group | Required configuration and validation |
|---|---|
| Identity | Stable Savings scheme, version, branch/date availability, enablement decision and reviewer; distinct from FD/RD |
| Eligibility | Approved member/KYC and qualifying share criteria; allowed account count, nominee/joint support only if approved; server evaluates |
| Balances | Minimum opening/maintained balance if reviewed, applicable maximum and aggregate basis, transaction caps, treatment of pending funds/holds |
| Interest | Annual rate tiers/bands, balance basis (reviewed cleared or eligible daily balance), day-count, accrual/credit frequency, rounding, calendar, tax coverage |
| Receipt/withdrawal | Approved channels, value date/clearance rules, teller/bank mapping, limits and scoped authorization; no cheque facility |
| Restrictions/closure | Holds, freeze/unfreeze reasons and affected actions, inactive/dormant policy if applicable, closure and final interest settlement |
| Agreement | Applicable approved Phase 3 disclosure/consent and statement/passbook templates; supporting evidence and independent approval |

Validate min/max and bands, reviewed applicable caps, supported methods and effective dates. Reconcile policy overlap by company/branch/date. Changes only through new approval; apply interest changes to existing variable-rate accounts only as contract and reviewed applicable rule permit, with effective-date trace and required notice, not retroactive overwrite.

## 2. Operator workflow (P4-S18–20)
Member 360 → Open Savings Account; select exact member and eligible active scheme, show eligibility and approved terms. No arbitrary user-entered account number collision; use canonical scoped numbering. If zero-opening permitted and approved, open active without a financial journal; otherwise pending opening/funding until confirmed initial receipt. Separate independent application review, exact agreement and nominee evidence. Existing quick drawer must call same guarded service, or redirect to canonical workflow; no bypass.

Account 360 displays posted ledger balance, pending deposits/uncleared amounts, holds and available-to-withdraw balance separately with as-of date. For receipts stage payment, verify exact settlement or cash/teller authority, consume once; pending uncleared funds never spendable. For withdrawal select exact account and approved destination/channel; server quotes permitted available funds, current freeze/holds, caps, minimum balance and authority; review independently where applicable and recheck under lock at payout. No unsupported overdraft or cheque facility. Unknown outbound settlement holds reservation until reconciled. Statement shows dated posted entries, direction, amount, reference and running balance; pending items appear separately.

Freeze/hold: capture reason, subject, restricted actions, amount if partial, effective date, evidence and approval authority. Unfreeze/release with reviewed reason, never delete history. Handle lawful required servicing via command-specific rule evaluation. Interest accrual/credit is an idempotent period operation, using actual eligible balances, dated rates and calendar; show accrued vs posted, verify cap/tax treatment and journal. Closure quote checks balance, holds, pending transactions, unsettled interest and required tax; settle final payout and close only when all clearance conditions met; final statement and immutable history retained.

## 3. Balance and interest vectors

| Vector | Synthetic assumptions | Expected |
|---|---|---|
| SAV-V1 | Posted cleared balance 5,000; uncleared incoming 1,000 not yet posted; hold 500; no other restrictions | Available 4,500, pending incoming 1,000 separately; after valid clearance posted 6,000 and available 5,500 |
| SAV-V2 | Cleared 5,000, hold 500, approved minimum retained balance 200 and no other reserves | Max available withdrawal 4,300; concurrent 3,000 + 2,000 cannot both succeed |
| SAV-V3 | Eligible 10,000 balance for 30 days, 4% annual simple actual/365, round half-up at credit | Gross 32.88 (conditional fixture); unique period event, applicable tax separately |
| SAV-V4 | Posted 1,000, no holds/no pending, 10 gross final interest, synthetic tax 0 | Reviewed payout 1,010; final ledger balance zero and account closed only once |

Actual available formula follows reviewed canonical balance definition. If uncleared receipt is in posted ledger, subtract it once; if it is not posted, never subtract twice. Holds, reserved withdrawals and minimum retained balances must have explicit non-overlapping semantics. Amount limits evaluate aggregate scope per approved policy; deposit capacity changes only on canonical liability/reservation events. Interest vectors are illustrative tests, not actual company rates.

## 4. Backend, accounting and security
Existing handbook points to `lib/nidhi/deposits/savingsAccount.ts`, `CustomerDepositsClient.tsx` quick drawer, WP23 reported tests. Confirm current implementation; extend one canonical savings lifecycle, scheme/version relation and available-balance projection. Logical actions: save/validate/submit/review/publish scheme, quote/open account, stage/confirm receipt, quote/authorize/execute withdrawal, hold/release, accrue/credit interest, close, reverse/correct, statement. Persist exact authorizations, payment intent, flags/reason, daily interest inputs, unique period id and event lineage; constrain account number and live requests. Lock account and company capacity, re-evaluate available funds and policy in same transaction. No direct write balance endpoint. Server-side branch/member scoping for all reads/export and mutations.

Illustrative GL: receipt DR confirmed bank/teller, CR savings liability. Withdrawal DR savings liability, CR confirmed bank/teller. Interest credit DR interest expense or accrued payable as mapped, CR savings liability (and tax payable where applicable). A hold/uncleared status alone is not a duplicate receipt or journal. Correction reverses original posting with authorized trace; statement and liability recompute from canonical events.

## 5. Reports, exceptions and exit
Savings register with as-of posted/available/held/pending balances, transactions by channel/branch, interest accrual/credit, frozen/held accounts, dormant review if enabled, closed accounts and reconciliation. Mask member identity in scoped exports. Test disabled scheme and unapproved member, crossed branch, concurrent withdrawal, pending funds, freeze, replay, interest and closure; J3/J5–J7 and all enabled chapter 12 criteria. No implicit go-live; if not enabled formal reviewed exclusion required. Handbook checks 12-01–03.
