# WP29-F — Branches and prudential governance

## Purpose

Implement statutory branch, dividend, NPA, filing and officer obligations; separate manual reviews.

Inspect baseline paths: `branchAuthority.ts; regulatoryGovernanceOps.ts; recovery; reports; accounting` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-F-01 — Branch eligibility

**Requirement:** `WP29-FR-F-01` · **Legacy group:** N11 · **Candidate citation:** Rule 10(1)–(5) · **Impacted modules:** ORG REG DOC

As a Company secretary, I want branch eligibility to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Distinguish registered office from branches; verify three consecutive PAT years, filings, same-state location, district count and RD permission when applicable.

- [ ] `WP29-AC-F-01-01` — Eligible fourth branch has verified RD permission and notice task.
- [ ] `WP29-AC-F-01-02` — Outside-state branch or missing profit/filing/permission evidence cannot activate.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-02 — Branch closure

**Requirement:** `WP29-FR-F-02` · **Legacy group:** N11 · **Candidate citation:** Rule 10(6)–(7); NDH-5 · **Impacted modules:** ORG REG PAY DOC

As a Company secretary, I want branch closure to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Enforce board plan for deposits/loans, NDH-2 approval process, notice and registrar intimation; handle legacy non-branch sites.

- [ ] `WP29-AC-F-02-01` — Reviewed closure schedule with approvals, notices and remaining obligations plan creates auditable milestones.
- [ ] `WP29-AC-F-02-02` — Closing before required approvals/notice or stranding member liabilities is blocked.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-03 — Collections and branch operations

**Requirement:** `WP29-FR-F-03` · **Legacy group:** N11 · **Candidate citation:** Rule 6; company authority policy · **Impacted modules:** PAY TEL ORG SEC REG

As a Branch manager, I want collections and branch operations to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Separate lawful place-of-business and prohibited incentives from internal teller/branch limits; require reviewed field collection scope.

- [ ] `WP29-AC-F-03-01` — Authorized branch teller collection shows independent operational and legal results.
- [ ] `WP29-AC-F-03-02` — Unknown field-collection permission, prohibited incentive or unapproved branch authority is denied.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-04 — Dividend limits

**Requirement:** `WP29-FR-F-04` · **Legacy group:** N12 · **Candidate citation:** Rule 18; Companies Act dividend rules · **Impacted modules:** SHR GL REG

As a Accountant, I want dividend limits to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Calculate fiscal-year cumulative dividend against reviewed basis, company approvals and applicable Act restrictions.

- [ ] `WP29-AC-F-04-01` — Approved distributable amount within 25% annual rate under reviewed basis is calculated.
- [ ] `WP29-AC-F-04-02` — Proposed excess or insufficient distributable profit blocks declaration/payment.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-05 — Mortgage prudential treatment

**Requirement:** `WP29-FR-F-05` · **Legacy group:** N12 · **Candidate citation:** Rule 3(1)(b),(c),(e)–(g); Rule 20(1)–(5) · **Impacted modules:** REC GL INT LON REG

As a Accountant, I want mortgage prudential treatment to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Compute Nidhi-specific delinquency/classification, rescheduling cure condition, income reversal, provisioning and disclosures, including approved court exception.

- [ ] `WP29-AC-F-05-01` — Reviewed standard/substandard/doubtful/loss cases calculate applicable provisions and journal effects.
- [ ] `WP29-AC-F-05-02` — Reschedule cannot reset NPA automatically; exact ambiguous duration or unsupported collateral deduction stays review-required.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-06 — Jewel-loan prudential treatment

**Requirement:** `WP29-FR-F-06` · **Legacy group:** N09,N12 · **Candidate citation:** Rule 20(6)(a)–(d) · **Impacted modules:** REC COL LON GL

As a Recovery officer, I want jewel-loan prudential treatment to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Track due date, three-month recovery/renewal/sale window, cessation of income and required provision; preserve legal recovery safeguards.

- [ ] `WP29-AC-F-06-01` — Outstanding eligible jewel loan past reviewed window triggers provision and income treatment.
- [ ] `WP29-AC-F-06-02` — Unapproved renewal or accrued income after applicable cutoff is rejected; no auto-sale.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-07 — Statutory calendar and workpapers

**Requirement:** `WP29-FR-F-07` · **Legacy group:** N12 · **Candidate citation:** Rules 5, 21, 22, 23A/B; NDH forms · **Impacted modules:** REG RPT DOC GL

As a Company secretary, I want statutory calendar and workpapers to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Resolve NDH-1/2/3/4/5 applicability, forms edition, due dates and actual filing receipts; annual auditor certificate includes non-compliance.

- [ ] `WP29-AC-F-07-01` — NDH-3 half-year task derives 30-day deadline; approved report ties to ledger and actual submission evidence.
- [ ] `WP29-AC-F-07-02` — No submission marked filed from export alone; post-2022 Rule 5 exclusion and legacy dates tested.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-F-08 — Directors, auditors and enforcement

**Requirement:** `WP29-FR-F-08` · **Legacy group:** N12 · **Candidate citation:** Rules 17, 19, 23–25 · **Impacted modules:** ORG REG DOC AUD

As a Company secretary, I want directors, auditors and enforcement to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Track director eligibility/tenure, auditor tenure, official orders and compliance remediation; inventory penalty and legacy provisions, manual professional review.

- [ ] `WP29-AC-F-08-01` — Reviewed director/auditor tenure and order history is available to authorized reviewer.
- [ ] `WP29-AC-F-08-02` — Expired tenure or operative restriction creates review/hold, not a green compliance certificate.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
