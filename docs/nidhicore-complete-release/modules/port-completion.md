# PORT — Member portal & branch employee experience: completion PRD

**Owner:** Dev 2 | **Release scope:** OPTIONAL/CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Staff workspace present; member self-service deferred. Member application and payment providers need separate acceptance.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Branch employee workflows and responsive access; optional member web/mobile login, balances, documents, requests, grievance and payments.

## Backend and data completion
Member-specific identity and ownership boundary, no staff API exposure, scoped read models, simulated payment adapter and grievance status.

## Dependencies
SEC,MEM,FD,RD,LON,PAY,DOC

## User stories and acceptance criteria

### US-PORT-001 · Member login
**Requirement:** FR-PORT-001 | **Original priority:** P1 | **Triage:** Optional — scope approval
**Story:** As a member (where applicable), I want member login to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement member-only identity.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-001-01` — Authentication verifies linked identity; guessed account IDs cannot expose another member
- [ ] `AC-PORT-001-02` — Rate limit, session expiry and device/session revocation supported
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PORT-002 · Account overview
**Requirement:** FR-PORT-002 | **Original priority:** P1 | **Triage:** Optional — scope approval
**Story:** As a member (where applicable), I want account overview to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement own-account overview.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-002-01` — Balances match approved source with as-of timestamp; pending payments distinguished
- [ ] `AC-PORT-002-02` — Only member-linked records and permitted nominee information displayed
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PORT-003 · Statements and requests
**Requirement:** FR-PORT-003 | **Original priority:** P1 | **Triage:** Optional — scope approval
**Story:** As a member (where applicable), I want statements and requests to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement own statements and service requests.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-003-01` — Document download scoped to own accounts; request gets reference and status
- [ ] `AC-PORT-003-02` — Sensitive changes require staff verification and approval; no direct financial data edits
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PORT-004 · Permitted payments
**Requirement:** FR-PORT-004 | **Original priority:** P1 | **Triage:** Optional — scope approval
**Story:** As a member (where applicable), I want permitted payments to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement approved payment initiation and callback.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-004-01` — Feature disabled until channel and legal approval; amount and target account validated
- [ ] `AC-PORT-004-02` — Pending/failure states clear; only confirmed settlement posts receipt once
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PORT-005 · Grievance
**Requirement:** FR-PORT-005 | **Original priority:** P1 | **Triage:** Optional — scope approval
**Story:** As a member (where applicable), I want grievance to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement grievance lifecycle.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-005-01` — Case ID, category, consent and status captured; member sees own cases only
- [ ] `AC-PORT-005-02` — Escalation and closure notes available; sensitive staff-only notes hidden
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PORT-006 · Branch workspace
**Requirement:** FR-PORT-006 | **Original priority:** P1 | **Triage:** Core present — verify
**Story:** As an authorized branch user (where applicable), I want branch workspace to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify existing branch workspace and mobile responsiveness.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PORT-006-01` — Dashboard shows scoped tasks, cash position and alerts according to role
- [ ] `AC-PORT-006-02` — All actions use same core APIs and checks as head-office portal; no offline financial posting by default
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Member A cannot see B; download own statement; submit request; simulate payment once; revoke session. Staff regressions remain mandatory.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
