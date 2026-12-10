# RD — Recurring deposits: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Rendered receipt and allocation evidence exists; correction and maturity lifecycle partial.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Show schedule, overdue instalments, corrections, receipt and settlement/renewal; prevent stale quote.

## Backend and data completion
Canonical installment allocation, approved missed installment policy, accrual replay, reversals, settlement and rounding.

## Dependencies
PRD,MEM,INT,GL,PAY

## User stories and acceptance criteria

### US-RD-001 · RD opening
**Requirement:** FR-RD-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want rd opening to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify RD opening and schedule.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RD-001-01` — Tenure, instalment and member eligibility validated; schedule totals match terms
- [ ] `AC-RD-001-02` — Contract and cleared first payment are linked; duplicate submission is idempotent
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RD-002 · Instalment collection
**Requirement:** FR-RD-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want instalment collection to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Repeat rendered receipt and stored allocation assertions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RD-002-01` — Allocation order follows approved policy and displays outstanding amounts
- [ ] `AC-RD-002-02` — Partial/advance payments are either handled per approved policy or rejected without posting
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RD-003 · Missed instalment
**Requirement:** FR-RD-003 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want missed instalment to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify missed installment/late handling and approved terms.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RD-003-01` — Business date determines due status; missed amount and authorised adjustment shown separately
- [ ] `AC-RD-003-02` — Changing schedule requires approval and does not erase payment history
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RD-004 · Interest and maturity
**Requirement:** FR-RD-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want interest and maturity to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete interest/maturity and correction evidence.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RD-004-01` — Calculation uses actual approved value dates and missed payment treatment
- [ ] `AC-RD-004-02` — Repeat accrual job produces no duplicate; maturity quote reconciles principal and interest
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RD-005 · Closure and renewal
**Requirement:** FR-RD-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want closure and renewal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete closure and renewal journey.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RD-005-01` — Premature closure and maturity conditions validated; active lien blocks incompatible action
- [ ] `AC-RD-005-02` — Closure posts accounting and records final receipt; renewal creates linked new contract
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Open RD, post installments, miss one, reverse and correct, mature or close; reconcile allocation and ledger.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
