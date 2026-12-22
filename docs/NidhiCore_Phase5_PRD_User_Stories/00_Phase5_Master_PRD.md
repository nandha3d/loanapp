# Phase 5 — Operational Readiness, Daily Member Operations & End-to-End Verification

**NidhiCore Finance | Product requirements and acceptance plan | 17 December 2026**

**Repository:** nandha3d/loanapp. **Phase 4 reported branch:** feature/nidhi-phase4-products. **Historical handbook baseline:** ed08103a4d3b426580383de2ca8766031a3a3755. Confirm actual Phase 5 starting branch and commit before implementation.  
**Status:** Proposed specification. All new Phase 5 acceptance criteria and journeys NOT RUN. Sandbox only; production NO-GO.

## 1. Objective

Complete the operational integration of Phases 1–4. Authorized staff can configure a company, identify missing prerequisites, onboard eligible members, process separate shares and financial products, reconcile collections and payments, close the business day and prove the resulting accounts, ledger and audit trail. Product owner, QA, Finance and Compliance can distinguish demonstrated sandbox capability from legally and operationally authorized production execution.

Phase 5 is not a new set of duplicate calculators, generic CRUD screens, or a checklist that marks a product ready because a row exists. It makes the entire lifecycle verifiable, recoverable and usable for designated roles.

| Chapter | Outcome |
|---|---|
| 14 Operational readiness and release handoff | Authoritative readiness, exact upstream evidence and blockers, sandbox scenario control, release decision, hosted/build parity, migration and operational support |
| 15 Daily member operations and end-to-end verification | Member & KYC, shares, deposits, savings, loans/collateral, collections, receipts, teller/vault, bank reconciliation, interest, maturity and recovery, ledger, reports and day-end |
| Shared controls | Security, payment isolation and idempotency, reconciliation, evidence traceability, business calendar, migration/recovery and quality verification |

In scope: experience integration and genuine canonical backend actions; implementation and test defects that block Phase 5; reproducible sandbox external-provider simulation; production adapter contract and guarded configuration, not live payment certification. Out of scope: live customer funds, real member identity records in sandbox, real property disposals, final current statutory/legal/tax opinion, real banking credentials, automatic legal clearance or release. Approval of this PRD does not authorize any of these.

## 2. Inputs and current-state evidence

| Source | Required input to Phase 5 |
|---|---|
| Phase 1 chapters 01–04 | Legal entity and dated applicability bundle, audited financial inputs/NOF, statutory reserve actual evaluation and reviewer evidence |
| Phase 2 chapters 05–07 | Branch, staff, effective authorities and segregation, KYC/member/share rules; bank/teller, COA, mappings, open periods |
| Phase 3 chapters 08–09C | Approved applicable deposit limits/capacity, withholding, closure/maturity, exact document versions/consent |
| Phase 4 chapters 10–13 | Effective product revisions and service readiness, accepted terms, actual posted schedules, collateral/lending policy, test vectors, migration and evidence |
| Company onboarding handbook chapters 14–15 | Original workflow and six verification checks reproduced in source_baseline; manual journey of 15 shares / INR 150 and CERT-1 reported; preserve data |
| Phase 4 execution report, business date 16 Dec 2026 | Reported branch feature/nidhi-phase4-products; 140 criteria, 117 PASS, 23 NOT RUN, 0 failures observed, migration 20261216180000_nidhi_phase4_products_lifecycle, nine screenshot references; no fresh test performed for this PRD |

The latter report states the local database nidhi_sandbox_local was preserved and productionFinancialExecution=false. Treat its PASS claims as reported evidence awaiting review of exact assertions, test output and build. The separate Phase4_Carryover_Register.csv contains all 23 reported NOT RUN criteria plus their original action/expected outcome and mapped Phase 5 journey. Nineteen are P0 and four P1. They are **not** new Phase 5 criteria, not waived, and not converted to PASS. Independently review reported PASS parity: for example P4-11-AC04A originally calls for conditional equal-month comparisons of +15/+140/+635 (12/24/36-month chart variances for INR 1,000); report references RD-V2 12,516 and a conditional late vector. The different figures may use a different method, but do not prove the original exact assertion without matching reviewed inputs and traces. Record as evidence review needed, not an alleged implementation failure. Review every other PASS against its criterion; suite-level green and screenshots are insufficient.

The handbook's old source observations include existence-only readiness checks, partial action links and readiness based on scheme/limits; current branch may have fixed them. Do not duplicate existing service implementation. Fresh code assessment is a first implementation task, not completed by this specification.

## 3. Master workflow

```mermaid
flowchart TD
 A[Phase 1–4 version and evidence manifest] --> B[Evaluate readiness by company branch product operation date]
 B --> C{Applicable configuration valid?}
 C -->|No| D[Assign blocker to owning role and service]
 D --> B
 C -->|Yes sandbox scope| E[Open business date and teller]
 E --> F[Member KYC and shares]
 F --> G[Authorized financial lifecycles]
 G --> H[Settlement and reconciliation]
 H --> I[Day-end and E2E acceptance evidence]
 I --> J{All required gates passed?}
 J -->|No| D
 J -->|Yes| K[Scope-limited sandbox release decision]
 K --> L[Separate production gate assessment; no automatic enablement]
```

The sandbox UAT can run individual journeys on reviewed synthetic prerequisites while others remain held, but a partial demo never equals complete Phase 5. Production operation is a different environment, with real approved facts, qualified reviewers, provider integration/certification and production authorization.

## 4. Personas and authorization

| Role | Primary work | Boundary |
|---|---|---|
| Company admin / product owner | Setup checklist, business scope, readiness, assign blockers and release review | Cannot treat admin access as approve/post rights |
| Compliance/CS and Finance/CA reviewer | Verify applicability, dated financial evidence, policy, exception and report review | No fabricated professional approval; separately verified external evidence |
| Member service Maker | Draft membership, KYC/nominee, shares and account applications, exact member servicing | Cannot self-review, post or reuse authorization |
| Checker | Independently approve/return/reject exact submitted intent | Cannot mutate payload on approval; scope and effective authority checked |
| Teller / collection operator | Authorized cash receipt, payout, shift/session, payment intents | Cannot clear unverified bank lines, override cap or create unbalanced posting |
| Accountant and reconciler | Bank/GL/subledger reconciliation, vouchers, linked corrections and close | No editing historic events or unsupported backdate |
| Loan/custody operator | Application, valuation, custody, repayments, eligible release/recovery | Distinct approval for sanction, funding, disposal and release |
| QA and UAT tester | Disposable sandbox scenarios, assertions and evidence upload | No unreviewed production access; not an approver by test role |
| Release owner / independent approver | Review scoped evidence, approve or hold release, revoke authorization | Cannot bypass mandatory gates; no arbitrary runtime prod toggle |
| Auditor / viewer | Scoped read-only reports, independent trace | No cross-tenant disclosure or mutations |

## 5. UI and UX architecture (proposed)

Reuse existing app navigation: Company & Branches → Company Setup → Phase 5 / Readiness Checks; Deposits & Maturity; Shares & Dividends; Members & KYC; Secured Lending; Collections & Receipts; Teller & Day-End; Accounting & Tally; Compliance & Reports. Keep existing shortcuts and deep links, a single task inbox and actual canonical UI workflow. All financial commands are server authorized. Proposed screen contracts (extend existing screens rather than a second application):

| ID | View | Essential content/actions |
|---|---|---|
| P5-S01 | Company readiness | Company/branch/date/build, scoped product and operation gates; reason, owner and direct next action |
| P5-S02 | Evidence & dependency manifest | Exact entity/version, applicability, actual result, reviewer, expiry, linked criteria |
| P5-S03 | Blocker/exception queue | Severity, affected operations, responsible role, state, remediation, re-evaluate |
| P5-S04 | Release decision | Sandbox scope, upstream and regression results, local/hosted parity, separate production prerequisites, approvals/hold/revoke |
| P5-S05 | UAT execution tracker | Criterion and journey, expected/actual, run ID/build, evidence, reviewer, defect/retest |
| P5-S06 | Sandbox scenario console | Scenario ID, fixture, clock, injected provider behavior, run and reset disposable data; no production access |
| P5-S07 | Payment lifecycle & reconciliation | Exact intent, provider mode, callback/poll/statement status, amount, settlement and exception; resolve by evidence |
| P5-S08 | Operational home and tasks | Role-aware due work, shift/date status, scoped counts, exact operation deep links |
| P5-S09 | Member 360 onboarding and profile | Profile, KYC, nomination, shares, linked independent accounts, risk/eligibility and action |
| P5-S10 | Member application review | Duplicate/KYC/nominee evidence, immutable revision and independent decision |
| P5-S11 | Shares and certificate | Paid/allotted holdings, request, receipt, allotment and unique certificates |
| P5-S12 | Deposit opening/settlement | Exact FD/RD product, quote, acceptance, approved opening, incoming settlement and receipt |
| P5-S13 | Deposit servicing | Accounts, due schedule/actual contributions, interest, closure, renewal and claim, lien |
| P5-S14 | Savings servicing | Cleared/available, pending/holds, receipts, withdrawals, interest/closure and statement |
| P5-S15 | Loan / custody | Eligible valuation, exact collateral, quote, sanction, disbursement, repayments/closure/release |
| P5-S16 | Collections and receipt centre | Search exact account and dues, allocation breakdown, stage/confirm/reverse, receipt |
| P5-S17 | Teller / vault | Opening balance, shift and vault movements, limits, cash count/variance, close review |
| P5-S18 | Bank statement matching | Staged/imported lines, identity, matched/unmatched/unknown, confirm, reconciliation |
| P5-S19 | Accrual and maturity batches | Selected business date, eligible items, run scope, totals, failures, retry, review payout |
| P5-S20 | Recovery and claims | Overdue/claim cases, reviewed eligibility and evidence, steps, custody, proceeds waterfall if approved |
| P5-S21 | Ledger and voucher | Event-to-journal trace, open period, linked reversal, trial balance and accounting exception |
| P5-S22 | Day-end readiness and close | Teller/branch close, unmatched/unknown cash, batch backlog, count approval, business date rollover |
| P5-S23 | Reports / statements | As-of coverage, branch/product/GL/tax/reserve views, exports, mask and evidence |
| P5-S24 | Audit and support | Actor, action, exact subjects, versions, event timeline, incident, recovery runbook, correlation IDs |

Use existing design tokens and supported languages, with readable exact currency/rates and labels. Stages clearly distinguish draft, approval pending, authorized but pending funds, posted, active, hold, closed and reversed. Show actual data or explicit unavailable status; no placeholder pass. Form changes revalidate; error message includes permissible next action. Role counts and lists share queries. Keyboard accessible, mobile 360px, tablet 768px and desktop 1024/1440px; use horizontal scroll only inside necessary tables. No payment credential/identity exposure in ordinary UI or logs. Use standard app UI, not raw technical ID input for checker workflows.

## 6. Authoritative integration contract

See detailed module specs and shared sandbox contract. Reuse canonical Phase 1–4 services and their transaction boundaries; data below are logical projections/entities, not a second ledger.

| Entity/projection | Required identity, state and invariants |
|---|---|
| Readiness evaluation | company, branch, businessDate, product, operation, environment, rule/record/evidence refs, result, reason, owner, action, evaluatedAt; actual values and threshold trace |
| Gate and release manifest | deployment SHA, migration version, dependency snapshots, criterion outcomes, scope, approval actors and expiry, decision/revoke; independent sandbox vs production authorization |
| Member/nominee/share | stable member ID, scope, KYC and membership revision, approved share policy, independent share transactions, posted receipts and certificate lineage |
| Intent and workflow | subjectType/ID/revision, operation, payload hash, actor and approval decision, expected currency/amount/direction, exact bank/teller/collateral references |
| Payment lifecycle | environment/tenant, internal intent ID, provider idempotency and transfer reference, unique raw event/digest, verified provider state, matching and consumption, journal reference |
| Financial event / journal | canonical operation key, posting date, references, amounts, linked reversal; debits equal credits; one posted event per actual settlement identity |
| Business date/shift | approved date and open period, scoped teller balances, counts and reviewed variance, required jobs/close blockers, transition event |
| UAT run / evidence | criterion ID, build/branch/environment/migration, business date, fixture version, user role not secrets, method and exact assertions, result/evidence/digest, reviewed applicability |
| Incident / exception | exact affected operation and event, state and reason, severity, owner, next remediation and re-evaluation; immutable trace |

Logical service commands: evaluate/read readiness, resolve owning task, submit/review scoped release, revoke authorization, stage/confirm/execute/reconcile settlement, resolve unknown, close teller/branch, run accrual with idempotent period, quote and execute service transactions, submit evidence and retest. Verify actual route and method names at current branch; preserve stable APIs and appropriate access. Every mutation has authenticated server-derived tenant/company/branch/actor, exact subject, expected revision, operation-specific authorization, applicable current rule/evidence, idempotency and durable result. Never accept a UI role or client-provided pass flag. Lock affected account/member/capacity/intent/loan/collateral in deterministic order; DB uniqueness and transaction rechecks; no read-then-unlocked financial writes. If posting fails before durable commit, retry same authorized intent. If external payment outcome unknown, hold and reconcile, not repeat a transfer. If provider succeeded but GL failed, reconcile exact existing transfer then complete posting once; do not send again.

Money decimal arithmetic, paise posting, explicit rounding and residual logic; fixed business date/timezone and auditable UTC receive timestamps. Distinguish contractual effective date, transaction date, bank value date and posting date. Prior events and policy/quote snapshots remain immutable; approved corrections linked, not delete/rewrite. Preserve P1–4 behavior and existing member records.

## 7. Readiness and release decision

| Layer | State and rule |
|---|---|
| Configuration | Missing / invalid / pending / future / effective / expired / not applicable (with reviewed reason). An approved row is not financial compliance. |
| Command applicability | Pass / Fail / Unresolved / N/A only by actual scoped evaluation. Separate origination, funding, servicing, payout, recovery and reports. |
| Test evidence | NOT RUN / BLOCKED / FAIL / PASS (execution + assertions + reviewer) / N/A (reviewed reason); unrelated PASS never inherited automatically. |
| Sandbox release | NOT REVIEWED / HOLD / APPROVED SCOPED / REVOKED; exact manifest and operation coverage. Test data not legal authorization. |
| Production | NOT AUTHORIZED by default; evaluate independently including legal, actual business and provider approvals, release controls; fail closed. |

Hard blockers: missing or invalid mandatory applicability/evidence; reserve insufficiency or limit failure for affected operations; no eligible product/version; missing coverage for tax/closure/disclosures; accounting mapping/period/settlement unavailable; unresolved high/critical integrity or security defects; applicable mandatory criteria not passed; stale build/migration or scope; unauthorized provider mode. Mandatory gates cannot be overridden by readiness approval. Existing obligations are assessed individually; a new-business hold may not automatically freeze valid payments/servicing. User must see reason, responsible role and route. Explicit scope exclusions may support partial sandbox readiness, not claim full release. Unknown payments remain pending reconciliation; no fabricated balance to force day close.

## 8. Work packages and dependencies

| Work package | Implement | Gate |
|---|---|---|
| P5-A | Current repo and evidence parity audit, lifecycle map, isolated migrations/fixtures | All 23 carryovers tracked; review 117 reported passes and exact criteria |
| P5-B | Chapter 14 readiness, blocker ownership, evidence and release/production gate | Actual rule outcomes and no false readiness; valid manifest |
| P5-C | Sandbox provider adapter, clock, scenario harness, callback/reconciliation | Fault scenarios and prod isolation proved; no real funds |
| P5-D | Chapter 15 role journeys, member/share/product operations, collections | Exact independent workflow and posted money per account |
| P5-E | Teller/bank/GL, interest, maturity/recovery and day-end, reports | Financial balances reconcile; unresolved close blockers fail closed |
| P5-F | E2E UAT, missing criteria, regression, security, recovery/release runbook | All applicable P0 witnessed; held scope explicit; independent release review |

PRs target existing service code. Confirm actual current branch, scripts, migrations and local unpushed work; use isolated review branch and test DB. No reset of nidhi_sandbox_local or demo member. Run canonical DB tests, type/lint, calculation fixtures, schema drift, authorization, concurrency, callback and failure recovery, browser journey and supported locales; preserve logs and machine assertion outcomes, timestamps, context and screenshots. Test issue/approval with separate sessions. No new deployment or production execution under this PRD.

## 9. Success measures and exit

Proposed mandatory release thresholds for approved scope: 100% applicable P0 tests explicitly passed and independently reviewed, all relevant Phase 4 carryovers resolved or marked exact reviewed out-of-scope for partial release, no unresolved critical/high security or financial-integrity defects, no duplicate posted events, zero unexplained debit/credit or GL/subledger differences at paise precision, all authorized shift and day closures balanced or explicitly held, all tested unknown external intents reconciled or held safely (never marked paid), zero sandbox-to-production credential/endpoint leakage. P1 gaps may only be accepted with named owner, rationale, due date and evidence; cannot waive critical safeguards. For full handoff require all applicable mandatory journeys and independently signed checklist. Separate approved sandbox decision and production authorization. No claim of live-readiness based on this documentation.

## 10. Deliverables

Module PRDs + story files, shared sandbox/payment and safety contract, end-to-end UAT runbook, Phase 4 carryover register, Phase 5 acceptance register, handbook crosswalk, developer execution instruction and original source chapters. HTML is offline readable; use Markdown/CSV for implementation and QAs. This is a requirements package, not evidence of implementation, legal clearance or a production GO decision.
