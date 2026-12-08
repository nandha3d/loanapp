# NidhiCore V4.1 customer readiness

Date: 2026-12-08

Decision: **NO-GO for integration merge, customer UAT signoff, hosted deployment, and production financial execution.**

## Repository and verification

- V4 integration base: `ce178a05c2c8e510456834f2acc77daa1d645307`. Canonical release branch: `nidhi-care` at `9bd67a758ca912d04ccd3ebcb5013a00d7f5cf08`. [Integration baseline failure](https://github.com/nandha3d/loanapp/actions/runs/48022194500)
- Corrective branch: `fix/nidhi-v4-final-customer-readiness` into `integration/nidhi-v4-customer-product`. The draft PR shows the current corrective head and all check runs. Independent review and owner merge authorization are pending. [Draft PR #32](https://github.com/nandha3d/loanapp/pull/32) · [Current checks](https://github.com/nandha3d/loanapp/pull/32/checks)
- First corrective head `619d0e9a1d3ad80f1761844ccff3c34ab4eae59e` passed both hosted checks. This includes 20 migrated ledger tests, the Developer 2 scenario, the Chromium suite including rendered membership evidence review, provisioning, and Flutter checks. This result applies to that head. [Exact-head integration check](https://github.com/nandha3d/loanapp/actions/runs/48034995729) · [Companion PR check](https://github.com/nandha3d/loanapp/actions/runs/48034995699)
- Local baseline calculations passed 185/185 before and after the first corrective changes. The standard backend suite and six-locale checks passed. Prisma generation hit a Windows engine lock in the active checkout and passed in the isolated checkout. The isolated migrated browser run on `eff99ff4` passed 1/1 on 21 migration files with zero schema drift. A local run on `619d0e9a` timed out opening the synthetic staff invitation reset page. Hosted CI passed that same head.
- The hosted migration runner builds a disposable database from the supported base schema, applies the 21 Nidhi SQL files, and checks Prisma drift. It supplies fresh databases for each suite. A live-data upgrade rehearsal with representative customer records and rollback or recovery verification remains open. No migration was added or edited.

## Work packages

| Requirement | Result | Evidence and remaining work |
| --- | --- | --- |
| F01 Policy evidence | Partial | [Policy decision service](../../../lib/nidhi/customerPolicyDecision.ts) uses immutable evidence submissions and separate checker attestations. Maker input starts blank and unresolved. Execution rechecks the attesting checker and current intent. Membership, deposit eligibility, scope, repayment allocation and selected evidence are derived from canonical services. The complete rule-by-rule source catalogue, objective validation for every target, and all 31 negative contracts remain open. |
| F02 Reports | Partial | [Customer CSV generator](../../../lib/nidhi/customerReports.ts) applies branch/company authority and protects against spreadsheet formulas. [Effective principal reader](../../../lib/nidhi/reports.ts) uses dated funding, repayments and reversals. Mutable registers enforce today's date. Historical overdue, NPA, collateral classification, complete deposit statements and all catalogue reconciliation cases remain open. |
| F03 Approvals | Partial | [Generic review](../../../lib/nidhi/approvals.ts) validates supported resources and authority in the update transaction. A pending-state transition writes one audit entry. Developer 2 races two distinct checkers and verifies no journal activity. Generic reviews record acknowledgment or rejection. Canonical workflows continue to use their own executable intents. Rendered generic review and execution coverage remains open. |
| F04 Customer operations | Partial | RD quote, accrual correction, verified original-depositor claim, maturity forecast, product/limit administration, withholding, combined bank debit settlement/return, synthetic statements, posted journal reads and period controls have customer bindings. Boundary coverage is in the [action matrix](../../NidhiCore_V4_Customer_Product/UI_API_TRACEABILITY_MATRIX.md). Teller vault movement needs approved separate vault and drawer posting legs. Agent handover acknowledgment and share redemption still need customer workflows. Financial statements need signed mappings. |
| F05 Browser journeys | Partial | B03 membership request, evidence review and approval use rendered controls with a persisted membership assertion. B13 adds rendered synthetic statement validation, staging and checker confirmation, with a database assertion that confirmation leaves the line unmatched and produces no event. Existing Playwright API and service coverage remains useful. Full B01–B16 rendered lifecycle coverage and independent ledger assertions remain open. |
| F06 Release gates | Partial | Draft PR and a verified earlier corrective SHA exist. Later-head build, migration, browser, and Flutter evidence is tracked by PR checks. The hosted browser job uploads synthetic screenshots. Integration and release approval remain open. |

## Policy evidence catalogue

| Rules | Source and authority |
| --- | --- |
| N01 | Signed legal-entity eligibility and effective approved policy. Manual verifier checks signed applicability. |
| N02–N03 | Scoped CIF, verified KYC, current membership and approved share terms. Admission checks age and introducer. Domain commands enforce current holdings and eligibility. External exceptions require signed evidence. |
| N04–N05, N07 | Approved statutory inputs, liability capacity, published deposit terms and reserve requirements. The signed CA/CS limits and rate schedule supply manual evidence. |
| N06 | Stored settlement quote, approved closure terms, authoritative cutoff and outstanding liabilities. Deceased and disputed exceptions require a separate approved route. |
| N08–N10 | Canonical lending quote and scoped collateral records. Use approved lending terms, rates and ownership. Audited exposure limits and security/title documents require attestation. |
| N11 | Authorized branch and signed field-collection terms. Customer field-deposit expansion remains gated. |
| N12 | Effective share register, entitlement snapshot and independently reviewed resolution, statutory and profit evidence. |
| N13 | Scoped service records, consent or disclosure evidence, and exact original transaction or bank evidence. A manual verifier checks documents the application cannot independently authenticate. |

| Current customer policy targets | Applicable rules and authoritative inputs |
| --- | --- |
| admitMember, verifyNominees, approveShareTerms, shareSubscription, shareAllotment, transferShares, exitMembership | N02, N03 or N13 per command. Member, nominee revision, terms, application, share register and scoped exit data. |
| declareDividend | N12 and N13. Effective shareholding entitlement and signed resolution or ledger intent. |
| approveDepositLimits, publishDepositProduct, openDeposit, fundFixedDeposit, postRdReceipt | N01–N05, N07 and N13 as applicable. Approved limits/version, effective terms, nominee revision, member eligibility, account and canonical receipt allocation. |
| accrualCorrection | N13 or the applicable deposit acceptance rules. Canonical quote and affected receipt/reversal/accrual intervals. |
| approveSettlement, settlementLiability, maturityPayout, unclaimedClaim | N06 and N13 for closure; renewal uses N01–N05, N07 and N13. Settlement liability, reservation, exact payout, signed authority and claimant bank evidence. |
| sanctionLoan, fundLoanApproval, fundLoanLedger, settleLoan | N01–N03, N08–N10 and N13 as applicable. Current quote, lending terms, scoped collateral record, funding evidence and actual release eligibility. |
| collectionLoanRepayment, reverseEvent, chequeClear | N13. Scoped allocation, original immutable event, pending instrument, bank and replay evidence. |
| dayClose, dayReopen | N13. Scoped open or locked teller session and exact denomination breakdown or reopening reason. |
| approvePayoutBatch, confirmPayoutAttempt, recordPayoutOutcome, bankSplitSettle | N13 and N12 for dividend variants. Current batch intent, attempt state, scoped bank line, immutable obligation and resolution evidence. |

## Report semantics

| Customer report code | Authority | Effective data |
| --- | --- | --- |
| MEMBER_REGISTER | Branch reviewer | Current membership and KYC register with masked phone. |
| SHARE_ALLOTMENT_AND_TRANSFER | Branch reviewer | Current register. Shows allotment activity and current transfer status. |
| DIVIDEND_REGISTER | Entity checker | Current declaration register. Dividend settlement uses the separate financial events. |
| FD_RD_DEPOSIT_LEDGER | Branch reviewer | Current contract register. Amount and rate are contract terms. |
| LOAN_OUTSTANDING_AND_OVERDUE | Branch reviewer | Posted secured-loan principal as of the India business date. Later reversals do not change the earlier report. The export is labeled as principal. Dated arrears and overdue are still open. |
| GOLD_CUSTODY_AND_VALUATION | Branch reviewer | Current Nidhi-linked gold custody and valuation register. |
| NPA_AND_PROVISIONING | Entity checker | Current secured portfolio classification. Dated requests are unavailable. |
| TELLER_DAYBOOK_AND_HANDOVER | Branch reviewer | Current teller session register. Historical handover reconciliation is open. |
| GL_TRIAL_BALANCE_AND_REC | Branch reviewer | Scoped posted journals through the selected business date, including historical activity for inactive chart accounts. |
| NDH_3_HALF_YEARLY_WORKPAPER | Entity checker | Existing dated statutory workpaper. Uses approved statutory inputs where present. Some fallback operational figures need historical reconstruction and reconciliation. |
| RULE_14_RESERVE_SNAPSHOT and compliance | Entity checker | Existing dated compliance workpaper. The evidence and review reasons remain visible. Full historical policy and operational reconciliation is open. |

CSV is generated in memory. The report gate protects governance downloads and the finance trial balance CSV. A branch grant alone cannot provide entity report access. CSV exports use private no-store responses. The governance download audit records the report, date and selected branch.

## Remaining acceptance

| Gate | Decision and dependency |
| --- | --- |
| Corrective PR | Draft. Close engineering gaps and required journeys, confirm latest base integration and exact-head checks, then obtain independent review and owner authorization. |
| Integration and local acceptance | NO-GO. Require an authorized merge, green post-merge checks, and customer acceptance of synthetic local workflows with documented exclusions and reconciliations. |
| Release PR into `nidhi-care` | Deferred to a separate owner decision. |
| Hosted UAT and live execution | NO-GO. Require signed product, statutory, accounting and legal policy, bank/Tally acceptance, clean and upgrade migration evidence, access governance, backup and recovery verification, and explicit operation-level authorization. |
| Flutter product expansion and member self-service | Excluded by explicit scope. Existing Flutter checks remain part of compatibility validation. |
