# SEC — Identity, roles & approvals: completion PRD

**Owner:** Dev 1 | **Release scope:** D0/CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Local invites, MFA, delegated grants and sessions are verified in part; hosted viewer and full review lifecycle need proof.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Invitation, role matrix, MFA enrollment, approvals inbox with separate executable vs acknowledgment actions; revoke sessions.

## Backend and data completion
Hosted invitation and expiry, server-enforced least privilege, per-command scope, deny self-approval, immediate session invalidation.

## Dependencies
ORG,AUD,PLT

## User stories and acceptance criteria

### US-SEC-001 · Staff onboarding
**Requirement:** FR-SEC-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want staff onboarding to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Extend invite contract to hosted demo.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-001-01` — Invitation expires and requires verified enrolment; disabled users cannot authenticate
- [ ] `AC-SEC-001-02` — Role assignment is approved and recorded; no implicit access to other offices
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SEC-002 · Authentication
**Requirement:** FR-SEC-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want authentication to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify MFA and recovery.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-002-01` — Invalid credentials return generic error and throttling applies
- [ ] `AC-SEC-002-02` — Privileged access requires MFA; session expiry and revocation are enforced server-side
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SEC-003 · Scoped permissions
**Requirement:** FR-SEC-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want scoped permissions to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify every endpoint and Server Action scope.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-003-01` — Cross-branch and cross-company requests return denial even with a guessed record ID
- [ ] `AC-SEC-003-02` — Report exports enforce the same filters as screens
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SEC-004 · Approval rules
**Requirement:** FR-SEC-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want approval rules to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Exercise independent maker/checker approval and stale intent rejection.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-004-01` — Rules are versioned by action, amount and scope; missing rule fails closed
- [ ] `AC-SEC-004-02` — Maker cannot approve own restricted request even with multiple roles
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SEC-005 · Approval inbox
**Requirement:** FR-SEC-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want approval inbox to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete rendered approval inbox and execution evidence.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-005-01` — Approval shows amount, maker, policy and supporting records; reason is mandatory for rejection
- [ ] `AC-SEC-005-02` — Concurrent approvals cannot execute the same action twice; expired or changed request requires reapproval
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SEC-006 · Access revocation
**Requirement:** FR-SEC-006 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want access revocation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify grant and session revocation.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SEC-006-01` — Revocation terminates active tokens and blocks future requests
- [ ] `AC-SEC-006-02` — Pending tasks are reassigned explicitly; historical creator and approver identities remain unchanged
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Invite maker/checker, reject cross-branch and self-approval, revoke during active session, confirm no ledger movement for review-only acknowledgment.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
