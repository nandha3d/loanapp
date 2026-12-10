# ORG — Organisation & branches: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Company and scoped branch context exist; hosted release and full branch lifecycle remain open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Company status, approval timeline, branch activation/closure and transfer screens; prevent ineligible branch use.

## Backend and data completion
Separate configured and operational branch; effective eligibility, authorization, transaction dependency and transfer guards.

## Dependencies
REG,SEC,GL

## User stories and acceptance criteria

### US-ORG-001 · Company profile
**Requirement:** FR-ORG-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want company profile to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify legal profile revisions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-001-01` — Required identifiers and dates are validated; identifiers are unique within the deployment
- [ ] `AC-ORG-001-02` — Changes to legal identifiers require approval and retain prior values
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-ORG-002 · Operating activation
**Requirement:** FR-ORG-002 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want operating activation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement operating eligibility approval and stop conditions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-002-01` — Draft and sandbox status cannot create live deposits or disburse loans through UI or API
- [ ] `AC-ORG-002-02` — Activation requires verified evidence, independent approval and effective date; suspension blocks new regulated activity while approved servicing remains available
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-ORG-003 · Branch lifecycle
**Requirement:** FR-ORG-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want branch lifecycle to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete planned/approved/active/inactive state transitions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-003-01` — New branch defaults to planned; state, district, address and supporting evidence are required
- [ ] `AC-ORG-003-02` — Activation checks company status, profitability history, filing status and required permission; failure records reasons and leaves branch inactive
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-ORG-004 · Branch controls
**Requirement:** FR-ORG-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want branch controls to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify scope and effective branch restrictions.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-004-01` — Only authorised roles may propose limits; new versions apply from approved effective date
- [ ] `AC-ORG-004-02` — A transaction beyond authority is routed for approval, not silently posted
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-ORG-005 · Branch transfer
**Requirement:** FR-ORG-005 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want branch transfer to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Trace transfer services and implement missing balanced interbranch workflow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-005-01` — Origin creates transfer; destination acknowledges receipt against same transfer reference
- [ ] `AC-ORG-005-02` — In-transit balance remains visible until receipt; rejection or reversal preserves both accounting legs
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-ORG-006 · Branch closure
**Requirement:** FR-ORG-006 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want branch closure to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify closure constraints, approval and archival.
**Original acceptance tests (not run in this review):**
- [ ] `AC-ORG-006-01` — Closure request requires evidence, settlement/recovery plan and approvals
- [ ] `AC-ORG-006-02` — New business is blocked at closed office; outstanding accounts are reassigned through controlled workflow without changing history
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Create planned branch; reject ineligible activation; approve eligible synthetic branch; reconcile transfers; block closure with open balances.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
