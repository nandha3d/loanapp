# 11 — Recurring Deposit schemes & account lifecycle PRD

**Phase 4 | P0 core | Proposed | Sandbox only**

## Goal and boundary
Build approved RD schemes with tested scheduled cash flows and actual receipt allocations. Reconcile the client's maturity chart without silently replacing the canonical calculation. Multiple independent contracts per member are permitted subject to approved policy; future instalments are not cash or posted liability. Phase 3 supplies limits, withholding, closure and disclosures.

## 1. Product configuration and validation

| Step | Required fields | Guard |
|---|---|---|
| Basics | RD code/version, branches, availability dates | No overlaps; independent approval |
| Contribution & tenure | Min/max periodic instalment, increment, term/allowed terms, frequency, count | Positive supported ranges; within approved policy; if frequency unsupported, hold |
| Calculation | Annual rate bands, method, day count, rounding/stub and payout | Complete non-overlap bands; tested RD combinations only; older engine supported actual/365 and maturity payout only, verify tip |
| Schedule | First contribution (opening or approved later trigger), regular due-date rule, weekend/holiday adjustment, month-end, grace | Versioned calendar; stable due indexes; explicit boundary rules |
| Collection | Early/late/partial/missed flags, where allowed penalty/grace and allocation priority | Explicit approval; no assumed receipts, no invented penalty or acceptance |
| Settlement | Tax, closure, maturity and renewal instructions; eligibility and document refs | Covered effective Phase 3 policy; preserve actual contribution interest trace |
| Chart/review | Staged import provenance and comparison vectors, variance decisions | Unsupported or unexplained advertised maturity values block publication |

## 2. Chart import and reconciliation (P4-S04)

The earlier anonymized workbook analysis identified 13 contribution rows × 3 rate/tenure columns (39 expected-maturity cells). Preserve the source sheet/cell and file digest, normalize numeric INR, percentage-formatted cells (0.09 as 9%), term and source precision; reject malformed values and duplicate keys. Import only the non-personal chart as staging; no member accounts or terms activated. Show source, engine output, signed variance, method/date assumptions and status. Finance records explanation and accepted disposition; Checker reviews. No silently chosen multiplier, interpolation or formula fitted to chart. If client approval specifies a table-based method, implement only as explicit reviewed/tested calculation mode with exact cash flows, supported rows/rates, actual receipt, tax and closure behavior. Otherwise chart is expected-output comparison only.

| Monthly contribution INR | 12m / 9% source | 24m / 10% source | 36m / 11% source |
|---:|---:|---:|---:|
| 100 | 1260 | 2664 | 4274 |
| 200 | 2520 | 5328 | 8548 |
| 300 | 3780 | 7992 | 12822 |
| 400 | 5040 | 10656 | 17096 |
| 500 | 6300 | 13320 | 21370 |
| 1000 | 12600 | 26640 | 42740 |
| 1500 | 18900 | 39960 | 64110 |
| 2000 | 25200 | 53280 | 85480 |
| 3000 | 37800 | 79920 | 128220 |
| 5000 | 63000 | 133200 | 213700 |
| 10000 | 126000 | 266400 | 427400 |
| 15000 | 189000 | 399600 | 641100 |
| 20000 | 252000 | 532800 | 854800 |

Not a publishable rate grid. Source account row with 50,000/month × 36 and 213,700 maturity is inconsistent: scheduled principal alone 1,800,000. Quarantine, do not auto-correct to 5,000 or extrapolate as a contractual amount.

## 3. Account creation and daily operation

P4-S06/08/09/10: Select RD type and exact member. Quote instalment, dates, tenure, approved band and contribution calendar. Show total scheduled contributions (not received), illustrative on-time maturity and conditional tax. Display due schedule and accepted terms; re-quote and renew consent on changes. Independent approval remains pending first contribution until required exact receipt settles; create account/schedule per canonical transition. Generate unique RD passbook/contract with actual due and receipt history. Do not use fallback FD product.

P4-S12/13: RD portfolio and Account 360 filter by exact account number/member/branch; display next due, paid/remaining, arrears, actual principal, projected maturity under disclosed assumptions, and actual receipts. Maker selects due allocation, amount, channel/date, preview ordering and permissible parts; submit where policy requires Checker. Confirm payment once. Early/late/partial/missed behavior must follow pinned policy and current applicable rules. Missed dues remain unpaid (not synthesized cash); reversal links original receipt, undoes associated allocations through canonical ledger and recalculates state without deleting history. Different RD accounts for same member cannot share payment intent. Date/calculation correction requires approval, explicit reconciliation and trace.

P4-S14–16: At maturity or permitted closure use actual validated contribution dates/amounts, applicable closure/withholding, prior interest and verified destination. Show gross/net and unpaid instalments; do not simply pay imported advertised maturity for missed/late contributions. Renewal is a new contract using permitted settled proceeds and current reviewed scheme; separate unclaimed liability, claims and lien handling.

## 4. Calculation and allocation vectors

| Vector | Fixture | Expected |
|---|---|---|
| RD-V1 | 1,000/month × 12 | Scheduled 12,000; after first receipt posted principal 1,000, 11 due remain |
| RD-V2 | 1,000 × 12, 9% simple equal-month, first at opening, all on time | Interest 1,000 × .09 × (12+…+1)/12 = 585; calculated 12,585 vs chart 12,600, variance source minus engine +15 |
| RD-V3 | Same illustrative equal-month method, 1,000 × 24 at 10% / 1,000 × 36 at 11% | 26,500 / 42,105 calculated vs chart 26,640 / 42,740; +140 / +635 variance |
| RD-V4 | Approved partial allocation against 1,000 due; receipts 400 then 600 | Part paid 400/remain 600, then paid 1,000; exact two receipts, replay adds nothing |
| RD-V5 | One 1,000 opening receipt; second missed; third received 1,000 | Posted principal 2,000, remaining dues per approved allocation; no fabricated second payment |

V2–V3 are conditional comparison arithmetic, not approved RD engine mode or rate. Actual/365 vectors use explicit dates; no equal-month mode enabled until implemented and verified. Golden vectors cover month-end, leap day, holiday shift, same-day multiple receipts, late interest basis, partial, missed, reversal and early closure.

## 5. Backend and accounting
Reuse deposit scheme/version, quote/opening, contribution and schedule services, existing `quoteRdReceipt`, `postRdReceipt` and `reverseDepositContribution` intents subject to current source confirmation. Maintain immutable contractual dues, separate posted receipt allocations and reversal lineage; persisted allocation sum must equal receipt amount (or documented approved suspense handling). Scope account and payment IDs to company/branch; use row locks on due/receipt/capacity. Quote/apply both bind contribution amount/term, first date, calendar, member, policy and disclosure. At subsequent receipt recheck aggregate liability and any applicable current rules. Future instalments may count in reservations only under reviewed Phase 3 capacity semantics; do not double count reservation and posted liability.

Illustrative GL: paid 1,000 DR confirmed bank/teller, CR RD liability 1,000. No journal for future 11,000 schedule. Accrue interest from actual eligible cash flows; settlement DR posted principal and accrued interest, CR net settlement and applicable withholding payable. Reversal linked to original receipt and allocation. Ledger, receipts, actual contribution totals, due schedule, accrual and tax reconcile. Treat unknown payment outcome as reconciliation hold.

## 6. Reports and exit
RD register, due/overdue ageing, collections by branch/channel/business date, allocation reconciliation, chart discrepancies, projected vs actual maturity, receipt/passbook and interest/settlement exceptions. Show as-of semantics and masked member fields. J2, J5, J6, J7 and all chapter 11 ACs required; record unresolved chart cases as publication blockers where advertised terms affected. Handbook checks 11-01–03.
