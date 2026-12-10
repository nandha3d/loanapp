# DOC — Documents, templates & notifications: completion PRD

**Owner:** Dev 2 | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Receipt and certificate printing present; template admin, notification delivery and retention proof incomplete.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Approved template library, preview and version history, evidence viewer, reminders and grievance evidence.

## Backend and data completion
Immutable document links, storage access, approved templates, sandbox watermark, outbox/dedupe and fake delivery adapters.

## Dependencies
MEM,FD,SHR,PAY,AUD,PLT

## User stories and acceptance criteria

### US-DOC-001 · Document generation
**Requirement:** FR-DOC-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized branch user (where applicable), I want document generation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify document generation and print.
**Original acceptance tests (not run in this review):**
- [ ] `AC-DOC-001-01` — Approved template/version and source transaction snapshot used; mandatory disclosures present
- [ ] `AC-DOC-001-02` — Document ID and checksum recorded; reprint does not create new financial transaction
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-DOC-002 · Evidence storage
**Requirement:** FR-DOC-002 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized branch user (where applicable), I want evidence storage to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify scoped evidence storage and retention.
**Original acceptance tests (not run in this review):**
- [ ] `AC-DOC-002-01` — File type/size validation, malware scan and access scope applied
- [ ] `AC-DOC-002-02` — Download links short-lived; sensitive access logged; retention and legal hold enforced
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-DOC-003 · Template approval
**Requirement:** FR-DOC-003 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized branch user (where applicable), I want template approval to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement template approval/versioning if absent.
**Original acceptance tests (not run in this review):**
- [ ] `AC-DOC-003-01` — Draft preview has placeholders and language review; authorised approval required
- [ ] `AC-DOC-003-02` — Existing issued documents preserve old version
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-DOC-004 · Reminders
**Requirement:** FR-DOC-004 | **Original priority:** P1 | **Triage:** Unverified — inspect first
**Story:** As an authorized branch user (where applicable), I want reminders to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement reminder outbox and consent.
**Original acceptance tests (not run in this review):**
- [ ] `AC-DOC-004-01` — Notification uses verified contact, permitted channel and applicable preferences
- [ ] `AC-DOC-004-02` — Duplicate batch messages prevented; delivery failure logged without altering financial status
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-DOC-005 · Grievance evidence
**Requirement:** FR-DOC-005 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized branch user (where applicable), I want grievance evidence to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement grievance evidence workflow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-DOC-005-01` — Access restricted; audit events link to case and member
- [ ] `AC-DOC-005-02` — Retention and redaction policy applied without deleting required financial history
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Generate and reprint receipt/certificate; reject cross-tenant file, preserve old template, send synthetic reminder exactly once.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
