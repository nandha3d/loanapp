# RPT — Reports, dashboards & exports: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Server dashboard, CSV authority and dated principal present; historical arrears/NPA/collateral and statements explicitly open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Date/branch filter, drill-down, current vs historical label, statements, report export and totals.

## Backend and data completion
As-of event semantics, reconciliation, branch/tenant permissions, CSV formula defense and audit.

## Dependencies
GL,REC,FD,RD,COL,REG

## User stories and acceptance criteria

### US-RPT-001 · Management dashboard
**Requirement:** FR-RPT-001 | **Original priority:** P1 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want management dashboard to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify server KPIs and branch totals.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RPT-001-01` — Metric definition, as-of time and branch scope displayed; deposits not confused with collections
- [ ] `AC-RPT-001-02` — Drilldown totals reconcile to source report; missing data flagged
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RPT-002 · Operational registers
**Requirement:** FR-RPT-002 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want operational registers to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete dated registers and deposit/member statements.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RPT-002-01` — Filters by date, branch, product and status; totals match source accounts
- [ ] `AC-RPT-002-02` — Unauthorised branches excluded even in export
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RPT-003 · Financial reports
**Requirement:** FR-RPT-003 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want financial reports to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete reconciled P&L/balance sheet reports.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RPT-003-01` — Approved fiscal period, report mapping and cutoff used; debit and credit totals reconcile
- [ ] `AC-RPT-003-02` — Exports reproducible from snapshot and include filters and generated time
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RPT-004 · Compliance reporting
**Requirement:** FR-RPT-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want compliance reporting to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Validate statutory workpaper and as-of semantics.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RPT-004-01` — Each metric links to source and rule version; exceptions shown clearly
- [ ] `AC-RPT-004-02` — Submission-ready dataset requires authorised review and reconciliation
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-RPT-005 · Export access
**Requirement:** FR-RPT-005 | **Original priority:** P1 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want export access to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify export authorization, formula defense and audit.
**Original acceptance tests (not run in this review):**
- [ ] `AC-RPT-005-01` — Export permission separate from viewing where required; fields masked by role
- [ ] `AC-RPT-005-02` — Large exports run as tracked jobs with expiry and audit record
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Compare report for historical date before later reversal, reconcile financial reports and export against ledger, deny unauthorized branch.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
