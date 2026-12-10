# NidhiCore V4.1 — Final Customer Workflow, Financial Controls and Release Completion

**Developer execution specification — 8 December 2026**

## 1. Objective and scope

Complete the remaining engineering gaps in the existing NidhiCore Finance customer-facing product. Correct the financial policy verification controls, reporting accuracy and authorization, approval concurrency, missing UI/API bindings, and end-to-end customer browser coverage. Deliver an independently reviewable integration build ready for controlled local customer acceptance and, once authorized, release integration into `nidhi-care`.

Do not restart V4, redesign the application, replace the financial engine, add a second ledger, or reimplement working modules. Preserve the original engineering sandbox, dedicated customer workspace, developer control plane, authentication, staff authority, six-language localization and existing LoanApp design system. Do not introduce Apache Fineract in this phase. Hosted deployment, live financial execution and new Flutter development remain deferred. Member self-service/standing instructions remain outside this phase unless the owner explicitly approves a scope change.

This is an implementation instruction, not an analysis-only task. Audit the latest source, make the corrections, add reproducible tests, update evidence, push a focused PR and report the remaining release gates. Do not claim complete implementation simply because a page exists or a test suite passes.

## 2. Repository and verified review baseline

| Item | Reference |
|---|---|
| Repository | https://github.com/nandha3d/loanapp |
| Canonical existing branch | `nidhi-care` |
| V4 integration branch | `integration/nidhi-v4-customer-product` |
| Last reviewed V4 head | `ce178a05c2c8e510456834f2acc77daa1d645307` |
| Previous V4 head | `f4612551e497909678d56803adc167e8c81b6ef1` |
| Last reviewed `nidhi-care` head | `9bd67a758ca912d04ccd3ebcb5013a00d7f5cf08` |
| V4 PRs | #24–31 already integrated; #23 repaired canonical baseline |
| Latest reviewed V4 CI | https://github.com/nandha3d/loanapp/actions/runs/48022194500 — still in progress at review |
| Prior green CI | https://github.com/nandha3d/loanapp/actions/runs/47878520085 — applies to prior head only |
| Exact change comparison | https://github.com/nandha3d/loanapp/compare/f4612551...ce178a05 |
| Project documentation | https://app.notion.com/p/42d663464b7781428595f5f87de93a8c |

At the 8 December review, the new commit added substantial customer forms and API commands for members, shares, FD/RD, lending, collections, teller, finance, policy decisions and compliance. It also introduced a shared policy decision panel, 31 target intent types and CSV report generation. These improvements must be retained.

The developer reported 185/185 calculation tests, 20/20 ledger tests, 21 Nidhi migration files, zero Prisma drift, 3,378 web localization keys across six languages, and a passing expanded local Chromium/API scenario. Those results are developer-reported for `ce178a05`; the independent review observed successful backend/policy and scoped staff checks, with migrated MySQL/browser and Flutter verification not yet completed. Local Prisma generation was reportedly skipped due to a Windows engine file lock. Recheck all of this on the latest remote commit; do not treat old CI or a local workaround as current release evidence.

## 3. Branch strategy and execution order

Use one final corrective feature branch, proposed name `fix/nidhi-v4-final-customer-readiness`, targeting `integration/nidhi-v4-customer-product` directly. One developer may execute the entire specification. If two developers work on it, coordinate the same requirements through separate focused commits or explicitly approved non-overlapping PRs; one owner coordinates shared financial contracts, schema and CI.

Before starting:

1. Fetch remote refs, inspect open PRs, exact-head CI and working-tree status. Preserve any unrelated user edits; do not stash/reset/overwrite work without coordination. Review the latest V4 diff and existing implementation before changing anything. If a finding is already fixed, verify it and record the exact evidence rather than duplicate it.
2. If the current integration head is red, identify and correct genuine baseline failures. An in-progress workflow is not a pass. Do not weaken controls, bypass tests or reuse a production secret.
3. Create the branch only if it does not already exist; otherwise inspect and reuse the intended branch safely. Example on a clean worktree:

```bash
git fetch origin --prune
git switch integration/nidhi-v4-customer-product
git pull --ff-only origin integration/nidhi-v4-customer-product
git rev-parse HEAD
git switch -c fix/nidhi-v4-final-customer-readiness
```

4. Work in the order below. Use focused commits per work package; keep financial/control fixes separately reviewable from UI changes.
5. Open a PR targeting the V4 integration branch. Synchronize to its latest head and run required exact-head checks. No self-approval, force-push to integration, or merge without owner authorization. After authorized integration merge, require green post-merge CI. A later release PR from V4 to `nidhi-care` is a separate owner decision, not part of automatic execution.

| Work package | Priority | Output |
|---|---|---|
| F01 | P0 | Safe policy evidence and maker/checker decision workflow |
| F02 | P0 | Historically accurate customer reports and report-level authorization |
| F03 | P0 | Atomic, immutable approval decisions and accurate UI semantics |
| F04 | P0 | Complete customer financial UI/API parity |
| F05 | P0 | Actual customer browser transaction tests and security regressions |
| F06 | P0 | Release evidence, exact-head CI and integration readiness |

## 4. Non-negotiable engineering requirements

- One common financial ledger, shared Prisma schema, exact decimal or integer paise arithmetic, immutable posted events, compensating reversals, exact idempotency and atomic transaction semantics.
- Reuse canonical domain services and financial intent builders. No browser-supplied authoritative balances, arbitrary allocation or direct database updates as a substitute for a business transaction.
- Enforce tenant, branch, edition, active user, scoped authority, current policy and subscription permissions server-side. UI visibility is not authorization. Developer administrators must not become customer financial checkers by default.
- Maintain independent maker/checker approval and immutable intent binding; revalidate authority and evidence at execution time. Never introduce a parallel approval engine that bypasses existing financial services.
- Use current global LoanApp components, theme tokens, layouts, tables, fields, dialogs and navigation. No separate hardcoded design system, generic AI dashboard, dummy controls, fake financial data or unexplained raw IDs in customer forms.
- Maintain English, Tamil, Hindi, Telugu, Kannada and Malayalam. Localize all new labels, statuses, descriptions, errors and accessibility text. Preserve responsive desktop/tablet/mobile web.
- Keep `NIDHI_CORE` edition isolation and `microlending` internal app type; retain `/nidhi` engineering sandbox and `/nidhi/app` customer workspace under their existing gated profiles. EnvKit local synthetic data and Mailpit are the current acceptance environment. Do not expose sandbox or development-only authentication shortcuts to customers.
- Do not enable actual funds, remote hosted deployment or production financial execution. Preserve fail-closed gates even after commercial activation. External customer, CA, CS, legal, bank and Tally approvals cannot be fabricated.
- Do not edit applied SQL migrations. If a schema change is essential, add a coordinated forward migration; test clean and upgrade paths. Preserve all previously merged functionality and legacy microlending behavior.

## 5. F01 — Policy decision evidence and safe defaults

### Confirmed finding

`components/nidhi/CustomerPolicyDecisionPanel.tsx` initializes the evidence field with `verified-evidence-01`, applicable rule outcomes with `PASS`, and existing-obligation confirmation with the required flag. `lib/nidhi/customerPolicyDecision.ts` computes authoritative target identity, but builds policy facts using submitted rule outcomes, evidence reference and obligation assertion. A server-computed hash binds intent; it does not prove that manually asserted facts are true.

Sources:
- https://github.com/nandha3d/loanapp/blob/ce178a05/components/nidhi/CustomerPolicyDecisionPanel.tsx
- https://github.com/nandha3d/loanapp/blob/ce178a05/lib/nidhi/customerPolicyDecision.ts#L942-L1010

### Required implementation

1. Initialize evidence blank, each applicable manual rule `UNRESOLVED`, and obligation verification as unconfirmed. Remove all automatic PASS fallbacks, placeholder evidence values and affirmative default selections. Make missing evidence and unresolved outcomes visible; allow recording an honest unresolved/failed assessment if supported, but never permit it to authorize an operation contrary to the approved policy.
2. Reset stale verification state and recorded decision references when the transaction target, amount, date, collateral, branch, applicable rules or policy version changes. Prevent a prior positive assessment from visually carrying over to a different transaction. Use a stable canonical target identity, not just component render identity.
3. Build a rule-by-rule evidence catalogue covering all 31 current target kinds. Identify which facts are authoritative system-derived facts, externally verified manual facts, and approved exceptions. Derive objectively verifiable information from scoped database records, such as active membership, ownership, available share/deposit balances, verified payment evidence, outstanding obligations, applicable policy, collateral reservations and branch/period status. Do not let a maker override a negative derived fact by selecting PASS.
4. For manual rules, require a meaningful evidence reference linked to a scoped, accessible record or explicitly approved attestation with reason, verifier, timestamp, policy version and immutable audit evidence. A free-text placeholder alone is not verified evidence. A test fixture reference may be used only in the isolated synthetic test profile and must be distinguishable from actual customer evidence. Use existing document/evidence infrastructure; add persistent evidence models only if necessary and through reviewed migrations.
5. Validate on the server, not only in the React form: exact target, rule set, effective policy, evidence provenance, scope, obligation status, expiry and current maker grant. Reject unsupported rule IDs, missing required facts, unverified objective PASS claims and stale or mismatched evidence. Maintain the approved policy semantics for legally permitted existing-obligation servicing; do not flatten all policy commands into a single simplistic rule.
6. Preserve canonical intent hash and single-use financial execution contracts. Checker must independently review relevant evidence and transaction terms and execute only the matching current intent. Prevent maker execution, self-approval, expired/revoked authority, changed parameters and replay of consumed decisions. Where authorization is already enforced in a domain service, reuse it rather than duplicate or loosen it.
7. Provide a user-friendly decision summary with evidence state, policy version, evaluation outcome, next allowed action and reason. Translate rule descriptions and PASS/FAIL/UNRESOLVED labels using current locale dictionaries. Internal IDs may remain audit details, not the primary UI label. Show only applicable decisions in the checker selector and avoid automatic selection of unrelated decisions.

### Acceptance tests

- Fresh UI displays blank evidence and no pre-approved rules/obligation; change of target clears prior assessment.
- Direct API attempts with missing/placeholder/unrelated evidence, manually forged objective PASS, mismatched scope, incomplete rules, expired policy and revoked role are denied or recorded as non-executable according to policy.
- Proper synthetic verified evidence creates a valid maker decision; independent checker completes matching transaction; changed intent fails; concurrent duplicate execution posts once.
- FAIL/UNRESOLVED behavior matches approved rule policy and never silently becomes ALLOW; tests cover existing-obligation exception handling.
- Parameterized contract tests cover every current policy target kind and representative real customer UI actions across modules.

## 6. F02 — Correct historical reports and report authorization

### Confirmed findings

`lib/nidhi/customerReports.ts` implements CSV reports, but `LOAN_OUTSTANDING_AND_OVERDUE` and `NPA_AND_PROVISIONING` filter by start date and read current `outstandingPrincipal`, loan status and `npaDaysOverdue`. The NPA report uses tenant-wide records and does not show the same explicit superadmin-checker restriction used for selected statutory reports. Audit all report codes, not only these two. A filename containing an as-of date does not make a current-state register historical.

Sources:
- https://github.com/nandha3d/loanapp/blob/ce178a05/lib/nidhi/customerReports.ts#L154-L250
- https://github.com/nandha3d/loanapp/blob/ce178a05/app/api/nidhi/customer/governance/route.ts#L80-L115

### Required implementation: reporting correctness

1. Define report semantics for each of the 11 catalogue codes plus compliance: current register, dated transaction activity or authoritative point-in-time report. Define business-date/time-zone cutoffs and effective policy versions explicitly. If historical status cannot be reconstructed, expose current-state data honestly and reject or clearly label unsupported historical requests; do not present misleading historical financial reports.
2. Reuse the existing canonical historical balance, liability, NPA and effective-dated event helpers in `lib/nidhi/reports.ts` and lending/ledger services. Reconstruct loan exposure, installment obligations, overdue days, active/closed status, provision and collateral classification as of the requested date from authoritative events and applicable policy, including repayments, reversals, closures, rescheduling, write-off/recovery and subsequent changes. A closed loan today may still be active in a prior report. Never use today's status to exclude historical exposure.
3. Reconcile dated deposit balances and paid interest, share and dividend records, teller daybook, trial balance and statutory workpapers with effective-dated evidence. Where an export is a contract register rather than an accounting ledger, label columns and report title accordingly. Historical values must be reproducible after a later transaction or reversal. Do not change established approved calculation formulas without documented policy and tests.
4. Review all CSV downloads for completeness, field meanings, date handling, valid report codes, appropriate masking and financial precision. The current implementation generates CSV in memory; do not call this streaming unless actually implemented. Introduce bounded pagination or approved large-export handling if needed; do not silently truncate.
5. Preserve CSV formula-injection protection, including hostile leading whitespace/control characters, delimiter/quote/newline content; verify filenames, content type, `no-store`, audit and permission checks. Do not expose confidential member/bank identifiers or sensitive evidence through export.

### Required implementation: explicit report capability matrix

For each report define allowed roles, financial authority if necessary, branch/company scope, permitted fields, and any approved data export capability. Branch users see only records from their authorized branch; company-wide NPA, dividend, statutory and director reports require explicit authorized entity-level capability. Never infer unrestricted tenant access from a branch grant or superadmin display label alone. Server must validate current actor, report code, scope, date and capability for every GET/download. Apply the same policy to page data, direct URLs, API endpoints and exports. Review `tenantScope` queries for dividend and NPA reports and any similar finance/report endpoint.

### Acceptance tests

| ID | Scenario | Expected outcome |
|---|---|---|
| R01 | ₹100,000 outstanding on 30 Nov; ₹20,000 repayment on 5 Dec | 30 Nov report ₹100,000; 5 Dec report ₹80,000, assuming no other movements |
| R02 | Loan closed after historical cutoff | Included with correct historical exposure before closure |
| R03 | Payment reversed after cutoff | Original historical balance remains reproducible; later report reflects reversal |
| R04 | Later installment payment/policy change | Historical overdue days and provisioning use effective date and approved policy |
| R05 | FD interest paid after cutoff; deposit reversal or closure later | Dated liability reconciles to ledger and paid-interest treatment |
| R06 | Branch A user requests branch B or tenant-wide NPA/dividends | Unauthorized access denied or strictly scoped according to matrix |
| R07 | Authorized company-level compliance checker | Only approved reports and fields across authorized entity scope |
| R08 | All 11 catalogue codes plus compliance | Valid date, correct output schema, reconciled totals, scoped/masked data; unsupported histories explicitly identified |
| R09 | Malicious CSV input and direct unauthorized download | Safe serialization, denied export, no leakage |

Use actual synthetic transactions through business services for historical tests. Compare report values against independently expected amounts and the canonical ledger. Do not merely assert HTTP 200 or non-empty CSV.

## 7. F03 — Approval center concurrency and immutable intent

### Confirmed finding

`lib/nidhi/approvals.ts` reads an approval request before its update transaction, computes a payload hash from the same current payload passed to the evaluator, updates the row without a pending-state predicate, and returns `executionAllowed: false`, `intentBound: false`. The current center is a review mechanism, not an executable financial authorization. Concurrent reviewers may both observe a pending request and record conflicting decisions. Hashing the same mutable payload twice is not independent stale-intent verification.

Source: https://github.com/nandha3d/loanapp/blob/ce178a05/lib/nidhi/approvals.ts#L169-L303

### Required implementation

1. Inventory every request type displayed in the center and classify it as review-only, exception resolution or financial execution authorization. Document the existing canonical approval/policy decision contract for each. Do not turn all generic approvals into executable commands by setting boolean flags to true.
2. Bind executable approvals to an immutable submitted intent and its persisted hash/version, approved policy, scope, resource, amount, relevant evidence, submitting maker and expiry. Compare against that persisted original intent and current resource state, not a hash computed only at review time. For older records without trustworthy immutable intent, block execution and require resubmission or clearly designated review-only status.
3. Review and transition inside a single database transaction using row lock or atomic conditional update with tenant/branch/appType, expected pending status and expected version/intent. Check exactly one record transitioned; on conflict return a clear already-reviewed/stale conflict response. Audit only the successful transition within the same transaction.
4. Revalidate current checker grant, maker-checker independence, request scope, active user, expiry, policy and evidence inside the transaction. Validate actual resource ownership for every supported resource type, not only loan. Do not allow requester branch alone to authorize an unrelated entity.
5. For executable types, invoke the existing authorized domain workflow with single-use bound approval, actual business transaction, exact replay and atomic evidence consumption. If execution is a separate step, expose `approved, pending execution` distinctly and do not report money posted until canonical execution succeeds. Handle errors and retry with safe idempotency, never duplicate posting. Preserve audit and original intent.
6. For review-only items, explicitly label the UI as review/acknowledgment, not financial approval or execution. Provide clear links to the appropriate authorized transaction workflow. Reject/review reasons and immutable review history should be visible. Maker can see own requests; checker sees only authorized queue. Use existing components and localized state labels.

### Acceptance tests

- Two independent authorized checkers race approve/reject on one pending request: exactly one wins, one conflict, one successful audit entry.
- Same actor, revoked/expired checker, altered payload, stale resource version, cross-branch and cross-tenant requests are rejected.
- Tampered amount, collateral, payment reference or policy version cannot reuse approval.
- Approved executable transaction posts once; replay returns original result or fails safely; failure rolls back posting/consumption as contract specifies.
- Review-only action never changes ledger or falsely reports execution. UI clearly distinguishes approved, rejected, pending execution, executed and exception states.
- Actual browser approval review plus execution in at least one financial module; negative concurrency and tamper tests at service/API level.

## 8. F04 — Complete remaining customer UI/API bindings and workflows

The latest commit contains most major transaction controls. Preserve them. The following are remaining candidates confirmed by the preceding source review or requiring explicit parity verification. First compare actual rendered forms, API schemas, maker/checker rules and canonical service functions on the latest head. Do not claim a workflow is complete just because a command string or a data register exists.

### 8.1 Deposit servicing and product administration

Files: `app/nidhi/app/deposits/CustomerDepositsClient.tsx`, `app/api/nidhi/customer/deposits/route.ts`, `lib/nidhi/customerDeposits.ts`, canonical `lib/nidhi/deposits/*` and policy decision helpers.

- Bind RD receipt quotation where required before posting; show server-derived installment allocation and amount. Ensure maker can prepare any required intent and checker can execute without copying raw JSON.
- Complete accrual correction quotation and execution (`quoteAccrualCorrection`, `executeAccrualCorrection`) with reason, original event, before/after effective dates and approval. Expose an actionable correction work queue, not just a register.
- Complete unclaimed maturity claim and settlement (`settleUnclaimedMaturity`) and maturity-list/forecast interaction; verify eligible claimant evidence, legal approval, liability and payout reconciliation. Do not simulate deceased or disputed claims as approved without evidence.
- Add customer deposit product/limit administration for draft/versioned terms, maker proposal, independent approval/publish, effective dates and read-only approved versions using existing domain services. Include necessary customer API bindings for `approveDepositLimits`, `publishDepositProduct` and related existing functions. Never invent regulatory thresholds. If a policy-dependent execution is blocked, display a reason and keep the affected capability disabled.
- Verify full FD and RD customer journey: approved product, quotation, application, approval, verified funding/contribution, receipt, correction, maturity/early closure, payout or renewal, and historical statement. Distinguish quotation, liability, pending payout, settled and renewed states.

### 8.2 Accounting, withholding, payouts and reconciliation

Files: `app/nidhi/app/accounting/CustomerAccountingClient.tsx`, `app/api/nidhi/customer/finance/route.ts`, `lib/nidhi/customerFinance.ts`, canonical payout/banking/accounting services.

- Connect `proposeWithholdingPolicy`, `approveWithholdingPolicy`, `previewPeriodicPayouts`, `recordPayoutOutcome`, `settleBankSplit` and `returnBankSplit` to role-appropriate forms and decision flows. A policy target selector alone is not an executable transaction control.
- Verify payout preparation, checker approval, export, bank confirmation/outcome, definitive failure/return and safe retry. Unknown outcomes must not be retried as if failed. Preserve exact bank evidence and prevent duplicate consumption.
- Provide bank statement import staging/validation, matching and reconciliation/exception actions using existing banking services where implemented. Distinguish import, preview, authorized matching and confirmed posting. Customer-specific live bank formats remain gated; synthetic approved fixtures are sufficient for local testing, not bank acceptance.
- Audit chart of accounts, journal and general ledger drill-down, trial balance, accounting period controls and financial statements against V4 scope. Implement missing customer-facing read/authorized operations using existing ledger interfaces. Do not allow direct edits to posted journals; use approved compensating entries. If a statement is not implemented or lacks approved mapping, label and gate it rather than fabricate results.
- Verify bank/Tally download access, content hashes, manifests, export totals and replay handling. Do not claim external Tally import certification unless actually performed with approved environment.

### 8.3 Teller, vault, handover and cheques

Files: `app/nidhi/app/teller/CustomerTellerClient.tsx`, `app/api/nidhi/customer/teller/route.ts`, `lib/nidhi/customerCollectionsTeller.ts`, `lib/nidhi/teller.ts`.

- Complete vault-to-teller and teller-to-vault movement, cash handover, independent acknowledgment/approval and reconciliation using existing financial/cash transfer services. If a service is missing, implement narrowly using canonical teller movements and ledger contracts after reviewing V2/V3 scope; no new independent cash book.
- Confirm cheque receive, present, clearance and return controls are all available through rendered forms, not only `settleCheque` API. Keep pending cheques distinct from cash. Verify exact original allocation reversal after clearance, no LIFO fallback, exactly-once bank evidence, and recovery exception if collateral already released.
- Verify actual day-close, variance approval and reopen actions use matching denomination intent and reconcile physical cash, vault movement and ledger. Locked business day must reject unauthorized posting; reopening needs independent approval and audit.

### 8.4 Verify adjacent customer flows and close genuine remaining gaps

- Members/shares: verify member details, nominee maintenance, approval, subscription, allotment, certificate issue/view/print, transfer, dividend preparation/execution and eligible redemption/exit or approved claim cases. Share redemption and legally dependent exceptional cases must be explicitly implemented under approved scope or documented as blocked; no silent omission.
- Lending: actual customer forms for FD-backed, gold and property workflows, policy decision, terms approval, sanction, disbursement, collection and settlement/release. Verify eligible collateral selectors, evidence and independent execution; no closure based solely on zero principal if other obligations remain.
- Collections: verify cash, approved digital, cheque, RD and applicable FD/fee workflows; server-derived allocations, receipts/printing, exact reversals and duplicate evidence rejection. No unverified payment shown as settled.
- Dashboard and reports: compare required V4 metrics against source. Expand genuine missing financial measures using canonical queries; show date/scope and unavailable values honestly. Preserve existing page/layout design.
- Staff/company/auth: regression test invite, first-admin login, MFA, recovery, role grant/revoke, session revocation, branch access, locale, commercial activation and isolation. No unnecessary reimplementation.

### UI acceptance criteria for every command

Create a route/action matrix containing: requirement ID, screen, visible control, role, API command, domain service, required policy/evidence, response/state, test and status. For each in-scope operation, the authorized user can discover the action, select valid scoped business records, submit validated inputs, review authoritative results and complete the maker/checker handoff through UI. Provide loading, empty, validation, denied, conflict, error and success states. Use readable labels and business identifiers rather than raw UUIDs or arbitrary evidence strings. No unsupported action may masquerade as functional. Avoid unrelated visual redesign; maintain accessibility and responsive layout.

## 9. F05 — Real customer browser journeys and financial regression

### Confirmed testing limitation

`tests/e2e-business/nidhiBrowserApi.test.ts` has approximately 800 newly added lines and exercises substantial financial operations using authenticated Playwright `ctx.request.post(...)`. This verifies authenticated APIs and persisted state, but not necessarily rendered form behavior. Preserve these API tests; add real browser journeys rather than replacing useful service coverage.

Source: https://github.com/nandha3d/loanapp/blob/ce178a05/tests/e2e-business/nidhiBrowserApi.test.ts#L1970-L2750

### Test design

Use disposable migrated MySQL/EnvKit, isolated test secrets and synthetic records, existing Mailpit and Playwright setup. Fixture setup may seed required users, approved synthetic policies, customer records and bank evidence; do not directly update business workflow outputs to pretend that a transaction succeeded. Use separate authenticated browser contexts for maker and checker, teller and read-only roles. Actual operations must go through rendered form controls, clicks, visible status and receipt/record confirmation; API/DB reads may independently verify resulting state. Prefer stable accessible selectors/test IDs and deterministic fixture dates. Do not use arbitrary sleeps, blanket retries or swallowed failures to achieve a green run.

| Journey ID | Required rendered customer journey | State and control assertions |
|---|---|---|
| B01 | Developer registry → isolated local customer preparation → first admin invite → login/MFA | Separate DB, invitation once, no cross-edition session, no live execution |
| B02 | Staff invite → accept → scoped grant → revoke; company/branch and profile | Immediate permission/session enforcement; maker/checker independence |
| B03 | Member application → maker evidence → checker approval → nominee verification | Correct member state; no self-approval/cross-branch action |
| B04 | Share request → payment → allotment → certificate → transfer; dividend preparation and authorized payout | Share register and ledger reconcile; duplicate and conflicting requests denied |
| B05 | Product/limit proposal → approval; FD quote/application → approval/funding | Approved effective terms, verified bank evidence once, receipt and liability |
| B06 | RD quote/contribution → partial/complete receipt → reversal; accrual correction | Actual installment allocations, interest and effective-dated journal amounts |
| B07 | Maturity quote → approval → payout or renewal; premature/unclaimed case where approved | Correct liabilities, no duplicate principal, liens and withholding validated |
| B08 | FD lien loan: terms → sanction → funding → actual repayments → release | Exact intent, all obligations and lien closure reconcile |
| B09 | Gold and property loan journeys using approved synthetic evidence | Collateral eligibility, reservation and release; no duplicated pledge |
| B10 | Cash collection, digital confirmation, receipt print and reversal | Exact allocation/evidence, no duplicate posting, actual UI success state |
| B11 | Teller opening → vault/handover → cheque receive/present/clear/return | Cash and bank distinct, original allocations reversed, reconciliation exception if needed |
| B12 | Teller day close → variance approval → lock → authorized reopen | Denomination totals and independent approval; unauthorized posting denied |
| B13 | Payout batch → review → export → confirm/outcome/return/retry → bank split reconcile | Exact evidence, unknown outcome blocked, ledger reconciles |
| B14 | Approval center review and one bound executable financial workflow | Atomic transition, tamper denial, single-use execution, clear UI state |
| B15 | Historical report selection/download; all catalogue permissions | Correct dated values, branch restrictions, CSV safety |
| B16 | Existing engineering sandbox and ordinary microlending flows | Compatibility and edition isolation retained |

For every applicable journey, assert customer-facing success/failure state, persisted business record, exact financial event/journal and relevant reconciliation. Test direct URL and API authorization as negatives. Include missing/unverified evidence, wrong role, cross-branch/tenant, conflicting replay, concurrent submission, stale decision and closed day where relevant. Cover all critical paths; representative combinations can share fixtures but test outcomes must be separately identifiable. Capture redacted screenshots or traces for successful workflows and negative states. Test desktop, tablet and mobile web widths, accessibility (keyboard/focus/contrast), all six locale dictionaries and representative rendered localized forms. A screenshot of an empty page is not workflow evidence.

## 10. F06 — CI, database verification, documentation and release gates

### Required verification

Inspect `package.json`, current CI definitions and engineering reference for supported commands. Run the actual repository equivalents of:

```bash
npx prisma validate
npx prisma generate
npm run typecheck
npm run i18n:check
npm run test:calc
npm run test:ci
npm run test:ci:nidhi
npm run test:ci:nidhi-dev2
npm run test:ci:nidhi-browser
```

Also run the existing provisioning regression, required production build, security/lint/policy checks, migration validation and existing Flutter compatibility checks according to current scripts/CI. Do not invent script names: if a script differs, document the actual command. Do not skip Prisma generation because of a local file lock; resolve the environment safely or use a fresh isolated CI workspace. Do not edit production guards, mock financial services in acceptance tests, or hide failing cases.

- Preserve or improve the 185 calculation and 20 migrated ledger test baseline; record actual totals, including new tests.
- Verify all 21 existing Nidhi migrations (plus any approved additive migrations) on disposable fresh and supported prior-schema upgrade databases; validate data preservation, constraints, immutable ledger protections and zero schema drift. No destructive reset of shared/customer databases or `db push` substitute for migration validation.
- Require the expanded actual browser suite and provisioning suite in hosted CI. Distinguish executed/passed/failed/skipped. A green build without required workflow tests is not a release gate pass.
- Verify exact corrective PR head and latest target integration combination. After authorized merge, check exact integration commit CI, source tree and ancestry. A previous green run on `f4612551` or `ce178a05` does not establish the corrected head.
- Run synthetic local acceptance in the existing customer profile and independently reconcile representative balances, receipts, teller totals and reports. Keep engineering sandbox separate. Do not test actual funds or real banking credentials.

### Evidence deliverables

Update existing V4 documentation and `SESSION_MEMORY.md`; do not duplicate or overwrite historical evidence. Add one consolidated report, recommended path `docs/NidhiCore_V4/evidence/V4_1_FINAL_CUSTOMER_READINESS.md`, plus test artifacts as needed. Update `CUSTOMER_WORKFLOW_GAP_AUDIT.md`, `CUSTOMER_UI_GO_NO_GO.md`, customer UI/API traceability and browser evidence files with the actual results. If the owner authorizes Notion updates, update the existing NidhiCore master page and relevant numbered subpages rather than create a duplicate project hub.

The consolidated report must include:

| Evidence area | Required details |
|---|---|
| Repository | Base SHA, final PR SHA, actual PR link, target, exact CI links, independent review status |
| Findings F01–F06 | Root cause, changes, relevant file/line references, test IDs, result, residual risk |
| Customer UI/API coverage | Every in-scope command mapped to actual form/control, role, service and test; missing or blocked entries explicit |
| Financial correctness | Historical report comparisons, ledger/subledger and teller reconciliation, evidence/replay/approval results |
| Tests | Actual suite counts, executed browser journeys, screenshots/traces, security/locale/build outcomes, failures/skips |
| Migrations | Applied migration list, clean/upgrade results, drift, rollback/forward-fix notes |
| External dependencies | Approved policy/CA/CS/legal, real bank/Tally, migration/UAT, hosting, security and recovery acceptance |
| Readiness | GO/NO-GO per gate, owner actions and remaining limitations |

Use statuses: **verified**, **implemented but not verified**, **partial**, **blocked by external approval**, **excluded by explicit scope**, **not implemented**. Do not use percentage complete without a defined denominator. Correct stale status text such as provisioning invitation pending when later PR evidence establishes local completion; retain the old report as historical where appropriate.

### Final merge and release decisions

| Gate | GO conditions |
|---|---|
| Corrective PR into V4 integration | F01–F05 engineering-resolvable defects closed, required tests green on exact head, no unexplained reconciliation or critical security issue, independent review and explicit owner authorization |
| V4 integration readiness | Corrective PR actually integrated, post-merge CI green, complete customer action traceability, local synthetic acceptance evidence |
| Release PR into `nidhi-care` | Owner authorizes opening/reviewing release PR; verify canonical base, ancestry, complete diff, exact merge candidate CI, independent review and post-merge checks; no automatic merge |
| Local customer demo/UAT | Approved local scope, synthetic isolated EnvKit data, complete supported workflows, pilot role assignment, documented exclusions and customer acceptance for intended use |
| Hosted UAT | Deferred; separate approved hosting, isolation, secrets and security plan required |
| Production financial execution | NO-GO until all signed statutory, product, accounting, banking, Tally, data migration, access governance, security, backup/restore and customer acceptance gates are fulfilled and explicit operation-level release authorization is granted |

No PR approval, customer license activation or local demonstration authorizes actual money movement. Do not remove the existing deployment guards as a shortcut.

## 11. Final developer completion checklist

- [ ] Latest remote V4 baseline and CI independently checked; no duplicated implementation.
- [ ] Policy evidence starts unverified; objectively verifiable facts are server-derived and intent/evidence/authority are bound.
- [ ] Historical loan/NPA and all dated report semantics are correct, tested and appropriately labeled.
- [ ] Every report/download has explicit role and branch/entity authorization.
- [ ] Approval concurrency, immutable intent and review-vs-execution semantics corrected.
- [ ] Remaining deposits, product master, accounting, withholding, bank reconciliation, vault/handover and other in-scope UI bindings completed or explicitly gated by genuine external dependencies.
- [ ] Customer route/action matrix shows functioning authorized controls, not registers or API-only commands.
- [ ] Real customer browser form journeys execute actual financial transactions with independent ledger assertions.
- [ ] Existing regression, migration clean/upgrade, zero drift, Prisma generation, build, security and six-language checks pass.
- [ ] No unrelated redesign, second ledger, Fineract integration, new Flutter development or production activation.
- [ ] Final evidence and repository documentation updated; open/blocked issues and actual CI status reported accurately.
- [ ] Corrective PR targets V4 integration; independent review and explicit merge authorization requested.
- [ ] Release PR to `nidhi-care` is separately gated and not merged without owner approval.

## 12. Final execution instruction

Proceed with implementation of all F01–F06 work packages. Use the existing NidhiCore V2/V3/V4 architecture and the current integrated customer application. Do not stop after changing default values or adding buttons. Trace every affected control through authorized APIs, canonical financial services, persistent evidence, ledger reconciliation and actual browser execution.

If an issue has already been corrected at the latest head, demonstrate it with current code and tests. If a genuine business decision or external approval is missing, record the dependency, implement safe configurable support where appropriate, and keep the affected operation disabled. Do not fabricate approvals or classify blocked features as complete.

Return one consolidated completion report and actual corrective PR link with exact commit CI evidence. Request independent review and owner merge approval only after the defined engineering gates pass. Keep production financial execution disabled.
