# 02 — Regulatory rules, policy versions and governance

**Depends on:** 01. **Output:** fail-closed legal-policy service; signed legal status needed for live operation.

## Legal basis and unresolved issues

The client is described as a Nidhi established in 1992. Confirm legal identity (CIN, actual date of incorporation, Gazette notification/NDH-4 or legacy declaration, current compliance status, any RBI CoR and restrictions). Nidhis are governed principally by MCA Companies Act §406 and Nidhi Rules; notified categories receive RBI exemptions. Do not assume an ordinary NBFC-D regime or RBI gold-loan/penal-charge directions automatically apply. Verify current amendments and exemptions against original Gazette/MCA/RBI with the client's company secretary (CS) and CA. If the client is a different regulated entity, stop and create a distinct policy specification. No regulatory certification implied.

## Policy register (candidate rules, subject to signed applicability)

| ID | Rule source | Candidate behavior |
|---|---|---|
| N01 | 3A/3B/23A; 2022 amendment | Verify declaration/compliance; prohibit fresh deposits and new loans where statutory bar applies. Never block lawful repayment/withdrawal purely because origination is disabled. |
| N02 | 6, 8, 15 | Member-only operations, no unrestricted unsecured loans, no body corporate/trust members; minors cannot be members; guardian-member deposit exception requires approved distinct workflow. No current accounts, chit/hire purchase business or public solicitation. |
| N03 | 7, 8(4) | Applicable equity nominal value, minimum holdings and transfer restriction; check grandfathering for 1992 entity. No share issue service charge. |
| N04 | 4, 8, 9, 12 | Monitor paid-up equity ₹10 lakh, members 200 subject to permitted exceptions, NOF ₹20 lakh, aggregate deposit ceiling 20× NOF using statutory calculation; confirm member/entity history and reference periods. |
| N05 | 13 | FD 6–60 months, RD 12–60 months; mortgage-linked RD exception requires sign-off. FD/RD interest capped at RBI-linked public deposit ceiling (currently 12.5% in cited FAQ; verify effective direction). |
| N06 | 13(6) | Ordinary withdrawal prohibited within 3 months; after 3 months up to 6 months no interest; later premature closure uses elapsed-tenure rate minus 2 percentage points. Exact boundary, payout recovery, floor and death exception require signed examples. |
| N07 | 14 | Unencumbered eligible term-deposit reserve ≥10% of outstanding deposits on last working day of second preceding month. Temporary withdrawal only under documented RD approval conditions. |
| N08 | 15 | Individual member loan cap from latest audited annual deposit band: ₹2L below ₹2cr, ₹7.5L above ₹2cr and below ₹20cr, ₹12L above ₹20cr and below ₹50cr, ₹15L above ₹50cr. Exact equality boundaries not resolved by literal text; hold approval until CS supplies interpretation. Apply 50% cap if preceding three FY not continuously profitable; restrict further loans to defaulters. First-named joint shareholder rule. Aggregate exposure interpretation signed. |
| N09 | 15, 20 | Permitted pledged securities only; gold/silver/jewellery 1 year max, LTV 80%; property 50% individual LTV, 7 years max, portfolio restriction with registered-mortgage exception; pledged FD term ≤ unexpired term, security maturity limits as applicable. |
| N10 | 16 | Annual loan rate ≤ highest deposit rate +7.5 percentage points, reducing balance, same rate for same class; display all class rates at office/branches. No unapproved rate hike after due date. |
| N11 | 10, 6(k) | Branch opening/closure controls; no deposit mobilisation incentive/brokerage. 2022 rule 10(7) restricts other operating places; field deposit collection requires written legal opinion before enabling. |
| N12 | 18, 20–22 | Dividend ≤25% per FY; asset classification/provisioning and interest recognition rules; NDH-3 within 30 days of each half-year; auditor certification. |
| N13 | 6(l), 11–12 | No bank borrowing for on-lending to members; disable bank repledge pending legal approval. Deposit applications, introduction, disclosures, receipts, nominee and repayment controls. |

Sources: see 00. Candidate rules are not hardcoded in controllers. Current ceiling, law effective dates, legacy exemptions, and client-specific restrictions need evidence and reviewer sign-off. Tax, PMLA/AML, CKYC, Aadhaar, privacy/DPDP, electronic records and cash restrictions: CA/legal determines applicability and correct effective dates, threshold aggregates and workflows. Do not assert bank-grade/ RBI KYC duties absent applicability analysis.

## Implementation steps

1. Propose `LegalEntityProfile`, `PolicyVersion`, `PolicyRule`, `PolicyEvidence`, `FinancialComplianceSnapshot`, `ComplianceDecision`, and scoped `ApprovalRequest` extension. Version stores legal regime, source links/sections, effective date, validated parameters, reviewer, approver, evidence hash, status, superseded version; immutable once active. Preserve signed copies privately; don't put customer documents in Git.
2. Separate statutory policy from business product configuration. Admin can propose product parameters within active policy; cannot override prohibitions or change legal parameters unilaterally. Legal policy updates require independent authorized approval and recorded evidence; restrict access from ordinary Super Admin. Future effective versions do not retroactively rewrite accounts.
3. Define `evaluate(command, context, facts, asOf)` returning `ALLOW|DENY|REVIEW_REQUIRED`, stable reason codes, rule version, facts/snapshot references and disclosure. Missing or stale facts fail closed for origination. Recompute inside write transaction; use legal-entity guard/locking for aggregate capacity. Preview never grants execution. Distinguish opening, contribution, renewal, disbursement, repayment, payout, closure, transfer and recovery. Legal blocks must route existing member obligations to a lawful settlement workflow, not trap funds.
4. Wire policy into product publication, share allotment/transfer, account opening, deposit acceptance, loan sanction and funding, cash collection authorization, payouts, overrides, import activation and jobs. Add immutable audit/approval records and concurrency-safe capacity checks. Monitor current and audited snapshots separately. Aggregate all branches with dedicated authorized scope.
5. Add policy approval UI, exception workbench and safe notifications. Statutory blocks are not admin-waivable. Business exceptions only with rule-authorized approver, reason, expiry, amount cap. Maker != checker enforced by identity at execution and API; reject self approval even with multiple roles.
6. Establish client decision register: legal status; current audited deposits/NOF/3-year profits; member exposure bands; permitted securities; branch approvals; share legacy exemption; rate schedules and historic versions; loan 7th-day rule; deposit field collection; tax and cash controls; KYC providers; retention. Each item gets owner, document, status, test fixture and disabled capability.

## Acceptance tests

Test below/equal/above all signed thresholds, missing stale evidence, concurrency across branches (two otherwise-valid deposits cannot exceed aggregate limit), exact three/six-month dates, non-member/guardian exceptions, unauthorized approval and expired policy. Test that a prohibited fresh loan is rejected via all channels and valid repayments/settlements are not indiscriminately blocked. Log no sensitive data in denial payload. Policy version remains reproducible for historical records.

## Gate

Policy tests pass with synthetic signed fixtures. Production origination flags remain disabled until client CS/CA and management sign the applicability matrix. Keep unresolved rules as REVIEW_REQUIRED; do not invent a fallback.
