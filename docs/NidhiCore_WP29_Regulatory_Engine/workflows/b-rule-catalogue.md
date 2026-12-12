# WP29-B — Clause and version catalogue

## Purpose

Implement immutable clause revisions and precise applicability; maintain N-group compatibility.

Inspect baseline paths: `policy.ts; policyStore.ts; regulatorySourceCatalogue.ts; Prisma` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-B-01 — Clause inventory and traceability

**Requirement:** `WP29-FR-B-01` · **Legacy group:** ALL · **Candidate citation:** Rules 1–25; s.406 · **Impacted modules:** REG AUD

As a Legal reviewer, I want clause inventory and traceability to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Decompose every clause/proviso into separately reviewed requirements with applicability and test links; explicitly mark definitions/manual obligations/excluded functionality.

- [ ] `WP29-AC-B-01-01` — Every in-scope clause has a row, source page and owner; N09 crosswalk includes Rule 15(4) and Rule 20(6)(d).
- [ ] `WP29-AC-B-01-02` — Unmapped clause or wrong legal citation blocks catalogue publication.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-B-02 — Immutable versioned predicates

**Requirement:** `WP29-FR-B-02` · **Legacy group:** ALL · **Candidate citation:** Legal version control · **Impacted modules:** REG PRD AUD PLT

As a Product compliance reviewer, I want immutable versioned predicates to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Store executable handler ID/version, typed parameters, source clauses, effective dates and test manifest with independent approval; no arbitrary executable scripts from UI.

- [ ] `WP29-AC-B-02-01` — Two reviewed versions select different handlers/parameters and reproduce old outcomes from frozen facts.
- [ ] `WP29-AC-B-02-02` — Changing an approved rule, overlapping applicable revisions or unreviewed parameter cannot silently activate.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-B-03 — Separate legal, policy and operational controls

**Requirement:** `WP29-FR-B-03` · **Legacy group:** ALL · **Candidate citation:** Control classification · **Impacted modules:** REG PRD SEC

As a Compliance officer, I want separate legal, policy and operational controls to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Label legal requirements, internal business limits, security controls and manual attestations distinctly; stricter company constraints cannot relax legal ones.

- [ ] `WP29-AC-B-03-01` — Company LTV below legal cap is applied and labelled separately.
- [ ] `WP29-AC-B-03-02` — Attempt to publish company cap above legal maximum is rejected with explanation.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
