# LON — Secured loan origination & servicing: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Gold/property/FD-lien services, quote/sanction/funding/settlement present; full B08–B09 browser coverage partial.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Complete application with existing collateral picker, sanction, disbursement, schedule, part-payment, foreclosure and release.

## Backend and data completion
Member eligibility, approved security and exposure, reducing balance, atomic payout and repayment, collateral release guard.

## Dependencies
MEM,COL,PRD,INT,REG,GL,PAY

## User stories and acceptance criteria

### US-LON-001 · Application
**Requirement:** FR-LON-001 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want application to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete collateral-linked rendered application.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-001-01` — Eligible individual member, shareholding, declared company and branch verified
- [ ] `AC-LON-001-02` — Non-member, unsecured and prohibited products are rejected even through API
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-002 · Eligibility
**Requirement:** FR-LON-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want eligibility to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify eligibility, exposure and negative limits.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-002-01` — Shows each cap, applicable rule version, evidence date and binding constraint
- [ ] `AC-LON-002-02` — Missing first-year audited basis or unresolved default blocks decision pending approved interpretation; concurrent exposure requests rechecked at disbursement
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-003 · Sanction
**Requirement:** FR-LON-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want sanction to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test independent sanction and stale quote.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-003-01` — Approval includes terms, valuation validity, exposure and expiry
- [ ] `AC-LON-003-02` — Changed principal or terms invalidate prior approval; same maker cannot approve restricted request
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-004 · Disbursement
**Requirement:** FR-LON-004 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want disbursement to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Test exact approved funding and idempotency.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-004-01` — System rechecks eligibility, custody, agreement, sanction and payment mode at commit
- [ ] `AC-LON-004-02` — External payment failure stays pending/failed with no duplicate or premature final posting; confirmation posts once
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-005 · Repayment
**Requirement:** FR-LON-005 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want repayment to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify allocation, schedule and journal.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-005-01` — Allocation follows approved waterfall and shows principal, interest and permitted charges
- [ ] `AC-LON-005-02` — Schedule recalculates only per contract; duplicate request produces one receipt
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-006 · Part-payment and foreclosure
**Requirement:** FR-LON-006 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want part-payment and foreclosure to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete part-payment/foreclosure policy and rendered proof.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-006-01` — Quote includes as-of date, outstanding principal, accrued interest and approved charges
- [ ] `AC-LON-006-02` — Final payment revalidates quote, posts once and updates schedule or closes loan
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-LON-007 · Closure
**Requirement:** FR-LON-007 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want closure to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete closure and collateral release proof.
**Original acceptance tests (not run in this review):**
- [ ] `AC-LON-007-01` — All amounts settled or approved write-off recorded; no unsettled payment pending
- [ ] `AC-LON-007-02` — Release request is separate custody approval; closure certificate and history remain available
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
For each supported security, quote, sanction, fund, repay and settle; deny unsecured, excess limit, duplicate disbursement and early release.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
