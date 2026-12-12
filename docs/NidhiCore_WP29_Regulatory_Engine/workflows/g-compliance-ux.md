# WP29-G — Compliance UX

## Purpose

Implement business-readable source, policy, comparison and transaction evidence screens.

Inspect baseline paths: `CustomerComplianceClient.tsx; CustomerGovernanceOpsPanel.tsx; customerGovernance.ts; i18n` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-G-01 — Regulatory library UI

**Requirement:** `WP29-FR-G-01` · **Legacy group:** ALL · **Candidate citation:** Presentation · **Impacted modules:** REG DOC RPT

As a Compliance officer, I want regulatory library UI to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Show document editions, effective date, official citation, source health, professional review, archived viewer and search.

- [ ] `WP29-AC-G-01-01` — Select a source and open exact Gazette page and current applicability.
- [ ] `WP29-AC-G-01-02` — Broken URL displays archive/verified fallback or unavailable; no placeholder presented as official.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-G-02 — Company policy comparison UI

**Requirement:** `WP29-FR-G-02` · **Legacy group:** ALL · **Candidate citation:** Version comparison · **Impacted modules:** REG PRD ORG

As a Compliance checker, I want company policy comparison UI to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Compare applicable statutory revisions, company parameters and products by effective date; show unchanged vs modified clauses and why.

- [ ] `WP29-AC-G-02-01` — Reviewed historical and current version diff shows changed Rule 4/9 or Rule 18 semantics.
- [ ] `WP29-AC-G-02-02` — Changing only regime label does not fabricate different law or a difference in validation.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-G-03 — Transaction-specific results UI

**Requirement:** `WP29-FR-G-03` · **Legacy group:** ALL · **Candidate citation:** Evaluation evidence · **Impacted modules:** REG SEC RPT AUD

As a Checker, I want transaction-specific results UI to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Show evaluated applicable leaf rules, observed values, expected bounds, formula, provenance, review and linked financial event; show untested as unknown.

- [ ] `WP29-AC-G-03-01` — Approve deposit limits displays only applicable current checks and expands non-applicable items separately.
- [ ] `WP29-AC-G-03-02` — Legacy all-PASS map or missing leaf outcome cannot show blanket legal compliance; overall ALLOW never fabricates PASS.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-G-04 — Business-first decision presentation

**Requirement:** `WP29-FR-G-04` · **Legacy group:** ALL · **Candidate citation:** Embedded workflow · **Impacted modules:** MEM FD RD LON SEC REG

As a Maker, I want business-first decision presentation to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Keep WP28 simple forms and unified approval workflow; use human-readable titles and expandable advanced audit fields.

- [ ] `WP29-AC-G-04-01` — Member/FD/loan submission and checker review require no technical ID/hash/rule-code entry.
- [ ] `WP29-AC-G-04-02` — Failed check gives corrective path; caller cannot choose PASS or bypass review by direct API.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-G-05 — Policy lifecycle and approval UI

**Requirement:** `WP29-FR-G-05` · **Legacy group:** ALL · **Candidate citation:** Role-based review · **Impacted modules:** SEC REG AUD DOC

As a Compliance checker, I want policy lifecycle and approval UI to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Review source, clauses, applicability, evidence and proposed changes before approve/return/reject; keep professional approval distinct from company checker.

- [ ] `WP29-AC-G-05-01` — Independent checker reviews complete change set, and publication records reviewer scope and evidence.
- [ ] `WP29-AC-G-05-02` — Same maker, revoked grant, missing legal approval or pending source prevents production activation.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
