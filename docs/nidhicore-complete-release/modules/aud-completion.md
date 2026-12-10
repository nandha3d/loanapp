# AUD — Audit, security & privacy: completion PRD

**Owner:** Dev 1 | **Release scope:** D0/CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Audit events and authority checks exist; hosted security, access review, privacy and recovery evidence pending.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Audit view/export with redaction, access review and incident operator workflows; never expose developer audit to client.

## Backend and data completion
Immutable audit events, retention and privacy controls, no secrets in telemetry, least privilege and incident procedure.

## Dependencies
SEC,PLT,DOC

## User stories and acceptance criteria

### US-AUD-001 · Audit events
**Requirement:** FR-AUD-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized compliance reviewer (where applicable), I want audit events to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify immutable audit linkage and completeness.
**Original acceptance tests (not run in this review):**
- [ ] `AC-AUD-001-01` — Append-only events include actor, action, object, timestamp, branch and correlation ID
- [ ] `AC-AUD-001-02` — Sensitive values masked; alteration/deletion attempts denied and monitored
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-AUD-002 · Access review
**Requirement:** FR-AUD-002 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want access review to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete periodic access review.
**Original acceptance tests (not run in this review):**
- [ ] `AC-AUD-002-01` — Report lists roles, scopes, last use and privileged changes
- [ ] `AC-AUD-002-02` — Approved revocation takes effect immediately and retains evidence
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-AUD-003 · Privacy controls
**Requirement:** FR-AUD-003 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want privacy controls to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Confirm privacy retention and redaction.
**Original acceptance tests (not run in this review):**
- [ ] `AC-AUD-003-01` — Only necessary fields collected; encryption and masking applied
- [ ] `AC-AUD-003-02` — Deletion/redaction requests reviewed against statutory retention and legal hold; no unlawful ledger deletion
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-AUD-004 · Incident handling
**Requirement:** FR-AUD-004 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized compliance reviewer (where applicable), I want incident handling to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement/test incident response and containment.
**Original acceptance tests (not run in this review):**
- [ ] `AC-AUD-004-01` — Incident tracks severity, evidence, owner, containment and notification assessment
- [ ] `AC-AUD-004-02` — Secrets never included in logs; access to evidence restricted
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-AUD-005 · Audit export
**Requirement:** FR-AUD-005 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized compliance reviewer (where applicable), I want audit export to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify audit export scope and integrity.
**Original acceptance tests (not run in this review):**
- [ ] `AC-AUD-005-01` — Authorised scope, time range and checksum recorded
- [ ] `AC-AUD-005-02` — Export is access logged and expires per policy
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Cross-tenant tests, sensitive data masking, access review, revoke credentials, incident drill and export audit integrity.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
