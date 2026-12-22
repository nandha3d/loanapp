# 13 — Secured lending schemes & loan lifecycle PRD

**Phase 4 | P0 core for approved scope | Proposed | Sandbox only**

## Goal
Support controlled member lending against approved eligible collateral: reviewed lending terms → scheme → application → valuation and custody → independent sanction → confirmed disbursement → collections → settlement and authorized release. Application, sanction and bank disbursement are separate states. No unsecured lending, unsupported asset category, valuation fiction, or automatic collateral disposal.

## 1. Two-level configuration (P4-S21)

| Record | Required fields | Guard |
|---|---|---|
| Lending policy revision | Company/branch, effective period, reviewed applicable rule refs, eligible collateral types, max LTV/haircut/valuation validity, member exposure tier/cap, permitted tenure and pricing/spread, evidence and approval | Compliance/Finance proposes; independent approval; current statutory and financial inputs must resolve |
| Loan scheme version | Stable code/name, parent lending policy, collateral class/scope, dates, principal min/max, tenor/frequency, annual rate and pricing method, LTV within approved restrictions, repayment schedule and allocation order, fees/charges/rounding/late treatment | All terms within effective policy; exact validated method (no hardcoded reducing-balance), no fake evidence hash |
| Security and payout | Valuation basis/time, custody/ownership, lien/legal evidence by type, revaluation/release triggers; bank/teller channel and beneficiary verification | Only permitted security types and settlement methods; cross-product FD lien integration where supported |
| Agreements & servicing | Approved disclosure and agreement, repayment method, foreclosure/closure and exceptional recovery policy, applicable tax treatment, ledger mappings | Exact approved references; independent review and quote sample |

Eligibility, current exposure and pricing evaluation use Phase 1/WP29 reviewed rules; exact tier, spread, permitted collateral and LTV are not statutory defaults in this spec. Determine company-wide outstanding/reserved exposure across branches and apply stricter applicable limits; no new loans against disputed or already encumbered security without approved residual capacity treatment.

## 2. Collateral appraisal and origination (P4-S22–24)
Register exact collateral reference, owner/authorized pledgor, member linkage, category, supporting evidence, valuation currency/method/date/valuer, eligible value/haircut, existing encumbrances, custody status, location/receipt and expiry/review dates. For FD-backed lending, link the exact issued deposit account and available lien value, not merely member balance; coordinate deposit closure/maturity with the lien owner. Validate valuation/scope/ownership and current encumbrance in canonical service. Custody officer records handover and verified receipt. Do not fabricate proof or require unsupported categories.

Member 360 → Initiate Loan: choose effective approved scheme, requested principal/tenure, collateral, borrower and repayment option. Server derives recognized collateral value, LTV maximum, member exposure headroom, pricing/spread, maturity, schedule, fees and net disbursable amount. Show actual blockers, not “approved” from creation. Bind quote to exact inputs, valuation and policy. Record accepted agreement rendering and evidence. Independent sanction reviews member, risk/evidence, amount, policy/quote and exact terms. Return/reject reason required; returned revision invalidates approval. Sanction creates authorized pending disbursement only; no receivable posted until actual authorized settlement.

Recheck member exposure and collateral status under locks at disbursement; confirm exact outbound bank/teller evidence, verified destination, sanctioned amount and approved fee treatment, unique intent. Post canonical journal and activate once; issue loan agreement and schedule with auditable status. Unknown outcome holds rather than repeat disbursement. Failed document generation retries independently of posting.

## 3. Servicing and collateral release (P4-S25–27)
Loan Account 360 shows contractual rate/method/version, principal outstanding, interest accrued/paid, due/overdue, charges, posted repayment allocation, next due and current collateral/liens. Collection quote allocates exact cash per approved ordering (e.g. interest/principal/charges only as configured), differentiates interest-only receipt from principal reduction, validates bank/teller confirmation and posts once. Partial, prepayment, late, missed and reversal recompute outstanding and schedule according to approved contract; no silent rewrite. Adjustment/restructure requires separate approved scope; unsupported methods hold for review.

Foreclosure/settlement: dated quote with principal, accrued interest, lawful approved fees, previous receipts, offsets only if permitted, amount due and validity; confirm independent approval and exact receipt. Loan closure only when all required obligations and pending transactions reconciled. Collateral release separate authorization after confirming no encumbrance/outstanding across linked facilities, identity and physical custody handover/receipt. Record partial release where only reviewed and supported. Stale valuation or deterioration triggers review, not invented seizure. Delinquency/recovery/realization or disposal requires separately approved evidence, notices, applicable authority and accounting; no automatic sale or direct balance write. Collateral and custody history remain immutable.

## 4. Synthetic calculation vectors

| Vector | Assumptions | Expected |
|---|---|---|
| LON-V1 | Approved fixture recognized collateral 100,000, LTV 70%, member headroom 60,000, scheme maximum 80,000 | Maximum 60,000 (min of 70,000, 60,000, 80,000); 60,001 rejected |
| LON-V2 | Principal 60,000, 12% annual, one equal-month reducing-balance accrual, no fee in approved fixture | Gross interest 600; 5,600 receipt under interest-first allocation reduces principal by 5,000 → 55,000 |
| LON-V3 | Following LON-V2, next equal-month 12% on 55,000 | Gross interest 550; interest-only receipt 550 leaves principal 55,000 |
| LON-V4 | Outstanding 55,000 + accrued 550, no fee, permitted payoff, no pending receipt | Settlement due 55,550; after confirmed payment balances zero; release still separate approved action |

Fixtures are arithmetic only, not approved lending rates, LTVs or legal eligibility. Use reviewed rate spread source and effective legal bundle; test actual/365 etc only when method supported. Validate valuation expiry, price/tenure/exposure boundaries, competing liens or sanctioned pending exposures, actual residuals and rounding, repayment reversal and closure. Do not imitate workbook rate buckets as defaults.

## 5. Backend and ledger
Reuse actual lending terms/scheme, application, loan, collateral/custody, payment and journal commands; prior handbook points to `app/nidhi/app/lending/CustomerLendingClient.tsx`, WP19 and integrated lifecycle corrections reports. Confirm tip before changing. Logical actions: draft/validate/submit/review lending terms and scheme; register/verify/revalue collateral; create quote/apply, sanction; stage/authorize/consume disbursement; quote/post repayment; quote/execute settlement; authorize/release collateral; approved correction/recovery. Persist exact policy/scheme/quote/valuation refs, security/lien identity and reservation, workflow intent, sanction payload, actual disbursement/receipt and journal, accrual/repayment allocation, custody and release events. Lock member exposure, collateral encumbrance, settlement and loan rows in deterministic order; recheck at sanction/disbursement/repayment/release as applicable. Prevent competing facilities from pledging the same value beyond approved capacity. Verify collateral and bank line are same exact subject, not same member alone.

Illustrative GL: 60,000 disbursement DR loan principal receivable, CR confirmed bank. Interest accrual 600 DR accrued interest receivable, CR interest income (or canonical approved method). 5,600 repayment DR bank, CR interest receivable 600, CR principal receivable 5,000. No principal reduction on interest-only receipt. Approved fees only per contract and COA; gross/net disbursement and fee reconciliation explicit. Reversal linked to original accounting and allocation, no direct overwrite. Custody movements are distinct from financial events; release has no artificial journal. Reconcile loan subledger, bank, GL, charges, suspense and collateral register.

## 6. Reports and readiness
Lending register and pipeline separate application/sanction/disbursed states; member exposure as-of, collateral valuation expiry and custody inventory, repayment and arrears ageing, interest/principal collections, outstanding liens, foreclosure/recovery holds, reconciled bank and ledger. Scoping/masking enforced. J4–J7 and all enabled chapter 13 criteria pass with evidence. Existing member without eligible collateral remains correctly blocked until actual verified synthetic fixture supplied. Handbook checks 13-01–03.
