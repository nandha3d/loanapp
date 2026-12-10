# TEL — Cashier, vault & day closing: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Teller session, denominations, variance and reopening exist; separate vault/drawer posting legs and handover explicitly pending.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Vault and drawer balances, transfer initiator/receiver, in-transit queue, denomination count, variance and day close/reopen.

## Backend and data completion
Approved vault/drawer chart mapping, dual acknowledgment, balanced legs, no double-counted cash; lock closed day.

## Dependencies
GL,PAY,SEC,ORG

## User stories and acceptance criteria

### US-TEL-001 · Session opening
**Requirement:** FR-TEL-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want session opening to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify authorized opening and opening balance.
**Original acceptance tests (not run in this review):**
- [ ] `AC-TEL-001-01` — One active session per assigned till; prior close or authorised opening evidence required
- [ ] `AC-TEL-001-02` — Opening amount matches handover; no posting before open
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-TEL-002 · Cash receipt/payment
**Requirement:** FR-TEL-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want cash receipt/payment to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify teller posting and session restriction.
**Original acceptance tests (not run in this review):**
- [ ] `AC-TEL-002-01` — Session active, currency amount and limits validated; outgoing cash cannot exceed authorised available cash
- [ ] `AC-TEL-002-02` — Ledger and till balance update together; retries cannot double post
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-TEL-003 · Cash transfer
**Requirement:** FR-TEL-003 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want cash transfer to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement vault/drawer transfer and acknowledgment.
**Original acceptance tests (not run in this review):**
- [ ] `AC-TEL-003-01` — Sender and receiver acknowledge same transfer; pending transfer visible
- [ ] `AC-TEL-003-02` — Rejected transfer returns through controlled workflow and balances reconcile
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-TEL-004 · Cash count
**Requirement:** FR-TEL-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want cash count to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify denomination count and variance binding.
**Original acceptance tests (not run in this review):**
- [ ] `AC-TEL-004-01` — Denominations total automatically compared with expected cash
- [ ] `AC-TEL-004-02` — Discrepancy recorded separately; cashier cannot self-approve adjustment
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-TEL-005 · Day close
**Requirement:** FR-TEL-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want day close to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete close/reopen browser and ledger proof.
**Original acceptance tests (not run in this review):**
- [ ] `AC-TEL-005-01` — Open sessions, unresolved transfers or unapproved discrepancy block close
- [ ] `AC-TEL-005-02` — After close new postings require next business date or authorised correction process
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Open teller, transfer vault cash to drawer, collect/disburse, count, approve variance, close, reject late posting and reconcile.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
