# 10 — Fixed Deposit schemes & account lifecycle PRD

**Phase 4 | P0 core | Proposed | Sandbox only**

## Goal and boundary
A product Maker configures an FD scheme once; eligible members open separate funded contracts at immutable accepted terms. Staff can manage cumulative and periodic payout products only where the canonical engine and reviewed policy support them. No generic mutable deposit balance, unapproved top-up/part-withdrawal, or real payout. Chapter 08 controls limits and capacity; 09A–C govern withholding, closure and agreements. Chapter 13 owns any collateral lien.

## 1. Scheme builder and field validation

| Step | Required fields | Acceptance behavior |
|---|---|---|
| Basics | Stable scheme code, display name, kind FD, version, branch coverage, effective from/through, purpose | Unique scoped code/revision, non-overlap dates; future approval not immediate availability |
| Amount/tenure | Minimum/maximum amount, increments if configured, permitted terms in months, bands | Positive valid decimals; within effective reviewed statutory and internal bounds; complete supported ranges |
| Rates/calculation | Annual percentage, amount/tenure band axes/inclusivity, engine method, day basis, rounding/stub policy | Exactly one band per valid input; no gaps/overlap; unsupported combination held |
| Payments/calendar | Lump-sum initial funding, payout frequency/mode (maturity or reviewed periodic), due dates, holidays, destination | Only tested payout frequencies; calendar version required; no implicit top-up or double-interest at maturity |
| Closure/maturity | Exact Phase 3 closure version, permitted instructions, claim/lien behavior, renewal path | Applicable effective approved references; no hardcoded placeholder IDs |
| Eligibility/documents | Member/qualifying share requirements via Phase 2, nominee/joint options supported, tax matrix and disclosure templates | Exact version and applicability; no generic boolean consent |
| Review | Worksheet/sample quotes, policy evaluation, supporting approvals, comparison to prior revision | Server recompute and immutable submission; Checker approves/returns/rejects with reason |

Rates are annual percentage points. Frequency does not change the rate unit. Do not convert a workbook's “Monthly Interst 10.25%” into either a monthly rate or approved annual rate. Require signed clarification and policy fit; existing fixture with 8% cap must reject 10.25% candidate. Review effective dates and branch scope at quote, approval and funding. Scheme retirement prevents new accounts, not contractual servicing.

## 2. Operator journey and screens

P4-S02–05: Open catalogue, create or clone FD, save draft progressively, preview representative min/max amounts/terms, show selected band and source version. Review before/after and policy diagnostics in P4-S05. Publish after approved effective date.

P4-S06–10: From Member 360, choose Open Fixed Deposit. Keep exact member and branch. Show only eligible FD schemes; if none, provide role-aware setup link without selecting RD. Quote with amount, tenure, opening date and allowed payout instruction. Show contracted principal, annual rate, calculation method, maturity date, gross interest schedule, indicative tax or unresolved status, projected maturity vs periodic payments. Record nominee/claim and destination evidence and exact accepted disclosure artifact. Changing amount/date/term/member/version/instruction invalidates quote and consent. Submit; separate Checker sees exact application/quote and eligibility diagnostics. Approval leaves pending funding; create exact incoming payment intent. Confirm and consume evidence once through canonical ledger/service. Activation produces receipt, account and certificate issuance state. Retry failed certificate without refunding/reposting.

P4-S11/14–16: Account 360 displays immutable terms, opening receipt, payout schedule, accrued vs actually paid, principal, tax, maturity instruction, liens and authorized next action. Interest centre shows due/accrued/unpaid vs paid; authorized scheduler or operator accrues and stages exact payout. Maturity/closure quote uses applicable reviewed rules, elapsed time, interest paid/accrued, gross, tax and net. Block unsupported part closure/top-up. Death/exceptional claims use dedicated evidence and independent review. At normal maturity pay remaining due once or authorized renewal with new version and linked settlement, not edit old principal/rate. Unclaimed liability remains traceable until authorized settlement. Reissue/cancel certificate only with authorized versioned history.

## 3. Calculation vectors (illustrative synthetic acceptance only)

| Vector | Reviewed fixture assumptions | Expected gross arithmetic |
|---|---|---|
| FD-V1 | 50,000 INR, 12 months, 8% annual, simple equal-month, maturity payout | 4,000 interest; 54,000 principal + interest |
| FD-V2 | 100,000 INR, 12 months, 10.25% annual, simple equal-month periodic payout, fixture policy allows | 854.166… monthly unrounded; total gross 10,250 after residual rounding; maturity principal 100,000 if all interest paid |
| FD-V3 | 10,000 INR, 8% annual, 31 eligible days, simple actual/365 | 67.9452… → 67.95 if paise half-up at event |
| FD-V4 | FD-V1 with 1,000 INR previously paid interest; no tax in explicitly approved synthetic fixture | Remaining maturity settlement 53,000; gross interest lifetime 4,000, not 5,000 |

Use only supported reviewed method combinations, dates and day count. Equal-month vectors are conditional test requirements, not proof engine supports them. Quarterly compounding or stub periods require separately signed vectors and exact calendar; block unsupported methods until tested. Test amount/tenure band edges, end-of-month and leap day, residual paise, quote expiry, prior interest and closure boundaries. Real withholding must follow Phase 3 applicable rules, not a constant demo rate.

## 4. Backend and accounting

Reuse deposit product/revision, deposit account, application, quote and existing funding/accrual/settlement services. Earlier specification identifies `lib/nidhi/deposits/terms.ts`, `products.ts`, `calculation.ts`, `policyRevisions.ts`, `app/nidhi/app/deposits/DepositSetupWorkspace.tsx` and `OpenDepositWizard.tsx`. Confirm current paths and command discriminants. Logical actions: save/preview FD draft, submit/review/publish, quote/apply, approve opening, stage/confirm/fund, accrue, quote/pay interest, quote/execute closure, renew, issue document. Bind every action to exact subject and revision. Persist engine version, band, schedule, quote and policy refs; use Phase 3 consent and document issuance. Lock capacity, account and intent; reject wrong-kind, cross-member, stale/replayed or out-of-scope requests.

Illustrative GL intent (account names map to canonical COA; no independent journal writer): funding 50,000: DR confirmed bank/teller, CR FD liability; accrued interest 4,000: DR interest expense, CR interest payable. Settlement with withholding T per applicable reviewed policy: DR principal/interest payable, CR cash/bank net and CR withholding payable T; gross = net + T. Previously paid interest must not be paid again. Reversal/correction references original event with authorized adjustment and open period. Reconcile principal liability, accrued/payable/paid interest, receipts, tax and bank settlement.

## 5. Reporting and release gate

FD register: scoped as-of principal, effective version, account status, maturity, accrued/paid/net tax and exact receipt/certificate refs. Portfolio aggregates distinct FD accounts, not member-level mutable principal. Exceptions: pending funding, unknown bank outcomes, over-limit, held claims, failed issuance. Provide reconciliation by branch and company. Test J1, J5, J6 and J7; all chapter 10 ACs must pass before FD Ready. Preserve old version and source evidence. See companion stories and handbook checks 10-01–03.
