# MEM — Membership, KYC & nominees: completion PRD

**Owner:** Dev 2 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Rendered membership approval with persisted state exists; other exceptional workflows partial.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Duplicate review queue, document detail, nominee change, complete member portfolio and exceptional claims screens.

## Backend and data completion
Canonical member identity matching, versioned evidence, claim/exit restrictions, approval and audit linkage.

## Dependencies
SEC,SHR,DOC,REG

## User stories and acceptance criteria

### US-MEM-001 · Member application
**Requirement:** FR-MEM-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized branch user (where applicable), I want member application to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Re-run rendered membership application.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-001-01` — Mandatory fields and permitted member type are validated; entity membership is blocked
- [ ] `AC-MEM-001-02` — Draft cannot open financial products; application gets unique reference
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-002 · Duplicate review
**Requirement:** FR-MEM-002 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized branch user (where applicable), I want duplicate review to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Inspect duplicate matching and resolve approved merge/rejection handling.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-002-01` — Exact identity matches and potential fuzzy matches are flagged before approval
- [ ] `AC-MEM-002-02` — Only authorised reviewer can resolve a potential duplicate with reason; no automatic merge of financial records
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-003 · KYC verification
**Requirement:** FR-MEM-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized branch user (where applicable), I want kyc verification to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify evidence upload and KYC rejection.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-003-01` — Document type, expiry if relevant, verification status and reviewer are captured
- [ ] `AC-MEM-003-02` — Rejected documents block activation; sensitive identifiers are masked and access logged
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-004 · Membership activation
**Requirement:** FR-MEM-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized branch user (where applicable), I want membership activation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Re-run membership approval with persisted state.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-004-01` — Activation requires approval, KYC and applicable shareholding conditions
- [ ] `AC-MEM-004-02` — Member ID is unique company-wide; concurrent activation cannot create duplicate membership
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-005 · Nominee changes
**Requirement:** FR-MEM-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized branch user (where applicable), I want nominee changes to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete rendered nominee lifecycle.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-005-01` — Nominee relationship and required proof are captured; amendments retain previous versions
- [ ] `AC-MEM-005-02` — Sensitive changes require authenticated request and independent approval as policy requires
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-006 · Member 360
**Requirement:** FR-MEM-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized branch user (where applicable), I want member 360 to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Reconcile member 360 balances and scoped statements.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-006-01` — Balances match underlying ledgers as of displayed time
- [ ] `AC-MEM-006-02` — Scope restrictions and masked fields apply; member profile does not permit direct balance edits
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-MEM-007 · Exit and claims
**Requirement:** FR-MEM-007 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized branch user (where applicable), I want exit and claims to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete exceptional exit and claimant review.
**Original acceptance tests (not run in this review):**
- [ ] `AC-MEM-007-01` — Exit checks outstanding liabilities, liens and share obligations; unresolved items block completion
- [ ] `AC-MEM-007-02` — Claimant evidence, approval and accounting settlement are recorded; history is preserved
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Approve member through independent checker; detect duplicate; change nominee without history loss; reject exit with obligations; process approved synthetic claim.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
