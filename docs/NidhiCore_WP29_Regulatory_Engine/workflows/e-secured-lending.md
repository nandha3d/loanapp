# WP29-E — Secured lending

## Purpose

Validate exact loan and collateral requests against reviewed statute and stricter policy; preserve sanction vs funding.

Inspect baseline paths: `lending.ts; collateral services; workflowOrchestrator.ts; lending routes` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-E-01 — Borrower and joint-holder eligibility

**Requirement:** `WP29-FR-E-01` · **Legacy group:** N08 · **Candidate citation:** Rule 15(1) · **Impacted modules:** LON MEM SHR

As a Loan checker, I want borrower and joint-holder eligibility to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Verify active member, first-named joint shareholder when applicable and relevant member ownership.

- [ ] `WP29-AC-E-01-01` — Eligible first-named member succeeds with evidence.
- [ ] `WP29-AC-E-01-02` — Nonmember, second-named joint shareholder or unknown ownership is denied.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-02 — Audited deposit-based loan limits

**Requirement:** `WP29-FR-E-02` · **Legacy group:** N08 · **Candidate citation:** Rule 15(2)–(3) · **Impacted modules:** LON GL REG REC

As a Loan checker, I want audited deposit-based loan limits to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Use last audited annual deposit total, reviewed tier boundaries, profit-history reduction and prior default rule; enforce reviewed cumulative exposure and company limits.

- [ ] `WP29-AC-E-02-01` — Audited deposits 1.5 crore, no three-year continuous profit, candidate cap 1 lakh; show calculation.
- [ ] `WP29-AC-E-02-02` — Fresh loan above cap, prior default, unknown audited value or ambiguous exact 2/20/50 crore threshold is denied/held.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-03 — Gold/silver/jewellery collateral

**Requirement:** `WP29-FR-E-03` · **Legacy group:** N09 · **Candidate citation:** Rules 15(4)(a), 20(6)(d) · **Impacted modules:** COL LON PRD

As a Loan checker, I want gold/silver/jewellery collateral to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Validate permitted security, verified custody/appraisal, current eligible value, statutory 80% LTV and 1-year term; company can be stricter.

- [ ] `WP29-AC-E-03-01` — Value 100000 with company 70% limit: 70000 passes; source shows both caps.
- [ ] `WP29-AC-E-03-02` — 70000.01 fails company limit; 80000.01 fails legal ceiling; over 12 months or missing custody denied.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-04 — Property security and portfolio concentration

**Requirement:** `WP29-FR-E-04` · **Legacy group:** N09 · **Candidate citation:** Rule 15(4)(b) · **Impacted modules:** COL LON GL REG

As a Loan checker, I want property security and portfolio concentration to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Validate title/mortgage evidence, 50% individual LTV, seven-year term and applicable 50% portfolio concentration; exact registered-mortgage exception reviewed.

- [ ] `WP29-AC-E-04-01` — Reviewed property 10 lakh, proposed 5 lakh, permitted portfolio share and term pass.
- [ ] `WP29-AC-E-04-02` — Above LTV/tenure/concentration or unproven registered-mortgage exemption fails.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-05 — FD and other legally permitted security

**Requirement:** `WP29-FR-E-05` · **Legacy group:** N09 · **Candidate citation:** Rule 15(4)(c) · **Impacted modules:** COL LON FD

As a Loan checker, I want fD and other legally permitted security to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Validate ownership, pledge/discharge, remaining maturity and lien exclusivity; unsupported permitted security classes stay explicitly unavailable.

- [ ] `WP29-AC-E-05-01` — Active own FD lien with sufficient remaining term is reserved and released once.
- [ ] `WP29-AC-E-05-02` — Expired/encumbered FD, term beyond unexpired period or unsupported security is blocked.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-06 — Loan interest and class equality

**Requirement:** `WP29-FR-E-06` · **Legacy group:** N10 · **Candidate citation:** Rule 16 · **Impacted modules:** LON PRD INT DOC

As a Product checker, I want loan interest and class equality to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Compute highest applicable offered deposit rate plus 7.5 percentage points; enforce reducing-balance method, equal class pricing and displayed rate evidence.

- [ ] `WP29-AC-E-06-01` — Highest deposit 8%, maximum 15.5%; rate at cap with correct class and method passes.
- [ ] `WP29-AC-E-06-02` — 15.51%, flat rate, discriminatory class rate or missing rate source fails.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-E-07 — Execution-time exposure and pricing recheck

**Requirement:** `WP29-FR-E-07` · **Legacy group:** N08,N09,N10 · **Candidate citation:** Rules 15–16 · **Impacted modules:** LON COL GL SEC

As a Authorized executor, I want execution-time exposure and pricing recheck to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Re-evaluate approved immutable request before disbursement using authoritative current facts and canonical domain service; route changed data to new approval.

- [ ] `WP29-AC-E-07-01` — Unchanged request posts exactly one balanced journal and stores final evaluation snapshot.
- [ ] `WP29-AC-E-07-02` — Changed collateral, branch, member, amount, interest or policy invalidates authorization; simultaneous funding cannot overrun limits.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
