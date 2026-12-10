# SAV — Member savings deposits: completion PRD

**Owner:** Both | **Release scope:** OPTIONAL | **Status:** Open; no acceptance sign-off

## Baseline evidence
Explicitly optional and not included in current core; require client and CA/CS approval.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Savings scheme, member account, deposit/withdrawal, statement, interest, freeze and close.

## Backend and data completion
Separate savings contract and ledger, balance/withdrawal restrictions, interest rules, audit and approval; no overdraft or public deposits.

## Dependencies
MEM,PRD,INT,REG,GL,PAY

## User stories and acceptance criteria

### US-SAV-001 · Open savings
**Requirement:** FR-SAV-001 | **Original priority:** P0 if offered | **Triage:** Optional — scope approval
**Story:** As an authorized business user (where applicable), I want open savings to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement approved savings account opening.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SAV-001-01` — Member and shareholding checks pass; product published and lawful company/office status verified
- [ ] `AC-SAV-001-02` — Account number unique; no current-account or cheque-issuing functionality
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SAV-002 · Receive deposit
**Requirement:** FR-SAV-002 | **Original priority:** P0 if offered | **Triage:** Optional — scope approval
**Story:** As an authorized business user (where applicable), I want receive deposit to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement cleared deposit and receipt.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SAV-002-01` — Capacity and payment controls pass; cash/bank and liability posted together
- [ ] `AC-SAV-002-02` — Uncleared payment not available for withdrawal
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SAV-003 · Withdrawal
**Requirement:** FR-SAV-003 | **Original priority:** P0 if offered | **Triage:** Optional — scope approval
**Story:** As an authorized business user (where applicable), I want withdrawal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement withdrawal with balance and authorization checks.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SAV-003-01` — Available balance excludes holds and uncleared funds; simultaneous withdrawals cannot overdraw
- [ ] `AC-SAV-003-02` — Cash limits, identity, approval and payment mode checked before posting
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SAV-004 · Interest
**Requirement:** FR-SAV-004 | **Original priority:** P0 if offered | **Triage:** Optional — scope approval
**Story:** As an authorized business user (where applicable), I want interest to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement approved interest and withholding if applicable.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SAV-004-01` — Calculation applies approved interest-qualifying balance cap and rate basis, not simply all funds
- [ ] `AC-SAV-004-02` — Batch preview reconciles totals; retries do not duplicate credits
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SAV-005 · Freeze and closure
**Requirement:** FR-SAV-005 | **Original priority:** P0 if offered | **Triage:** Optional — scope approval
**Story:** As an authorized business user (where applicable), I want freeze and closure to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement freeze, unfreeze and closure.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SAV-005-01` — Freeze stores scope, reason and effective date; authorised servicing rules are explicit
- [ ] `AC-SAV-005-02` — Closure requires zero or settled balance and no active hold; statements remain accessible
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Approve scheme, open eligible member account, deposit, withdraw, accrue, freeze, reject unauthorized withdrawal and close with zero balance.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
