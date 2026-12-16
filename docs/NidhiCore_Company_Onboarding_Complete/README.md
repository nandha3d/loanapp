# NidhiCore Finance — Company setup & operations handbook

**15 December 2026 | audited source baseline `ed08103a` | Sandbox only / production NO-GO**

This pack follows the requested onboarding sequence, splitting tax, closure and disclosures into three independent chapters. Every chapter includes a Mermaid flowchart in Markdown, a graphical flowchart in Word, prerequisites, navigation, role-by-role actions, expected outcomes, verification checks and evidence gaps.

## How to use

Start with 01–07; 02 and 03 exchange audited inputs, and 04 depends on 03 and the approved calendar. Then configure 08–09 and the required schemes (10–13). Review 14 before running 15. Existing approved records should be reused, not duplicated. Use separate Maker and Checker sessions. Do not use real member identity data or real funds in a sandbox.

## Evidence legend

- **Screenshot observed:** visible user-provided local UI only, not a verified database or journal.
- **Source confirmed:** inspected remote source at the pinned baseline; not a new execution.
- **Reported:** repository test/evidence report describes earlier tests; not independently rerun.
- **NOT RUN:** proposed verification checklist awaiting actual execution.

## Master onboarding flow

```mermaid
flowchart TD
    A[01 Company legal profile] --> B[02 Statutory applicability and policy]
    B --> C[03 Audited financial inputs and NOF]
    C -. Reconcile audited inputs .-> B
    C --> D[04 Rule 14 reserve]
    D --> E[05 Branches and staff]
    E --> F[06 Bank and accounting]
    F --> G[07 Membership and share policy]
    G --> H[08 Deposit policy and limits]
    H --> I[09A Tax / 09B Closure / 09C Disclosures]
    I --> J[10 FD schemes]
    I --> K[11 RD schemes]
    I --> L[12 Savings schemes if enabled]
    I --> M[13 Secured lending schemes]
    J --> N{14 Applicable readiness gates met?}
    K --> N
    L --> N
    M --> N
    N -->|No| O[Resolve missing evidence or configuration]
    O --> N
    N -->|Yes, sandbox scope only| P[15 Daily member operations and UAT]
    P --> Q[Reconcile and retain test evidence]
```

## Chapter list

| Chapter | Markdown | Word | Current evidence |
|---|---|---|---|
| 01. Company registration & legal information | [MD](markdown/01_company_registration_and_legal_information.md) | [DOCX](word/01_company_registration_and_legal_information.docx) | SOURCE CONFIRMED — Local company profile not independently verified |
| 02. Statutory applicability & regulatory policy | [MD](markdown/02_statutory_applicability_and_regulatory_policy.md) | [DOCX](word/02_statutory_applicability_and_regulatory_policy.docx) | MISSING in latest local readiness screenshot — Source reviewed |
| 03. Audited financial inputs & NOF | [MD](markdown/03_audited_financial_inputs_and_nof.md) | [DOCX](word/03_audited_financial_inputs_and_nof.docx) | MISSING approved profile / unverified statutory inputs in screenshot |
| 04. Statutory reserve verification (Rule 14) | [MD](markdown/04_statutory_reserve_verification_rule_14.md) | [DOCX](word/04_statutory_reserve_verification_rule_14.docx) | NEEDS_RECONCILIATION in latest screenshot — Readiness defect confirmed |
| 05. Branches & staff authority | [MD](markdown/05_branches_and_staff_authority.md) | [DOCX](word/05_branches_and_staff_authority.docx) | SOURCE CONFIRMED — Head Office present; other branch/authority checks pending |
| 06. Bank accounts & accounting configuration | [MD](markdown/06_bank_accounts_and_accounting_configuration.md) | [DOCX](word/06_bank_accounts_and_accounting_configuration.docx) | ACTIVE in screenshot: Bank 2, COA 17/17, period open |
| 07. Membership & share policy | [MD](markdown/07_membership_and_share_policy.md) | [DOCX](word/07_membership_and_share_policy.docx) | ACTIVE in screenshot; manual 15-share transaction observed |
| 08. Company deposit policy & limits | [MD](markdown/08_company_deposit_policy_and_limits.md) | [DOCX](word/08_company_deposit_policy_and_limits.docx) | MISSING in latest readiness screenshot |
| 09A. Withholding tax policy | [MD](markdown/09A_withholding_tax_policy.md) | [DOCX](word/09A_withholding_tax_policy.docx) | NEEDS_RECONCILIATION (combined row) — Synthetic no-withholding |
| 09B. Premature closure & maturity policies | [MD](markdown/09B_premature_closure_and_maturity_policies.md) | [DOCX](word/09B_premature_closure_and_maturity_policies.docx) | SOURCE CONFIRMED — Separate readiness not implemented |
| 09C. Customer disclosures & documents | [MD](markdown/09C_customer_disclosures_and_documents.md) | [DOCX](word/09C_customer_disclosures_and_documents.docx) | PARTIAL — Scheme disclosure inputs exist; independent readiness missing |
| 10. Fixed Deposit schemes & account lifecycle | [MD](markdown/10_fixed_deposit_schemes_and_account_lifecycle.md) | [DOCX](word/10_fixed_deposit_schemes_and_account_lifecycle.docx) | MISSING active FD in screenshot — DEP implementation reported |
| 11. Recurring Deposit schemes & account lifecycle | [MD](markdown/11_recurring_deposit_schemes_and_account_lifecycle.md) | [DOCX](word/11_recurring_deposit_schemes_and_account_lifecycle.docx) | MISSING active RD in screenshot — DEP implementation reported |
| 12. Savings schemes & account lifecycle | [MD](markdown/12_savings_schemes_and_account_lifecycle.md) | [DOCX](word/12_savings_schemes_and_account_lifecycle.docx) | PARTIAL — Savings quick drawer exists; scheme configuration not confirmed |
| 13. Secured lending schemes & loan lifecycle | [MD](markdown/13_secured_lending_schemes_and_loan_lifecycle.md) | [DOCX](word/13_secured_lending_schemes_and_loan_lifecycle.docx) | SOURCE CONFIRMED — Current member lacks eligible collateral in prior screenshot |
| 14. Operational readiness & release handoff | [MD](markdown/14_operational_readiness_and_release_handoff.md) | [DOCX](word/14_operational_readiness_and_release_handoff.docx) | ACTION NEEDED in screenshot — Production NO-GO |
| 15. Daily member operations & end-to-end verification | [MD](markdown/15_daily_member_operations_and_end-to-end_verification.md) | [DOCX](word/15_daily_member_operations_and_end-to-end_verification.docx) | PARTIAL LOCAL JOURNEY OBSERVED — FD/RD and other operations need UAT |
## Current baseline and release caveats
Latest remote branch checked at ed08103a. The 15 December readiness screenshot shows share terms and bank/ledger active, applicability/limits/FD/RD missing, reserve and tax/closure/disclosure requiring reconciliation. Previous screenshots show the specific member’s 15 shares and verified nominee; not audited ledger or statutory sign-off. Repository DEP report claims prior J1/J3/J4 and other tests; these are not new acceptance results. Production execution remains NO-GO. Hosted deployment of this exact baseline was not independently verified.
The proposed setup order and separate checklist checks are design recommendations. No code, configuration, database or deployment was modified. No test was executed in this documentation pass. Legal sources are context, not full current statutory certification.
## Verification tracker

[Master verification register (51 checks)](VERIFICATION_REGISTER.md)

## Reference set
- [Pinned commit](https://github.com/nandha3d/loanapp/commit/ed08103a4d3b426580383de2ca8766031a3a3755)
- [Release decision](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/FINAL_GO_NO_GO.md)
- [FD/RD acceptance evidence](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
- [WP29 completion report](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md)
- [MCA 2022 explanation](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48)
- [Rules collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf)
- [2024 amendment](https://gazettetracker.com/g/CG-DL-E-17072024-255487)