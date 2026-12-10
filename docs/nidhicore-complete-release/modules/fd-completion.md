# FD — Fixed deposits: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Quote, application, funding and settlement bindings exist; full maturity and exceptional claims open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Complete FD opening, certificate, accrual, lien and maturity/premature/claim workflows using existing controls.

## Backend and data completion
Cleared funding, exact approved settlement, immutable accrual and corrections, liens, tax and claimant evidence.

## Dependencies
PRD,MEM,INT,GL,BNK

## User stories and acceptance criteria

### US-FD-001 · FD opening
**Requirement:** FR-FD-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want fd opening to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify quote/application/approval/cleared funding.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-001-01` — Company/branch/member/product eligibility and capacity are checked at commit
- [ ] `AC-FD-001-02` — Account remains pending until approved cleared funds; duplicate funding request creates one receipt
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-002 · Certificate
**Requirement:** FR-FD-002 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want certificate to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Inspect certificate template and issue/reprint controls.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-002-01` — Certificate includes principal, rate, dates, contract version and required disclosures
- [ ] `AC-FD-002-02` — Reprints use same certificate identity and are logged; amendments require controlled correction
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-003 · Accrual and payout
**Requirement:** FR-FD-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want accrual and payout to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete periodic accrual/payout and ledger evidence.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-003-01` — Approved day count and payout rules calculate reproducibly; repeat job does not duplicate accrual
- [ ] `AC-FD-003-02` — Payout reconciles payable and cash/bank or withholding; failures remain payable
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-004 · Lien
**Requirement:** FR-FD-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want lien to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify FD lien and release restrictions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-004-01` — Lien cannot exceed eligible unpledged amount; competing requests are serialised
- [ ] `AC-FD-004-02` — Closure and renewal respect active lien; release requires verified loan settlement or approved substitution
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-005 · Maturity settlement
**Requirement:** FR-FD-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want maturity settlement to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete maturity settlement/payout/renewal browser flow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-005-01` — Settlement quote includes principal, interest, tax and prior payouts; no double payout
- [ ] `AC-FD-005-02` — Renewal is linked to old contract and new approved version; closure and posting commit together
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-006 · Premature closure
**Requirement:** FR-FD-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want premature closure to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test premature penalty and exact approved settlement.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-006-01` — Lock-in and exceptions are checked; quote shows adjustment and requires approval
- [ ] `AC-FD-006-02` — Rejected quote does not mutate balances; successful settlement reverses/adjusts accrual as approved
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-FD-007 · Nominee claim
**Requirement:** FR-FD-007 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want nominee claim to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement deceased/disputed nominee claim separately from original depositor claim.
**Original acceptance tests (not run in this review):**
- [ ] `AC-FD-007-01` — Claim documentation and legal approval required; special interest treatment uses approved rule
- [ ] `AC-FD-007-02` — Beneficiary payment and account closure remain traceable
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Open and fund FD, accrue and settle, deny duplicate payout or lien-blocked closure; compare quote, balance, receipt and journal.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
