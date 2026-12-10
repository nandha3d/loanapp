# COL — Collateral valuation, pledge & custody: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Canonical gold/property/FD-lien records present; physical custody lifecycle incomplete/unverified. Silver and other types require scope/legal approval.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Appraisal form, item/packet barcode, photos, vault location, custody handover, revaluation, release and recovery queues.

## Backend and data completion
Versioned valuation, approved LTV, immutable custody events, lien uniqueness and settlement check; approved recovery/legal process.

## Dependencies
LON,DOC,TEL,REG,REC

## User stories and acceptance criteria

### US-COL-001 · Gold/silver valuation
**Requirement:** FR-COL-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want gold/silver valuation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete gold appraisal; silver only if approved.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-001-01` — Gross/net weights and purity validated; rate source and valuation timestamp recorded
- [ ] `AC-COL-001-02` — Loanable amount applies approved legal and internal caps; manual override requires evidence and approval
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-002 · Other security
**Requirement:** FR-COL-002 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want other security to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify property/FD lien title and uniqueness.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-002-01` — Type-specific evidence, value, ownership and maturity/encumbrance checks required
- [ ] `AC-COL-002-02` — Ineligible security cannot be pledged; duplicate active pledge is blocked or reviewed per approved rule
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-003 · Pledge and vault
**Requirement:** FR-COL-003 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want pledge and vault to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete physical packet and vault workflow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-003-01` — Unique packet/barcode, item list and vault location recorded
- [ ] `AC-COL-003-02` — Dual custody acceptance required; disbursement blocked until pledge/custody verified
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-004 · Custody movement
**Requirement:** FR-COL-004 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want custody movement to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement dual-control custody movement.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-004-01` — Each movement has source, destination, time and responsible staff
- [ ] `AC-COL-004-02` — Inventory discrepancies create exceptions; cannot silently edit prior event
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-005 · Revaluation
**Requirement:** FR-COL-005 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want revaluation to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify/implement revaluation and exception workflow.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-005-01` — New valuation retains original and approved source
- [ ] `AC-COL-005-02` — Coverage breach triggers review rather than automatic seizure or unauthorised charges
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-006 · Release
**Requirement:** FR-COL-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want release to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test authorized release after zero liability.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-006-01` — Loan settlement or legally approved substitution verified; independent release approval and recipient evidence required
- [ ] `AC-COL-006-02` — Packet cannot be released twice; custody history remains intact
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-COL-007 · Recovery disposal
**Requirement:** FR-COL-007 | **Original priority:** P0 | **Triage:** Unverified — inspect first
**Story:** As an authorized business user (where applicable), I want recovery disposal to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement approved recovery/disposal route if absent.
**Original acceptance tests (not run in this review):**
- [ ] `AC-COL-007-01` — Notice evidence, waiting period and approval checked per policy; no automatic disposal solely from arrears
- [ ] `AC-COL-007-02` — Proceeds allocation, surplus/refund and shortfall reconcile to loan and ledger
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Appraise synthetic gold, pledge and store, transfer with dual acknowledgment, revalue, settle and release; deny early or duplicate release.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
