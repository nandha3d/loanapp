# REC — Arrears, classification & recovery: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
NPA/overdue related evidence exists; historical classification and full recovery/provisioning not established.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Aged arrears dashboard, history, classification review, contact tasks, settlement/write-off and collateral recovery approval.

## Backend and data completion
As-of due/repayment allocation, approved classification and provisioning, immutable change events and recovery accounting.

## Dependencies
LON,INT,GL,REG,COL

## User stories and acceptance criteria

### US-REC-001 · Arrears
**Requirement:** FR-REC-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want arrears to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete dated arrears and aging.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REC-001-01` — Days past due computed from actual unpaid schedule and approved business date
- [ ] `AC-REC-001-02` — Partial payment updates component arrears; delinquency history retained
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REC-002 · Asset classification
**Requirement:** FR-REC-002 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want asset classification to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete historical asset classification.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REC-002-01` — Rule version and as-of date stored; no generic RBI 90-day assumption
- [ ] `AC-REC-002-02` — Manual classification changes require evidence and independent review
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REC-003 · Provisioning
**Requirement:** FR-REC-003 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want provisioning to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement approved provisioning and reversal.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REC-003-01` — Approved class and basis determine provision; batch delta shown against previous balance
- [ ] `AC-REC-003-02` — Approved posting reconciles GL; rerun idempotent
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REC-004 · Recovery follow-up
**Requirement:** FR-REC-004 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want recovery follow-up to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement recovery follow-up evidence and queue if absent.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REC-004-01` — Communication templates and contact access approved; time and outcome captured
- [ ] `AC-REC-004-02` — No automatic harassment, unauthorised fees or asset seizure; disputes routed for review
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-REC-005 · Settlement/write-off
**Requirement:** FR-REC-005 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want settlement/write-off to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement approved settlement/write-off with accounting.
**Original acceptance tests (not run in this review):**
- [ ] `AC-REC-005-01` — Authority, evidence, amount and legal policy checked; write-off distinct from debt forgiveness
- [ ] `AC-REC-005-02` — Accounting, residual claims and collateral status reconcile and remain traceable
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Miss due dates, calculate as-of arrears, classify and provision, cure or settle, reconcile historical and current snapshots.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
