# INT — Interest, schedules & tax: completion PRD

**Owner:** Dev 1 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Calculation suites and withholding/accrual services exist; client-approved reference vectors pending.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Explain quote, schedule, rate version, tax and correction preview; show accrual status and exception history.

## Backend and data completion
Decimal arithmetic, approved conventions, business dates, replay-safe jobs, tax rules, immutable adjustment with independent review.

## Dependencies
PRD,GL,FD,RD,LON,REG

## User stories and acceptance criteria

### US-INT-001 · FD/RD calculation
**Requirement:** FR-INT-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want fd/rd calculation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Validate FD/RD against signed vectors.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-001-01` — Formula includes rate basis, compounding, actual dates and rounding; worked examples signed by CA
- [ ] `AC-INT-001-02` — Leap year, irregular month and premature closure cases match reference expected values
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-INT-002 · Reducing-balance loan
**Requirement:** FR-INT-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want reducing-balance loan to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Validate reducing-balance loan and allocation.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-002-01` — Principal decreases according to approved allocation; sum of scheduled principal equals financed principal
- [ ] `AC-INT-002-02` — Last instalment adjusts rounding; reschedule only under approved policy with version history
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-INT-003 · Daily and periodic jobs
**Requirement:** FR-INT-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want daily and periodic jobs to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify scheduler retry and catch-up.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-003-01` — Each account/date/policy combination unique; retry produces no duplicate
- [ ] `AC-INT-003-02` — Failed item isolated and surfaced; totals reconciled before batch completion
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-INT-004 · Tax withholding
**Requirement:** FR-INT-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want tax withholding to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Validate withholding thresholds and tax reporting with CA.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-004-01` — Approved rule version uses member classification, declarations, thresholds and effective date
- [ ] `AC-INT-004-02` — Gross interest, tax and net payout reconcile; missing required tax evidence routes for review
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-INT-005 · Calculation trace
**Requirement:** FR-INT-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want calculation trace to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Expose explainable calculation trace.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-005-01` — Trace stores input values, versions, date basis and intermediate results with masked PII
- [ ] `AC-INT-005-02` — Approved reference tests include boundary dates, zero/partial payments and rounding
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-INT-006 · Backdated correction
**Requirement:** FR-INT-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want backdated correction to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete backdated correction and closed-period rules.
**Original acceptance tests (not run in this review):**
- [ ] `AC-INT-006-01` — Original calculations retained; impacted dates and delta previewed
- [ ] `AC-INT-006-02` — Closed periods protected; approved adjustment posts once and reconciles affected subledger
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Compare independent CA-approved FD/RD/loan vectors including leap dates, rounding, overdue, early closure, tax and reversal; rerun jobs without duplicates.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
