# REG — Regulatory controls & statutory compliance: completion PRD

**Owner:** Dev 1 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Versioned policy, NOF/reserve, evidence and NDH-3 workpaper present; complete rule-source and objective checks plus 31 negative contracts open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Rule catalogue, effective date/source, eligibility dashboard, filing calendar and exception review; identify manual evidence.

## Backend and data completion
CA/CS-approved applicable rule versions, canonical data derivation, fail-closed when unresolved; complete 31 negative contracts and boundary cases.

## Dependencies
ORG,MEM,PRD,GL,INT,AUD

## User stories and acceptance criteria

### US-REG-001 · Rule governance
**Requirement:** FR-REG-001 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized compliance reviewer (where applicable), I want rule governance to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete source catalogue and approval.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-001-01` — Each rule has citation, applicability, effective date, approved interpretation and checker
- [ ] `AC-REG-001-02` — Unapproved rule cannot govern live operations; mandatory law cannot be bypassed by ordinary override
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-002 · Company status
**Requirement:** FR-REG-002 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want company status to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete company declaration/operating status gate.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-002-01` — Missing or rejected declaration/required evidence blocks new regulated transactions
- [ ] `AC-REG-002-02` — Suspension does not automatically prevent legally required repayment or member settlement; authorised servicing paths recorded
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-003 · NOF and reserve
**Requirement:** FR-REG-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized compliance reviewer (where applicable), I want nof and reserve to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Validate NOF/reserve calculations with signed inputs.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-003-01` — Metric calculation uses approved measurement date and source; unavailable evidence clearly marked
- [ ] `AC-REG-003-02` — New deposit check uses atomic company-wide capacity; reserve shortfall routes as approved rule requires
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-004 · Loan and product limits
**Requirement:** FR-REG-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want loan and product limits to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete exposure and product boundary tests.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-004-01` — Boundary cases include exact slab thresholds, previous defaults, joint holders and first-year data
- [ ] `AC-REG-004-02` — Failed check returns reason and rule version; stale data cannot be accepted silently
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-005 · Branch eligibility
**Requirement:** FR-REG-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want branch eligibility to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete statutory branch eligibility and closure.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-005-01` — Branch activation evaluates three-year profitability and other applicable conditions, permission and evidence
- [ ] `AC-REG-005-02` — Planned branches cannot transact; approval and closure evidence retained
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-006 · Statutory calendar
**Requirement:** FR-REG-006 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized compliance reviewer (where applicable), I want statutory calendar to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify applicable filing calendar and workpapers.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-006-01` — Form applicability derived from approved company cohort and dates; NDH-2 includes applicable permission workflows
- [ ] `AC-REG-006-02` — Export reconciles to source snapshots; submission acknowledgment uploaded manually; no direct filing assumed
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REG-007 · Exceptions and audit
**Requirement:** FR-REG-007 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want exceptions and audit to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete exception resolution, 31 negative contracts and audit.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REG-007-01` — Exceptions include severity, owner, due date and resolution evidence
- [ ] `AC-REG-007-02` — Critical compliance failures block applicable actions; closure does not erase evaluation history
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Block ineligible activation/member/deposit/loan/branch, test exact signed boundaries and independent attestations; reconcile statutory workpaper.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
