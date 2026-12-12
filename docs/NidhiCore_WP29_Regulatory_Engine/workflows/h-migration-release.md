# WP29-H — Migration and release

## Purpose

Repair synthetic provenance with scope guards, verify all gates and preserve sandbox.

Inspect baseline paths: `syntheticFixtureRepair.ts; seed and repair scripts; tests; deployment runbook; CI` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-H-01 — Repair historical provenance safely

**Requirement:** `WP29-FR-H-01` · **Legacy group:** ALL · **Candidate citation:** Synthetic evidence · **Impacted modules:** PLT AUD REG DOC

As a Platform operator, I want repair historical provenance safely to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Explicit isolated tenant, sandbox guard, dry run, backup and append-only annotations; expose effective and historical source metadata in API/UI.

- [ ] `WP29-AC-H-01-01` — Both example.invalid and old MCA paths detected; annotation visible after repair; second apply no-op and historical hash unchanged.
- [ ] `WP29-AC-H-01-02` — Apply without tenant/owner approval, to non-synthetic data or production database fails; no digest claimed as signed document.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-H-02 — Replace all-PASS fixture seeding

**Requirement:** `WP29-FR-H-02` · **Legacy group:** ALL · **Candidate citation:** Synthetic test facts · **Impacted modules:** PLT REG GL

As a QA engineer, I want replace all-PASS fixture seeding to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Seed clearly labelled coherent eligible, blocked, pending, expired and unresolved scenarios through actual evaluators.

- [ ] `WP29-AC-H-02-01` — Seeded decision outcomes match applicable command and facts; reserve-shortfall example fails and displays why.
- [ ] `WP29-AC-H-02-02` — No all-13 PASS default; repeated seed preserves historical transactions and cannot fabricate professional approval.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-H-03 — Canonical shared validation

**Requirement:** `WP29-FR-H-03` · **Legacy group:** ALL · **Candidate citation:** Execution contract · **Impacted modules:** SEC REG GL PLT

As a Backend engineer, I want canonical shared validation to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Use same versioned validators for preview, checker, domain execution and direct API/import; lock and revalidate scope, version, balance and idempotency.

- [ ] `WP29-AC-H-03-01` — Valid approval consumes one matching authorization and posts one event, with balanced ledger.
- [ ] `WP29-AC-H-03-02` — Forged client outcomes, cross-tenant, replay with changed payload or racing caps rejected without posting.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-H-04 — Traceable test and deployment gates

**Requirement:** `WP29-FR-H-04` · **Legacy group:** ALL · **Candidate citation:** Release evidence · **Impacted modules:** REG AUD PLT

As a QA lead, I want traceable test and deployment gates to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Pin exact commits, independent tests, source inventory review and hosted deployment/recovery evidence; retain previous PRD registers.

- [ ] `WP29-AC-H-04-01` — All applicable engineering criteria have assertion evidence and hosted verified revision; independent legal reviews separately recorded.
- [ ] `WP29-AC-H-04-02` — Green CI alone, unreviewed law or skipped production gate does not establish statutory compliance.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
