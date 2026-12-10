# PLT — Platform, integrations & reliability: completion PRD

**Owner:** Dev 1 | **Release scope:** D0/CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
CI, local provisioning and migrations verified; hosted release, restore and production migration remain open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Hosted client login, demo banner, operator provisioning status, reset and monitoring; clear integration failures.

## Backend and data completion
Explicit hosted sandbox profile, separate DB/runtime/secrets, API idempotency, fake adapters and egress deny, scheduler retries, backup restore, migration rehearsal.

## Dependencies
SEC,AUD,GL,BNK

## User stories and acceptance criteria

### US-PLT-001 · Environment setup
**Requirement:** FR-PLT-001 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized operator or accountant (where applicable), I want environment setup to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement hosted demo environment gates.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-001-01` — Secrets managed outside source; test data synthetic or approved masked
- [ ] `AC-PLT-001-02` — Production changes require reviewed release and rollback plan
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-002 · Reliable API
**Requirement:** FR-PLT-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized operator or accountant (where applicable), I want reliable api to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify API idempotency and error contracts.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-002-01` — Same idempotency key and same payload returns original outcome; conflicting payload rejected
- [ ] `AC-PLT-002-02` — Database constraints and transaction locks prevent overdraw and aggregate capacity races
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-003 · Integration events
**Requirement:** FR-PLT-003 | **Original priority:** P1 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want integration events to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify integration events, retries and fake providers.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-003-01` — Signature, replay and correlation checks enforced where supported
- [ ] `AC-PLT-003-02` — Retries bounded; unknown settlement state reconciled before retry; dead-letter alerts assigned
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-004 · Scheduled jobs
**Requirement:** FR-PLT-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want scheduled jobs to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify scheduled jobs and concurrency.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-004-01` — Job run keyed by business date and target; locking prevents duplicate execution
- [ ] `AC-PLT-004-02` — Failures surface with affected records; rerun is controlled and reconciled
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-005 · Backup and restore
**Requirement:** FR-PLT-005 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized operator or accountant (where applicable), I want backup and restore to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Prove backup/restore and rollback.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-005-01` — Backup monitored and access restricted; restore drill verifies ledger and attachments
- [ ] `AC-PLT-005-02` — Actual RPO/RTO measured against agreed targets and exceptions reported
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-006 · Monitoring
**Requirement:** FR-PLT-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized operator or accountant (where applicable), I want monitoring to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement/verify monitoring and alert response.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-006-01` — Alerts for job failure, posting mismatch, callback errors and resource pressure
- [ ] `AC-PLT-006-02` — Correlation IDs support diagnosis without exposing PII; escalation owner defined
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-PLT-007 · Opening data
**Requirement:** FR-PLT-007 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized operator or accountant (where applicable), I want opening data to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Rehearse migration/opening balances with representative synthetic data.
**Original acceptance tests (not run in this review):**
- [ ] `AC-PLT-007-01` — Import dry run validates mapping and rejects duplicates; no live member data migration assumed
- [ ] `AC-PLT-007-02` — Approved opening journal balances and subledgers reconcile before activation
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Deploy exact SHA; deny unsafe config/egress; restore isolated sandbox; rehearse opening data and reconcile; prove alerts and rollback.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
