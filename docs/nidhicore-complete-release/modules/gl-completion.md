# GL — General ledger & financial accounting: completion PRD

**Owner:** Dev 1 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Dedicated double entry, journal and period controls exist; financial statements require signed mappings; voucher/carry-forward proof unknown.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Chart mapping, vouchers, ledger drill-down, cash/bank book, trial balance, P&L, balance sheet, period close and year opening.

## Backend and data completion
Atomic balanced posting, immutable events, approved account taxonomy and signed statement mappings; reconcile opening/closing and subledgers.

## Dependencies
All financial modules,INT,BNK

## User stories and acceptance criteria

### US-GL-001 · Chart and posting rules
**Requirement:** FR-GL-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want chart and posting rules to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Confirm CA chart and posting rules for every event.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-001-01` — Account code unique; accounts referenced by posted entries cannot be deleted
- [ ] `AC-GL-001-02` — Mapping version approved before product activation; missing mapping blocks transaction
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-002 · Atomic journal
**Requirement:** FR-GL-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want atomic journal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Prove atomic journals and rollback.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-002-01` — Journal debits equal credits; currency fixed precision; branch and event references required
- [ ] `AC-GL-002-02` — Business event and ledger commit atomically; duplicate event key rejected safely
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-003 · Manual voucher
**Requirement:** FR-GL-003 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized operator or accountant (where applicable), I want manual voucher to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement maker-checker manual vouchers.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-003-01` — Balanced lines, reason and supporting evidence required; restricted control accounts require approved workflow
- [ ] `AC-GL-003-02` — Maker/checker and period validation enforced at posting
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-004 · Financial reversal
**Requirement:** FR-GL-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want financial reversal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify immutable reversals.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-004-01` — Original entries immutable; correction has reason, reference and independent approval
- [ ] `AC-GL-004-02` — Reversal/adjustment reconciles operational balance and GL; repeated execution blocked
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-005 · Subledger reconciliation
**Requirement:** FR-GL-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want subledger reconciliation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete subledger and bank reconciliation coverage.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-005-01` — As-of cutoff and control accounts shown; difference drilldown references source events
- [ ] `AC-GL-005-02` — Unexplained differences become exceptions; reconciliation cannot silently force balances
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-006 · Statements
**Requirement:** FR-GL-006 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized operator or accountant (where applicable), I want statements to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement/validate signed financial statement mappings and reports.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-006-01` — Report uses approved mapping and cutoff; balances reproducible from journal
- [ ] `AC-GL-006-02` — Branch consolidated report eliminates appropriate inter-office balances; export totals match screen
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-GL-007 · Period close
**Requirement:** FR-GL-007 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want period close to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify period close and financial-year carry-forward.
**Original acceptance tests (not run in this review):**
- [ ] `AC-GL-007-01` — Unposted batches and unresolved critical differences block close; approval evidence required
- [ ] `AC-GL-007-02` — Locked period rejects ordinary posting; reopening is restricted and logged; carry-forward idempotent
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Post FD, loan, repayment, share and cash transfer; reverse and close period; tie trial balance, P&L, balance sheet and next-year opening.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
