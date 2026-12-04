# NidhiCore Finance — implementation master plan

**Target:** `vigneshsinna/loanapp`, branch `nidhi-care`  
**Reviewed tree:** `736dcf9b79639f730866c09367fa21a56a7f8c4d` (Git tree SHA, not a commit SHA).  
**Prepared:** 3 December 2026.  
**Status:** engineering specification, not regulatory certification or implemented code.

> V2 sequencing: read `00A_MARKET_BENCHMARK_AND_V2_SEQUENCE.md` before implementing. Its gate order and supplemental specifications 15–21 extend this original baseline; optional features are not automatically in scope.

## Goal and scope

Convert the retained microlending foundation into a dedicated, member-only Nidhi finance product: membership and equity shares, fixed deposits, daily/monthly recurring deposits, eligible secured loans including gold, consolidated collections, financial accounting, bulk interest payouts, reporting and migration. Initial client: three branches, around 5,500 members/customers, approximately 10,000 daily RD payers mentioned (count and definition unresolved). Existing Rosca chit operations, unsecured origination, public deposits, general-purpose payment wallets, savings/current accounts, banking licence and future SFB/CBS integrations are not in scope. Savings accounts are a separate possible Nidhi product, not part of this delivery.

## Read first

Read `AGENTS.md`, `ENGINEERING_REFERENCE.md` (especially §§0–5, 10, 16–17), `SESSION_MEMORY.md`, and the installed Next.js documentation before changing code. Existing normative rules take precedence; update the engineering reference in the same PR for explicitly approved edition-specific differences (DOC-1). Append a factual session record at the end of each implementation PR. All figures and screenshots in these specs are synthetic examples, not client facts.

## Important architecture decision

Keep existing `appType='microlending'` as the internal compatibility partition initially. Add an explicit, server-owned deployment edition (`NIDHI_CORE`, proposed identifier) and a separately governed legal-policy profile. Show **NidhiCore Finance** to end users. Do not create a second microlending product or require a new appType migration just to rename the product. In NidhiCore, the old appType must never grant access to unrestricted loan products. Gold/property lending become capabilities within the same member workspace. A later appType rename is a separate migration only if demonstrated necessary and explicitly approved.

One dedicated environment, database, file bucket, queue, keys, auth configuration, payment credentials, backups and monitoring per legal entity. Preserve tenant/module/branch/role scoping even with a single tenant. Do not point the new product to production ZoloFund resources. Never merge the Nidhi edition onto the original production branch without an explicit integration project. No destructive legacy table removal in the initial delivery.

## Execution order and ownership

| File | Dependency | Owner suggestion |
|---|---|---|
| 01_BRANCH_EDITION_ISOLATION.md | 00 | A |
| 02_REGULATORY_POLICY_AND_APPROVALS.md | 01 | A + client CS/CA |
| 03_MONEY_LEDGER_AND_ACCOUNTING_FOUNDATION.md | 02 | A |
| 04_MEMBERS_KYC_SHARES.md | 02–03 | B |
| 05_DEPOSIT_PRODUCT_MASTER.md | 02–04 | A |
| 06_FIXED_DEPOSITS.md | 05 | A |
| 07_RECURRING_DEPOSITS.md | 05 | B |
| 08_SECURED_LENDING_GOLD_AND_LIENS.md | 02–07 | A |
| 09_UNIFIED_FIELD_COLLECTIONS.md | 06–08 | B |
| 10_INTEREST_PAYOUTS_BANK_TALLY.md | 03,06–09 | A |
| 11_COMPLIANCE_REPORTS_AND_OPERATIONS.md | 02–10 | B |
| 12_MIGRATION_RECONCILIATION.md | 03–11 | A+B |
| 13_WEB_MOBILE_UI_PARITY.md | 01–12 (apply continuously) | B |
| 14_SECURITY_DEPLOYMENT_UAT.md | all above | A+B + client |

A/B mean two developer roles, not mandated assignments. Agree API contracts and schema ownership before parallel work. Only one owner edits shared Prisma schema/migration sequence and shared posting interfaces at a time. Do not run incompatible migrations in parallel.

## Global rules for every PR

- Additive, edition-gated, reversible changes; no regression in existing behavior outside NidhiCore. Preserve four scoping axes from STABLE-3, enforce at database query boundaries and API/action entry points. A branch ID supplied by a client is not an authorization grant.
- One server-side domain service per financial command; web server actions, v1 API, cron, import and Flutter call the same governed logic. Decimal money and deterministic business dates. No client financial arithmetic (STABLE-8). Return money as decimal strings with explicit currency.
- Use existing UI components, theme tokens, responsive templates and approval dialogs; no AI-default styling, arbitrary colors or new design framework. Translate all visible text in six web/mobile locales. All feature availability based on server capability, not hidden menus alone.
- Each phase produces implementation, migrations, API contract, unit/integration/negative tests, browser/mobile proof, migration/rollback notes, and traceability to this spec. Never mark done because files or screens exist. No mock endpoints in production, fake success, or TODO bypasses.
- Sensitive commands require a different approver from maker where designated; direct service access cannot bypass approvals. External payments use idempotency, outbox and reconciliation. Posted entries are reversed, never edited. Record immutable source IDs, actor, timestamps and effective rules.
- Run baseline tests before changes; preserve existing test evidence. For every PR run affected tests plus `npm run test:calc`, `npm run typecheck`, `npm run i18n:check`, `npm run db:validate`, lint and build, and Flutter analyze/test as relevant. Use disposable database and sandbox providers. Record actual commands, exit status, environment, commit and failures. Existing test scripts include `test:ci`, `test:money-core`, `test:security`, `test:mobile-parity-api`, `test:portal-routing`, `test:accounting-scope`, `test:gold`, `test:e2e-money-core`. Do not weaken unrelated tests to get green builds.
- No phase is allowed to enable real money until legal status, product policies, migration, security, bank reconciliation and client UAT are signed off. Synthetic private demo can use an unmistakable sandbox edition with no production credentials.

## How to use with a coding agent

Place this folder under `docs/nidhicore/` locally. Give the agent 00 and one numbered file at a time, instruct it to inspect the live branch and follow normative repo rules, implement only that phase, run tests, report differences, and stop at the phase gate. If a client decision is missing, implement guarded interfaces and test fixtures, leave the live feature disabled and record the blocker. Never instruct an agent to invent an interest formula or sign off compliance on the customer's behalf.

## Source anchors

- Customer meeting summary: `PROJECT_REQUIREMENTS_SUMMARY.md`, 03 Dec 2026, §§1–6. Client request for unsecured loans, 2-month FD closure, 7th-day rate change and field collections are subject to legal validation, not accepted specifications.
- Branch: https://github.com/vigneshsinna/loanapp/tree/nidhi-care
- Nidhi Rules 2014: https://indiacode.ecourtsindia.com/rules/chapter-xxvi-nidhi-rules-2014-24153f1e/ (original text; apply amendments).
- 2022 amendment G.S.R. 301(E): https://taxguru.in/company-law/nidhi-amendment-rules-2022.html (reproduced notification; verify against Gazette).
- MCA advisory: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314436&lang=1&reg=48
- RBI exemptions: https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12965
- RBI deposit interest FAQ: https://www.rbi.org.in/Scripts/FAQView.aspx?Id=92

See 02 for policy register and legal sign-off requirements. No claim that software is RBI-approved or that all RBI NBFC directions apply.
