# Full developer delivery plan

Proposed work packages after existing WP01–WP13; coordinate with existing DEMO-WP01–07. Use small reviewed PRs, shared financial contracts and feature flags; do not rebuild verified features. Owner must approve branches and deployment. Two developers assumed; external CA/CS, QA, infrastructure and customer reviewers are dependencies, not assumed available.

| Work package | Dev 1 | Dev 2 | Depends on / exit |
|---|---|---|---|
| WP14 Hosted demo foundation | Hosted profile, isolated database and egress, invite/expiry, restore | Client branding, read-only controls, login and navigation | D0 checklist; release viewer independently |
| WP15 Financial rules and ledger | Signed calculation vectors, posting mappings, vouchers, P&L and balance sheet, carry-forward | Accounting UI, drill-down and statement exports | GL/INT/REG; journal and statement reconciliation |
| WP16 Company, people and approvals | Eligibility, authorization, immutable decisions | Branch lifecycle, staff, KYC, duplicate/nominee/member detail | ORG/SEC/MEM; cross-branch and approval denial |
| WP17 Shares and exceptional claims | Redemption and approved claim liability/posting | Share refund/transmission, deceased/disputed claim UI | MEM/SHR/FD; signed rules and settlement evidence |
| WP18 Deposits and scheme lifecycle | Product versions, correction, tax and maturity rules | Initial scheme form, FD/RD full browser journeys | PRD/FD/RD; quote and settlement ledger match |
| WP19 Secured lending and collateral | LTV/exposure, lien, custody and recovery contracts | Appraisal, packet/vault, custody transfer/release, loans | COL/LON; no early release or double pledge |
| WP20 Cash and banking | Vault/drawer legs, settlement/return and bank mappings | Handover, teller transfers, close/reopen, batch workflows | PAY/TEL/BNK; zero unexplained variance |
| WP21 Arrears and reports | Historical as-of, classification/provisioning, report reconciliation | Recovery workbench, member/deposit statements and report filters | REC/RPT; prior-date accuracy |
| WP22 Compliance and documents | Objective catalogue and 31 negative contracts; audit/privacy controls | Rule evidence, calendar, templates and reminders | REG/DOC/AUD; CA/CS validation, synthetic notices |
| WP23 Optional expansion | Savings ledger, member identity/API and sandbox payment adapters | Savings screens, member web/mobile and grievance | SAV/PORT optional written scope, legal/provider approval |
| WP24 Full regression and interactive demo | Deployment pipeline, migration/recovery rehearsal, security/ledger proof | B01–B16 and optional journeys, demo seed and client walkthrough | D1/D2 acceptance and owner release |

## Execution order and effort

Start WP14 now while Dev 1 and Dev 2 agree financial contracts and trace existing code. The earlier D0 estimate of 3–5 working days remains conditional on infrastructure and passing tests. Do not promise that full completion fits that estimate. WP15–22 need discovery per unknown requirement, CA/CS review, estimates and prioritization before committing a schedule; WP23 is a separate scope. WP24 cannot be signed before dependent evidence is complete. Every work package first inspects existing services and tests to avoid redundant implementation. The full completion milestone is evidence-based, not a calendar promise.

## Daily review

Update `completion-traceability.csv` with owner, issue/PR, SHA, test evidence, approval and blocker. Independently review all financial changes, migrations and demo security. No real payment data, secrets, or client personal data in demo, CI or logs. Preserve local EnvKit and other editions. Never relax sandbox execution controls to meet dates.
