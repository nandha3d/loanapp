# 05 — FD/RD product masters and calculation contracts

**Depends on:** 02–04. **Output:** governed versioned deposit schemes; reusable calculation engine for FD and RD.

## Design and implementation

1. Add `DepositProduct`, immutable `DepositProductVersion`, `DepositRateSlab`, `DepositClosurePolicy`, `DepositCalendar` and versioned rate tables. Fields: code, FD/RD kind, effective interval, currency INR, contribution bounds, deposit tenure months, frequency, rate annual %, calculation method, accrual convention/day count, compounding interval, payout schedule, holiday/maturity date convention, due-day/advance/missed/partial policy, minimum/maximum instalment, closure treatment, renewal, tax classification, approval and disclosure template version. Rate slabs are deterministic, non-overlapping, complete for approved duration/amount range; reject ambiguous rules rather than selecting arbitrary slab.
2. Product states DRAFT -> REVIEW -> APPROVED -> ACTIVE -> RETIRED; version update never edits an active historical version. Future issue date selects approved effective version on server. Freeze contracted terms, rate and calculation inputs in each account; statutory changes that affect existing contracts go through explicit reviewed amendment/migration, not mass overwrite. Preview is computed by same server engine as activation, with product version and expected result hash.
3. Validate Rule 13 via policy service: ordinary FD 6–60 months, RD 12–60 months, signed mortgage-linked RD exception; ceiling linked to current RBI public-deposit rate. Deny two-month ordinary closure at configuration level. A product master cannot publish invalid rate or unlawful tenure, even using import or direct API. Allow inactive draft with validation warnings only. Apply company aggregate deposit capacity on actual receipt, not product creation.
4. Build pure `lib/nidhi/deposits/calculation/` functions: calendar schedule, accrual for principal/time segments, maturity projection, payout schedule, closure quote, RD contributions and retrospective adjustment. Inputs include value dates, version, precision and rate type. Distinguish nominal annual vs periodic/effective rate; don't infer compound basis from label. For simple actual/365 fixed deposit, illustrative interest = principal × annualRate/100 × eligibleDays/365, only if approved; use actual month/365, actual/actual or another convention only as signed. For compounding, use approved period boundaries and posted capitalization. Allocate residual rounding according to explicit policy. Avoid `Number` for financial values. All previews and client views show gross interest, estimated tax if applicable, net payout, assumptions, schedule and as-of date.
5. Build product master UI with existing tables, modal/dialogs, approval badges, preview schedule, help tooltips, comparison to current version and publish history; translate all labels. No generic JSON input for staff. Create synthetic demo versions separately marked `DEMO_ONLY`.

## Client sign-off examples required

12-month FD at 10.25% with monthly payout; quarterly/annual/maturity payout; leap year opening; month-end and holiday; premature closure after 2/3/6/8 months; death exception; daily ₹100 RD and monthly ₹1000 RD; missed/late/advance contribution and partial deposit; rounding and TDS. Receive actual product sheets and signed expected values. Do not make a demo rate a live default.

## Acceptance tests

- Reject 5-month FD, 61-month FD, 11-month ordinary RD, rates above active ceiling, overlapping slabs, stale approval, maker self-approval. Exact valid boundary cases pass.
- Simple synthetic ₹100000 FD 10.25% for 12 equal monthly periods totals ₹10250 gross, with residual rounding handled; non-approved day-count cannot be used live.
- Same inputs/version generate identical schedule; existing account retains prior rate after new version active; DST/UTC conversion does not alter IST calendar date.

## Gate

Approved product master and signed golden calculations. Real account opening remains off until FD/RD phase and regulatory gate pass.
