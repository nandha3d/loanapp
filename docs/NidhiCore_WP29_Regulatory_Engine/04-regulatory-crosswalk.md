# Regulatory crosswalk and clause inventory

N01–N13 remain compatibility categories for existing records, **not MCA rule numbers**. Their labels may remain constant across versions while child clauses, conditions, applicability, and thresholds vary. A policy version should list legal requirements and company terms; a transaction shows evaluations, not all rules by default.

Candidate citation mapping (review against exact archived Gazette text before activation):

| Legacy group | Candidate legal scope | What must be separated |
| --- | --- | --- |
| N01 | s.406; Rules 2, 3A/B, 4, 5, 6, 23A/B | Company declaration, legal form, prohibited actions, operational hold |
| N02 | Rules 6(f),(h), 8, 12(3)–(4) | Member eligibility, guardian exception, KYC evidence |
| N03 | Rules 7, 8(4) | Terms vs actual member paid holdings and transfers |
| N04 | Rules 3(1)(d), 4(1), 9, 11 | Audited NOF, capital and total liabilities |
| N05 | Rule 13(1)–(5) | Selected scheme tenure/rate, external benchmark |
| N06 | Rule 13(6) | Closure conditions, death exception |
| N07 | Rule 14 | Historical base and eligible reserve |
| N08 | Rule 15(1)–(3) | Actual member, default, audited deposit tier and reviewed exposure |
| N09 | Rule 15(4); Rule 20(6)(d) | Collateral type, term, ownership and actual LTV |
| N10 | Rule 16 | Interest spread, class equality, reducing balance |
| N11 | Rules 6, 10 | Statutory branch eligibility distinct from cash/teller authorization |
| N12 | Rules 3, 17–23, applicable Act provisions | Dividend, NPA, auditor/director obligations, reporting |
| N13 | Rule 12 and relevant clause-specific filing/evidence requirements | Disclosure/evidence obligations vs generic security and audit controls |

## Whole-instrument inventory gate

The starter CSV is deliberately a candidate engineering crosswalk, not the completed clause library. Legal team must atomize every sub-rule, clause, proviso, explanation and referenced instrument. Reconcile Rules 1–25 including 3A/3B/23A/23B and any inserted/repealed provisions; include definitions and scope, historical transitions and enforcement/penalty provisions even when no automated transaction predicate is appropriate. For each mark MACHINE, HUMAN, EXTERNAL, MANUAL_MONITORING, NOT_OFFERED, DEFINITION or historical/inapplicable with reason. No law omitted merely because no existing N-group exists. Forms and referenced Act/RBI obligations need their own versioned records. Do not invent a statutory clause for a business convention.

## Command mapping examples (current `policy.ts` baseline, not final legal sufficiency)

| Command | Baseline groups | Required WP29 treatment |
| --- | --- | --- |
| admitMember | N02 | Evaluate eligible person, evidence and applicable membership controls |
| openDeposit | N01,N02,N03,N04,N05,N07,N13 | Evaluate exact scheme, holding, company/branch/legal facts; funding separately |
| acceptDeposit | N01,N02,N04,N07,N13 | Recheck liability and reserve with projected amount; canonical posting |
| approveDepositLimits | N01,N04,N05,N07 | Evaluate the proposed limit and approved financial facts, not loan or dividend rules |
| sanctionSecuredLoan | N01,N02,N03,N08,N09,N10 | Check actual request, audited tier, collateral, default and pricing |
| fundSecuredLoan | N01,N02,N03,N08,N09,N10,N13 | Recheck relevant facts, approvals and settlement evidence |
| repayLoan | N13 | Reviewed existing-obligation route; no broad new-business bypass |

Map all other commands and stages from current source. A group marked not applicable is not a PASS. Where a required fact is missing use REVIEW_REQUIRED/MISSING_EVIDENCE; where historical result is unknown label it UNKNOWN_HISTORICAL. A historical ALLOW only describes the recorded decision; not independent confirmation of legal compliance.
