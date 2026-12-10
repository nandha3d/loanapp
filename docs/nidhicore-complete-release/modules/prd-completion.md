# PRD — Financial product configuration: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Versioned schemes and quotes exist; initial deposit creation UI gap noted in B05.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Create initial deposit scheme without preexisting template; compare versions, propose, approve, retire and preview quote.

## Backend and data completion
Effective dates and immutable accepted terms; server calculation; reject unsigned/ineligible policy or invalid rate limits.

## Dependencies
INT,REG,SEC,GL

## User stories and acceptance criteria

### US-PRD-001 · Deposit scheme
**Requirement:** FR-PRD-001 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want deposit scheme to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete initial deposit scheme creation UI.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PRD-001-01` — Required term, amount, rate, method and posting map are present; rule conflicts block approval
- [ ] `AC-PRD-001-02` — Scheme cannot be opened until approved and effective
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PRD-002 · Loan scheme
**Requirement:** FR-PRD-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want loan scheme to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify loan terms version and security classes.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PRD-002-01` — Only permitted security types and reducing-balance rules may be published
- [ ] `AC-PRD-002-02` — Rate spread, tenure and collateral limits are validated against applicable approved rule version
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PRD-003 · Versioning
**Requirement:** FR-PRD-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want versioning to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Prove effective-date contract immutability.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PRD-003-01` — Existing accounts retain contractual version unless lawful approved change explicitly applies
- [ ] `AC-PRD-003-02` — Overlapping active versions for same tier are rejected; historical quotes reproducible
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PRD-004 · Approval and retirement
**Requirement:** FR-PRD-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want approval and retirement to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test approval/retirement and no new opening against retired terms.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PRD-004-01` — Maker/checker separation and approval evidence required
- [ ] `AC-PRD-004-02` — Retired product blocks new openings but supports existing servicing
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PRD-005 · Quote calculator
**Requirement:** FR-PRD-005 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want quote calculator to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify quote and execution consistency.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PRD-005-01` — Quote displays assumptions, schedule and expiry/version; no financial posting occurs
- [ ] `AC-PRD-005-02` — Invalid or out-of-range inputs show rule-specific errors
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Create initial synthetic FD scheme, approve, quote, revise and prove existing contracts remain unchanged.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
