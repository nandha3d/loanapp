# WP29-C — Company applicability

## Purpose

Map incorporation/declaration cohorts and legal operating states before enabling new regulated business.

Inspect baseline paths: `company routes; customer governance; company operating status; branch authority` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-C-01 — Company cohort and declaration

**Requirement:** `WP29-FR-C-01` · **Legacy group:** N01 · **Candidate citation:** Rules 2, 3A, 3B, 23A, 23B · **Impacted modules:** ORG REG

As a Company secretary, I want company cohort and declaration to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Resolve incorporation, predecessor law, Gazette declaration, NDH-4 status and restrictions by date; review deemed approval and transitional cases explicitly.

- [ ] `WP29-AC-C-01-01` — Post-2022 declared fictional entity with reviewed commencement evidence selects the correct cohort.
- [ ] `WP29-AC-C-01-02` — Pending/rejected/missing declaration or ambiguous legacy eligibility blocks new regulated business; no claim from elapsed timer alone.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-C-02 — New entity onboarding

**Requirement:** `WP29-FR-C-02` · **Legacy group:** N01 · **Candidate citation:** Rule 3B(1)–(7); s.10A · **Impacted modules:** ORG REG SEC DOC

As a Company secretary, I want new entity onboarding to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Record applicable filing deadline, eligibility, fit-and-proper review, decision evidence and commencement filings; no operational activation by admin toggle.

- [ ] `WP29-AC-C-02-01` — Reviewed synthetic incorporation dossier shows deadline, eligibility and traceable approval; explicit simulated activation.
- [ ] `WP29-AC-C-02-02` — Incomplete fit-and-proper or missing commencement evidence cannot activate actual business.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-C-03 — Company identity and capital

**Requirement:** `WP29-FR-C-03` · **Legacy group:** N01 · **Candidate citation:** Rule 4(1)–(5); 2024 amendment · **Impacted modules:** ORG SHR REG

As a Company secretary, I want company identity and capital to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Check legal form, capital, objects, preference-share restrictions and declaration-dependent naming; retain historical legal names.

- [ ] `WP29-AC-C-03-01` — A reviewed company with correct current status and supported legal name passes the applicable checks.
- [ ] `WP29-AC-C-03-02` — Unqualified Nidhi naming, insufficient paid-up capital or prohibited share issuance fails.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-C-04 — Operating restrictions and obligations

**Requirement:** `WP29-FR-C-04` · **Legacy group:** N01 · **Candidate citation:** Rules 3A/23A; Rule 6 · **Impacted modules:** ORG REG FD RD LON PAY REC

As a Compliance officer, I want operating restrictions and obligations to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Separate new-business restriction from approved servicing/recovery of existing obligations; use command-specific reviewed disposition.

- [ ] `WP29-AC-C-04-01` — Suspended synthetic company may perform a separately reviewed lawful repayment with audit trail.
- [ ] `WP29-AC-C-04-02` — Same suspension blocks a new deposit/loan; arbitrary override or renew-as-servicing is denied.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-C-05 — Prohibited activities

**Requirement:** `WP29-FR-C-05` · **Legacy group:** N01 · **Candidate citation:** Rule 6(a)–(l) · **Impacted modules:** ORG REG PRD DOC PAY

As a Compliance officer, I want prohibited activities to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Maintain negative command inventory for all prohibitions and narrowly reviewed exceptions; unsupported services unavailable.

- [ ] `WP29-AC-C-05-01` — Private member-only communication is separately assessed for the statutory exception.
- [ ] `WP29-AC-C-05-02` — Public deposit solicitation, nonmember business, repledge or commission cannot be enabled via UI/API/import.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
