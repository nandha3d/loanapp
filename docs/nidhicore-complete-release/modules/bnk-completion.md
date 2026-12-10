# BNK — Banking & reconciliation: completion PRD

**Owner:** Dev 1 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Synthetic import, split, payout/return and Tally artifacts exist; live formats/providers and full rendered batch pending.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Bank register, statement preview/import, matching, exception, payout confirmation/return, reconciliation close and Tally export.

## Backend and data completion
Scoped bank line and exact settlement evidence, duplicate protection, ambiguous payment handling, approved adapters isolated from sandbox.

## Dependencies
GL,PAY,TEL,SEC

## User stories and acceptance criteria

### US-BNK-001 · Bank accounts
**Requirement:** FR-BNK-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want bank accounts to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify bank account scope and approval.
**Original acceptance tests (not run in this review):**
- [ ] `AC-BNK-001-01` — Account details masked and ownership evidence required
- [ ] `AC-BNK-001-02` — New or changed payout account needs independent approval
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-BNK-002 · Statement import
**Requirement:** FR-BNK-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want statement import to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Re-run rendered synthetic import.
**Original acceptance tests (not run in this review):**
- [ ] `AC-BNK-002-01` — Duplicate file/line detection; invalid format rejected with row errors
- [ ] `AC-BNK-002-02` — Original file and import checksum retained; no automatic GL posting solely from import
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-BNK-003 · Reconciliation
**Requirement:** FR-BNK-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want reconciliation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete matching and split exception workflow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-BNK-003-01` — Supports controlled one-to-one and split matching; amounts and currency reconcile
- [ ] `AC-BNK-003-02` — Unmatched items remain visible; manual match requires reason
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-BNK-004 · Payout batch
**Requirement:** FR-BNK-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want payout batch to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete payout batch to return/retry rendered journey.
**Original acceptance tests (not run in this review):**
- [ ] `AC-BNK-004-01` — Payee, amount and source record validated; maker/checker required
- [ ] `AC-BNK-004-02` — Provider status reconciled; failed/unknown payments not blindly retried; idempotency prevents duplicate
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-BNK-005 · Reconciliation close
**Requirement:** FR-BNK-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want reconciliation close to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete reconciliation close and signed bank/Tally mapping.
**Original acceptance tests (not run in this review):**
- [ ] `AC-BNK-005-01` — Opening plus movements equals ending statement balance; unmatched items documented
- [ ] `AC-BNK-005-02` — Final report retained with approval and source snapshot
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Import synthetic statement, match/split, payout, return/retry, reject duplicate and close reconciled period; validate manifest totals.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
