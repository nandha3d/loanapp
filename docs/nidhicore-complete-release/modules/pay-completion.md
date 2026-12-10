# PAY — Collections, receipts & payments: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Cash/digital evidence/cheque/reversal commands present; live provider and field handover pending.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Unified receipt and allocation preview, payment status, cheque handling, reversal reason, handover acknowledgment.

## Backend and data completion
Idempotent payment events; verified bank evidence, pending/cleared distinctions; correct receipt and reversal posting; no unsupported field deposits.

## Dependencies
LON,RD,TEL,BNK,GL

## User stories and acceptance criteria

### US-PAY-001 · Unified collection
**Requirement:** FR-PAY-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want unified collection to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify combined collection allocation and source.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-001-01` — Shows account-level due amounts; allocation totals equal payment
- [ ] `AC-PAY-001-02` — Only authorised accounts and modes accepted; transaction and ledger commit atomically
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PAY-002 · Digital payment
**Requirement:** FR-PAY-002 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want digital payment to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify synthetic digital confirmation; provider approval separate.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-002-01` — Provider callback or verified reconciliation determines status; screenshots alone do not prove payment
- [ ] `AC-PAY-002-02` — Duplicate callbacks and references post only once; pending payment cannot be treated as cleared
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PAY-003 · Cheque clearing
**Requirement:** FR-PAY-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want cheque clearing to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test cheque presentation/clearance/return.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-003-01` — Cheque recorded as pending with reference; available balances unchanged until cleared
- [ ] `AC-PAY-003-02` — Dishonour reverses provisional entries per approved accounting map and alerts member if permitted
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PAY-004 · Receipt
**Requirement:** FR-PAY-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want receipt to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Prove rendered receipt print and audit.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-004-01` — Receipt includes unique reference, account allocation, amount, mode and status
- [ ] `AC-PAY-004-02` — Reprint is logged; voided receipt marked reversed and linked to corrective transaction
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PAY-005 · Reversal
**Requirement:** FR-PAY-005 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want reversal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify reversal and retry invariants.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-005-01` — Reason and original reference mandatory; settled dependencies checked
- [ ] `AC-PAY-005-02` — Reversal posts compensating entries once; original receipt and audit retained
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PAY-006 · Collection operations
**Requirement:** FR-PAY-006 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want collection operations to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete approved agent cash handover acknowledgment.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PAY-006-01` — Only approved office/channel workflows enabled; unapproved field agents or commission flows remain disabled
- [ ] `AC-PAY-006-02` — Collection register reconciles receipt totals, pending funds and teller/settlement records
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Collect cash and synthetic bank payment, verify receipt, return cheque, reverse once, handover and reconcile; reject duplicate/unauthorized payments.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
