# SHR — Shares & dividends: completion PRD

**Owner:** Both | **Release scope:** CORE | **Status:** Open; no acceptance sign-off

## Baseline evidence
Subscription, allotment, certificate, transfer and dividend bindings exist; share redemption explicitly open.

See [branch assessment](../01-branch-and-prd-assessment.md) and its pinned repository sources. Status below is a planning classification, not a new source audit.

## UI completion
Redemption/refund, transmission, deceased/disputed cases; complete certificate and dividend review screens.

## Backend and data completion
Approved entitlement and share register history, liability and payout postings, replay protection, dependency checks before exit.

## Dependencies
MEM,REG,GL,BNK

## User stories and acceptance criteria

### US-SHR-001 · Share subscription
**Requirement:** FR-SHR-001 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want share subscription to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify subscription and payment linkage.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SHR-001-01` — Payment links to application and posts to approved pending capital account
- [ ] `AC-SHR-001-02` — Cancelled or rejected application follows authorised refund workflow
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SHR-002 · Allotment
**Requirement:** FR-SHR-002 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want allotment to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify allotment and certificate.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SHR-002-01` — Allotment respects authorised capital and applicable minimum holdings
- [ ] `AC-SHR-002-02` — Certificate numbers are unique; holding and equity posting update atomically
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SHR-003 · Share transfer
**Requirement:** FR-SHR-003 | **Original priority:** P0 | **Triage:** Core present — verify
**Story:** As an authorized business user (where applicable), I want share transfer to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Verify transfer approvals and holdings.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SHR-003-01` — Transfer checks outstanding deposit/loan restrictions and minimum holding; prohibited transfer is rejected
- [ ] `AC-SHR-003-02` — Both holdings and certificate histories reconcile after approval; transfer is not a cash withdrawal
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SHR-004 · Dividend
**Requirement:** FR-SHR-004 | **Original priority:** P0 | **Triage:** Partial / further evidence
**Story:** As an authorized business user (where applicable), I want dividend to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Complete dividend batch-to-settlement browser journey.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SHR-004-01` — Batch uses approved record date and legally permitted rate; duplicate batch execution is prevented
- [ ] `AC-SHR-004-02` — Payable, withholding where applicable and payment entries reconcile; failed payout remains payable
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

### US-SHR-005 · Refund or transmission
**Requirement:** FR-SHR-005 | **Original priority:** P0 | **Triage:** Reported gap / complete
**Story:** As an authorized business user (where applicable), I want refund or transmission to follow approved policy and produce reliable evidence, so that the corresponding operation can be completed safely.
**Remaining action:** Implement approved redemption/refund/transmission.
**Original acceptance tests (not run in this review):**
- [ ] `AC-SHR-005-01` — Legal evidence and independent approval required; outstanding liens and obligations are evaluated
- [ ] `AC-SHR-005-02` — Final holding and accounting entries reconcile; original certificate is marked appropriately rather than deleted
- [ ] Exercise original acceptance baseline with a positive and negative case in the correct scoped UI/API, or record approved exclusion.
- [ ] Confirm persisted state and audit; for financial events verify balanced journal, idempotency, exact amounts and no posting on rejection.
- [ ] Attach pinned commit, test evidence and reviewer sign-off; if existing functionality passes, close without rebuilding.

## End-to-end acceptance scenario
Subscribe and allot, transfer, declare/pay dividend, reject duplicate payout, redeem approved eligible shares with balanced journal and updated register.

## Release conditions
- [ ] All applicable original requirements mapped to implementation and test evidence.
- [ ] All relevant UI and direct API role/tenant/branch denials tested.
- [ ] Financial effects verified against independent expected values; no real money in demo.
- [ ] Product owner and QA approve; CA/CS sign off on applicable legal/financial policies. Optional scope requires commercial and legal approval.
