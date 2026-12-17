# NidhiCore Finance — Phase 5 complete developer implementation prompt

## Role and assignment

Act as the senior full-stack engineer, solution architect, database engineer and financial-systems QA lead responsible for delivering the final integrated NidhiCore product phase in `nandha3d/loanapp`.

Implement **Phase 5 – Operational Readiness, Daily Member Operations & End-to-End Verification** as working application code, database migrations where necessary, automated tests, evidence and a reviewable change set. This is not a request to produce another PRD, a design-only prototype, an assessment-only report or mock button interactions.

**Important baseline update:** The Product Owner has confirmed that all 23 acceptance criteria previously marked NOT RUN in Phase 4 have now been completed. Therefore, treat their implementation as an existing dependency, not a new backlog to rebuild. Retrieve the latest source commit and its completion evidence. Verify the original requirements and preserve the working implementation. If any specific criterion cannot be substantiated, record an evidence gap or reproduced defect individually and fix only that actual gap; do not re-create the entire Phase 4 module. Do not mark an unverified test PASS simply because the Product Owner reports development is completed.

## 1. Repository and documents

Repository: `nandha3d/loanapp`  
Last reported Phase 4 branch: `feature/nidhi-phase4-products`  
Proposed Phase 5 working branch: `feature/nidhi-phase5-operational-readiness` (use the existing approved Phase 5 branch if one exists; do not overwrite or reset it).

Before making changes:

1. Inspect repository instructions (including all applicable AGENTS.md), current branch, git status, commit history, package scripts, database schema and migrations, environment setup, existing tests, authorization, workflows and financial services. Check whether the latest Phase 4 completion was merged or remains on its feature branch. Branch from the approved commit containing all Phase 4 fixes, not an older integration branch. Record the exact baseline SHA; if the complete baseline is inaccessible, request the missing access or SHA before making dependent changes.
2. Read the full `NidhiCore_Phase5` folder; read all master and chapter PRDs, user stories, sandbox contract, runbook, acceptance registers, and handbook crosswalk. Consult previous phase packages and current implementation for dependencies. Use the original Phase 4 register and the latest 23-criterion completion report in preference to the older historical NOT RUN status.
3. Inventory every Phase 5 screen, API command, data model, service and test as EXISTING VERIFIED, EXISTING NEEDS EVIDENCE, PARTIAL/NEEDS FIX, or MISSING. Map the 72 stories and 144 new acceptance criteria to actual implementation locations and tests. Perform this analysis quickly, then proceed with code in the same work session.
4. Preserve user work, existing migrations, business logic, authorization rules, ledger, data and UI conventions. Do not discard uncommitted changes. Use additive or reviewed forward-compatible migrations with rollback/restore evidence. No destructive reset of `nidhi_sandbox_local` or existing member history. Run only against isolated disposable test databases explicitly identified before commands execute.

Documents governing delivery:

- `00_Phase5_Master_PRD.md`
- `00_Shared_User_Stories.md` (14 stories, 28 ACs)
- `14_operational_readiness_and_release_handoff_PRD.md` and `14_operational_readiness_and_release_handoff_User_Stories.md` (20 stories, 40 ACs)
- `15_daily_member_operations_and_end_to_end_verification_PRD.md` and `15_daily_member_operations_and_end_to_end_verification_User_Stories.md` (38 stories, 76 ACs)
- `00_Sandbox_Payments_and_Production_Execution_Contract.md`
- `Phase5_End_to_End_UAT_Runbook.md`
- `Phase5_Acceptance_Register.csv` (144 new criteria)
- `Phase4_Carryover_Register.csv` and `Phase4_Reported_Evidence_Review.csv` (historical source, update status using latest actual evidence without deleting history)
- `Phase5_Handbook_Check_Crosswalk.md`

This instruction supersedes the OLD Phase 5 prompt only where it treated the 23 Phase 4 criteria as still awaiting implementation. All safety, test, documentation and financial controls remain mandatory. If source documents disagree, record exact conflict and resolve against the approved requirement, canonical service and Product Owner decision; do not invent business rules.

## 2. Phase 4 completion verification and regression protection

The previous report was 117/140 PASS and 23 NOT RUN. The updated Product Owner position is that the remaining 23 are completed. Preserve the original 140 IDs; do not renumber, silently waive, or introduce another copy of these stories. Retain old NOT RUN record as historical and add current completion/evidence status and target commit. Verify prior PASS evidence matches original assertions as well, including the RD chart comparison and method (conditional equal-month figures vs actual/365 results are not interchangeable).

Verify these specific 23 original criteria against the actual completion branch and evidence. Use existing tests; add focused regression coverage only where missing. Rerun relevant suites on the Phase 5 target build after changes.

| Original AC | Required regression assertion |
|---|---|
| P4-00-AC07B | Unknown provider outcome / duplicate callback: hold and reconcile, never send/post twice |
| P4-10-AC12B | Repeated maturity settlement, changed destination, unavailable renewal: no duplicate payout, re-review or retain held payable |
| P4-11-AC06B | Changed RD amount/date/term, wrong product after acceptance: requote and reaccept |
| P4-11-AC07B | Wrong account/payment or repeated callback: no duplicate posting or allocation |
| P4-11-AC08B | Wrong RD due/account or changed authorized amount: denied/re-review |
| P4-11-AC10A | Allowed early/late contribution and missed due: exact allocation and timing, no fictional receipt |
| P4-11-AC11A | Authorized contribution reversal: linked events, correct due/principal and balanced journal |
| P4-11-AC11B | Duplicate/closed-period reversal: no second reversal or deletion |
| P4-11-AC12A | Maturity with missing/late instalment: actual cash flow, principal/interest/tax/net |
| P4-11-AC12B | Imported chart override or replayed settlement: no unauthorized payout |
| P4-11-AC14B | Foreign passbook or duplicate issue: denied or controlled reissue |
| P4-11-AC15A | RD register/ageing vs GL: receipts less reversals, future dues separate |
| P4-11-AC15B | As-of/missed/legacy discrepancy: truthful historical results or explicit unavailable/exception |
| P4-13-AC04B | Ineligible collateral type, missing ownership or mismatched member: appraisal/sanction blocked |
| P4-13-AC06B | Competing collateral pledges: no double pledge or capacity overcommit |
| P4-13-AC08B | Tampered loan amount/valuation/terms/destination: invalidate quote and consent |
| P4-13-AC09B | Self sanction/wrong intent/competing exposure: rejected, no disbursement authorization |
| P4-13-AC12B | Duplicate/wrong-loan receipt, invalid allocation: no unauthorized or extra allocation |
| P4-13-AC13A | Actual late/partial repayment and authorized reversal: arrears/principal/interest correct and auditable |
| P4-13-AC15B | Outstanding linked loan, missing handover evidence or self-approval: custody release denied |
| P4-13-AC16B | Unauthorized/automatic disposal or direct balance adjustment: blocked, history preserved |
| P4-13-AC17A | Disbursements, allocations, arrears, exposure, GL and collateral register reconcile |
| P4-13-AC17B | Foreign collateral or sanction counted as receivable: denied or clearly separated |

Report the 23 in a separate Phase 4 regression table with original ID, claimed completion, source/test reference, baseline/target SHA, observed result, evidence, and any actual issue. Report P4 totals independently from P5 totals. A code change being present is not the same as passing an executed acceptance assertion. No arbitrary reimplementation of completed sandbox/payment features; extend the existing solution when Phase 5 genuinely requires it.

## 3. Phase 5 implementation sequence

### Work package A — Baseline and integration mapping

- Verify Phase 1–4 prerequisites and latest Phase 4 completion.
- Identify reusable canonical company, branch, user, member, product, policy, approval, payment, ledger, collateral, report and evidence services; use current actual schema/route names rather than creating duplicate modules.
- Establish a story-to-code-and-test traceability matrix. Lock baseline branch, SHA, migration IDs, protected database and isolation safeguards. Do not assume a working repository has zero outstanding defects.
- Establish test company and independent Maker, Checker, Teller, reconciler, auditor and release roles using synthetic records and approved test fixtures only.

### Work package B — Chapter 14: operational readiness and release

Build or extend the existing Company Setup / Readiness workspace. Each gate must evaluate real, effective, scoped values and actual reviewer/evidence status, not existence of a record.

- Entity/applicability and source version; audited financial facts and NOF; actual reserve evaluation; branch/staff authority; bank, COA, period and teller; member/share policy; company deposit limits and actual capacity; withholding, closure and disclosure separately; FD/RD/savings/lending separately; collateral terms; operational and release evidence.
- Scope by company, branch, business date, product and operation (origination, funding, servicing, payout, closure, recovery, reporting). Show observed and required values, reason, owner, next action, effective dates and actual reference.
- Evaluate missing, draft, pending, future, effective, held, expired and reviewed N/A independently. No false green from one approved tax policy, reserve record, or published scheme. Re-evaluate when policy/date/balance/evidence/authority changes; use same authoritative server gate on commands. A new-business hold is not a blanket freeze of lawful existing obligations.
- Remediation opens exact owning workspace and immutable Maker/Checker review; no duplicate setup or unrelated task link. No self-approval, old revision approval or forged evidence. Blockers close only after actual re-evaluation.
- Build test-evidence register, traceability, independent scoped sandbox release manifest, build/hosted parity and revoke/supersede workflow. Sandbox eligibility, UAT completion and production approval are separate dimensions. A user-facing release toggle cannot enable production money.

### Work package C — Shared sandbox/production financial execution

First inspect the existing implementation from Phase 4 completion. Reuse working sandbox adapter, callback harness and tests. Fill only missing Phase 5 scenarios or controls.

One canonical transaction and ledger model; isolate transport only. All simulated and real paths use the same authorization, quote, intent, allocation, immutable event, posting and reconciliation logic. Never create a separate fake ledger, force status PAID or use direct DB balance manipulation to pass a test.

Implement/verify:

- A durable exact-subject payment intent bound to company/branch, authenticated actor, operation, revision, currency, amount, direction, source/destination, approved payload, mode and idempotency key.
- Trusted callback signature/normalization, durable inbox and deduplication, verified status query and statement reconciliation; unique provider reference and statement consumption. Conflicting payload must hold, not overwrite approved intent.
- Server-owned settlement states separate from provider transport: pending/unknown, confirmed, posted, failed, reconciliation required. Mere approval or callback receipt does not post money. Delayed/out-of-order callback cannot regress final status.
- After external timeout, hold and query; never blindly send again. Crash after confirmation before GL: recover exact original intent and post once. Crash after GL before response: return original result; retry document/notification independently.
- Deterministic sandbox clock and fixtures, signed synthetic provider messages, duplicate/reordered callbacks, polling, failure and unknown outcomes, statements, late RD accrual and overdue loan lifecycle. Scenario triggers/reset must only exist on disposable sandbox data and must be denied in production. Use a network spy to assert zero live endpoint invocation.
- Run **SB-01–SB-15** from the supplied sandbox contract. Cover exact inbound/outbound, timeout, duplicate/changed event, out-of-order, failure/safe retry, wrong signature/scope/amount, crash recovery, duplicate statement match, isolation, blocked close, late RD, reviewed synthetic recovery, FD maturity replay/destination/renewal.

Mode rules (server-controlled):
- Sandbox + `productionFinancialExecution=false`: sandbox adapter only.
- Sandbox + true: deny configuration/startup or quarantine; never call a live provider.
- Production + false: no new live financial initiation; no synthetic confirmation/posting in production.
- Production + true but missing any mandatory authorization, credential, environment, provider or policy gate: fail closed.
- Production + true and fully authorized: route to approved production adapter only. This is a conditional design contract, not a go-live request. If real provider contract or integration is not approved/available, keep adapter disabled; do not pretend to implement a certified provider.

Flag is necessary, not sufficient. No client input can change mode. Use environment/credential/host/tenant/queue/storage separation; never copy synthetic approvals/evidence into live data. The mode is immutable for every intent/event. Retain verified reconciliation of existing legitimate production transfers after initiation is disabled, with appropriate independently authorized access. **Never send or receive real money during this implementation or testing.**

### Work package D — Chapter 15: daily member operations

Connect actual staff workspaces rather than replacing working modules:

1. Start business date, select authorized company/branch, verify open period, teller/vault and opening balance; operational tasks are exact and role-aware.
2. Member registration / duplicate search / KYC / admission / nomination, return-and-resubmit and independent review. Approved membership does not imply financial approval. One member may have multiple independent accounts.
3. Shares: effective policy quote, separate purchase/allotment, confirmed receipt, one capital event, one certificate per allocation. On a disposable clone, preserve existing 15 fully paid shares/INR 150 and post only approved incremental 10 x INR 10 so total is 25/INR 250, with exact new journal and certificate. Verify prior fixture before asserting totals.
4. FD: exact active scheme/member/branch, authoritative quote/consent, approval, confirmed funding, one account/receipt/certificate, actual accrual/payout, closure, renewal and claims. Prevent wrong-kind fallback, stale consent, cross-account settlement, silent repricing.
5. RD: quote and contribution schedule, actual first/subsequent receipts, eligible early/late/partial/missed allocation, authorized reversal, actual interest and withholding, maturity, passbook and statements. Never count scheduled future amounts as cash or override maturity with imported chart. Test signed calculation vectors and date/rounding boundaries.
6. Savings: approved enabled scope, member eligibility, exact opening, cleared/pending/held/available balances, controlled receipts/withdrawals, interest, hold/release, closure. Atomic recheck prevents overdraw; no unsupported channel or synthetic live balance.
7. Secured lending: eligible scheme/member and owned/verified valuation, approved collateral/custody, server quote and exposure, independent sanction separate from actual disbursement, receipt allocation and interest/principal, late/partial repayment/reversal, foreclosure and independent release only after all applicable encumbrances clear.
8. Recovery/claims: approved workflow and evidence at every applicable step, actual authorized case and unique synthetic settlement; no automatic disposal, seizure or sale. Test skipped approval, foreign intent, unresolved proceeds, shortfall/surplus and custody history in sandbox only. Do not hardcode legal/financial policy or execute a real-world collateral disposal.

### Work package E — Financial operations, GL, reporting and day-end

- Collections and receipt centre: exact member/account/dues, amount/direction/currency, allocation preview, confirmed bank/teller evidence, authorization, once-only posting and receipt, linked corrections; not merely a UI status.
- Teller/vault: shifts, approved opening/cash count, transfers and pending transit, exact limits/authority, physical count vs expected and explicit variance. No direct balance edit or invented balancing entry.
- Bank reconciliation: statement identity/deduplication, controlled match and consume once, unmatched/unknown exception, actual reconciled totals and valid date. Prevent concurrent duplicate match.
- Batch: deterministic date and unique account/period/operation key, preview/execute, processed/skipped/failed/held counts, safe partial-failure retry, exact accrual/paid/withheld distinction. Respect review-approved closure and tax rules; gross = net + withholding where applicable. No guessed current tax rates.
- Ledger consistency: Decimal/fixed-point amounts with paise posting; explicit rounding/residual rules. Every posted financial event produces one balanced journal using approved COA mapping. Pending/authorized/scheduled amounts are not posted funds. Use linked approved reversal/adjustment with source event, never delete or relabel prior history.
- Day-end: opening + posted receipts − payouts ± confirmed transfers = expected cash. Compare with count, reconcile bank and GL/subledger/interest/tax/holding and pending items. Hold close-critical discrepancies/unknown payments and invalid period. Require independent approval of exact snapshot, atomic recheck against concurrent new posting, unique date rollover. Late callbacks after close reconcile with valid booking date and source value date; no silent reopen/backdate.
- Reports: member/share, FD/RD and maturity/ageing, savings balances, loan/collateral/exposure, cash/teller, bank, GL/trial balance, applicable reserve/withholding reports. Scope/definitions/as-of and posted/pending/scheduled must be truthful. If historical data unsupported, show explicit unavailable; never reuse current totals as previous period. Authorized/masked export and audit.

Reconcile the synthetic cumulative day fixture in chapter 15: under its exact assumptions INR 124,100 debits = credits, bank delta +100, share capital +100, FD liability +50,000, RD +2,000, savings +3,000, principal receivable +55,000, asset delta = liabilities/equity delta 55,100. Verify approved fixture terms and dates; if a different method or actual settlement is used, derive an independent expected result instead of force-fitting. Tests must validate event count, exact amount and ledger impact, not status alone.

### Work package F — Integration, UAT, regression and release evidence

Implement all 72 stories / 144 new ACs across 24 proposed screens. Reuse existing layouts/routes/components when they satisfy the screen contract. Ensure actual backend actions, complete role flows, meaningful loading/error state, actionable reason and next action, responsive 360/768/1024/1440 px, keyboard and supported locales, secure evidence. Do not introduce redundant forms or an unrelated redesign.

Execute J01–J12 exactly as described by `Phase5_End_to_End_UAT_Runbook.md`:
- J01 readiness and scope; J02 release and build; J03 payment sandbox and isolation;
- J04 member/shares; J05 FD; J06 RD; J07 savings; J08 secured lending;
- J09 recovery and claims; J10 collections/teller/bank; J11 accrual/day-end/reporting; J12 direct API, migration and recovery.

Run actual unit/calculation tests, migrated disposable DB integration, schema drift, direct authorization/API, concurrent limits/liens/withdrawals, replay and delayed callbacks, failure recovery, independent actor end-to-end browser journeys, reconciliation, date boundaries and legacy migration/restore rehearsal. Confirm real test commands in package.json; don't invent script names or say executed if not run. Extend existing Phase 1–4 regression suites. Use separate authenticated sessions for Maker/Checker. For every negative financial scenario check no external money initiation and no unauthorized financial DB, ledger, balance, consumption or evidence change; permitted denial audit may append. Use test-only network stubs or sandbox adapter; no live external invocation.

## 4. Non-negotiable engineering constraints

- Authentic server-derived scope, effective authority, tenant/branch isolation and segregation of duties; treat role labels and UI flags as untrusted. Resolve exact subject+revision+operation, not "first account for member."
- Correct concurrency boundaries and DB uniqueness on intents, event refs, settlement consumption, approval, actual posting, account/period allocation, capacity and collateral encumbrance. Retry same authorized operation, not new money. Keep approved quote/policy/contract snapshots immutable.
- Reuse canonical services, a single financial ledger and authorization source of truth. Do not fork calculators, product models, approval or posting logic unnecessarily. No magic placeholder policy IDs, zero-filled evidence hashes, synthetic production sign-offs, hardcoded current statutory rates or default tax assumptions.
- Migrate safely and preserve all legacy members, share certificates, account terms, events, receipts, journals and audit. Reconcile before/after record counts and amounts; isolate ambiguous mapping. Do not use real identifiers or payment data in fixtures/logs/screenshots.
- Never access live bank accounts, perform real financial execution, expose credentials, bypass KYC/evidence or deploy/merge to production. No direct production flag change. Production NOT AUTHORIZED remains default.
- Do not skip tests, weaken assertions, bulk mark criteria PASS, fake screenshots, simulate test success by modifying DB records, or relabel a requirement as out-of-scope to hide a defect. If a prerequisite is genuinely missing, block only affected operation, report actual reason, owner and exact next step, and continue independent safe work.

## 5. Required developer deliverables

Commit reviewable code on the Phase 5 branch (do not merge or deploy without explicit approval). Produce all following evidence; suggested paths under the existing appropriate Phase 5 evidence folder. Use actual project conventions if different:

1. **PHASE5_BASELINE_AND_GAP_ASSESSMENT.md** — baseline SHA, current implementation, branch and migration identity, 23 completed P4 criteria and evidence review, existing vs new work; assessment alone is not delivery.
2. **PHASE5_TRACEABILITY_MATRIX.csv** — all 72 story IDs, 144 P5 criterion IDs, implementation file/service/route, test path and exact assertion, status (NOT RUN/BLOCKED/FAIL/PASS/reviewed N/A), actual result, fixture/env/SHA/migration/date, artifact, reviewer and defect/retest.
3. **PHASE4_REGRESSION_RESULTS.csv** — preserve all 140 original IDs; separately show original 117/23 historical report, reported new completion and actual target build evidence; exact 23 completed criteria individually verified, not merged into Phase 5 count.
4. **PHASE5_TEST_EXECUTION_REPORT.html** and machine-readable logs — actual test commands, exit codes, case-level results, authorized UI screenshots (masked), API assertions, persisted DB/ledger evidence and exact build. Include pass percentage denominator, P0/P1 counts, coverage and real blockers; no fabricated screenshots.
5. **PHASE5_FINANCIAL_RECONCILIATION_REPORT.md** — before/after balances, every tested event/receipt/journal/GL, exact amount and count, branch/company GL vs subledger, teller & bank, tax where applicable, unexplained differences/holds and resolution.
6. **PHASE5_SANDBOX_CONTRACT_AND_TEST_RESULTS.md** — SB-01–15, immutable mode, timeout and crash recovery, replay, zero live endpoint assertion, and conditional production adapter readiness. No actual production test funds.
7. **PHASE5_MIGRATION_AND_RECOVERY_REPORT.md** — migrations, schema drift, safe backup/restore, idempotent re-run, preserved legacy history and reconciliation, rollback plan.
8. **PHASE5_ROLE_JOURNEY_AND_OPERATIONS_GUIDE.md** — actual screens/routes/workflow, 24 screen coverage, setup prerequisites, Maker/Checker/Teller/reconciler steps, exception resolution and correct day-end; screenshot evidence where useful.
9. **PHASE5_RELEASE_MANIFEST_AND_GO_NO_GO.md** — scope, precise build & deployment parity when verified, policy and approval refs, UAT/evidence, unresolved risks/owners/dates, explicit sandbox decision and production NOT AUTHORIZED unless a separately approved production release is performed (not in this assignment).

## 6. Definition of done and final response

Phase 5 is complete only when the required code is usable, relevant prior work preserved, all applicable mandatory acceptance criteria are executed and substantiated, no unresolved critical/high financial integrity or security issue in approved scope, no unexplained ledger/settlement differences, no duplicate financial events and no real endpoint calls in sandbox. Explicit independent release review is required. Do not treat "compiled", "test suite green", "demo opens" or "all story code present" as full completion. P1 exclusions must have independent approval, rationale, owner and due date. Any held P0 means the affected scope is not complete.

In the final developer update state:

- actual starting SHA, current target branch/SHA, commits, change summary and any remaining local changes;
- P4: 140 original ACs total, reported 23 completed, number evidence-verified/failed/blocked/not run at this build, exact unresolved IDs;
- P5: 144 NEW ACs total (134 P0, 10 P1), actual PASS/FAIL/BLOCKED/NOT RUN/reviewed N/A and counts by shared/chapter 14/chapter 15; 12 journey results, 15 sandbox scenario results and scope of actual testing;
- financial reconciliation and migration result, observed unresolved differences, security and sandbox isolation result;
- exact paths/links to deliverables, review PR if created, gaps, owners and corrective actions, sandbox status and separate production NO-GO.

Begin implementation now. Continue beyond the initial plan or source audit. Deliver actual code and executable verification, not another plan. If blocked by repository or credentials, identify the precise missing prerequisite and never fabricate completion.
