# WP29-A — Source library

## Purpose

Archive actual Gazette/MCA/India Code/RBI documents; keep retrieval separate from legal approval.

Inspect baseline paths: `regulatorySourceCatalogue.ts; evidence storage; approved document store` (some are service areas rather than exact filenames). Reuse existing code where it satisfies exact acceptance. Read [shared architecture](../05-engine-data-api-contract.md), [source review](../03-official-sources-and-legal-review.md), [UI spec](../07-compliance-ui-ux.md) and [QA gates](../10-qa-and-release-gates.md). All legal citations below are candidate review targets.

## User stories and acceptance criteria

### WP29-US-A-01 — Official document intake

**Requirement:** `WP29-FR-A-01` · **Legacy group:** ALL · **Candidate citation:** Source provenance · **Impacted modules:** REG DOC AUD PLT

As a Product compliance reviewer, I want official document intake to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Acquire exact official PDF/text bytes, identity, pages, notification dates, checksum and retrieval evidence; reject portal-only entries as authoritative documents.

- [ ] `WP29-AC-A-01-01` — Import a verified Gazette artifact; retrieve exact bytes and match SHA-256 and page citation.
- [ ] `WP29-AC-A-01-02` — HTTP 200 HTML error, redirect to login, fake hash or wrong notification cannot be published.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-A-02 — Source completeness and currency

**Requirement:** `WP29-FR-A-02` · **Legacy group:** ALL · **Candidate citation:** Amendment history · **Impacted modules:** REG DOC PLT

As a Product compliance reviewer, I want source completeness and currency to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Inventory all principal rules, amendments, incorporated external instruments and forms; track missing sources and subsequent amendments.

- [ ] `WP29-AC-A-02-01` — Reconcile 2014, 2019, both 2020 leads, 2022, 2023 and 2024 against Gazette indexes and record a dated completeness review.
- [ ] `WP29-AC-A-02-02` — Missing amendment or unpublished draft is explicitly pending; no automatic legal activation.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

### WP29-US-A-03 — Archived document viewer

**Requirement:** `WP29-FR-A-03` · **Legacy group:** ALL · **Candidate citation:** Source access · **Impacted modules:** REG DOC AUD

As a Compliance officer, I want archived document viewer to be supported by reviewed evidence so that the business operation or compliance review is defensible and traceable.

**Implementation:** Serve authorized immutable archives with page anchors, issuer, edition, accessible text and original URL status.

- [ ] `WP29-AC-A-03-01` — Open Rule 14 source from a transaction and verify the same archived bytes on repeat retrieval.
- [ ] `WP29-AC-A-03-02` — Dead origin, corrupt bytes, unsafe URL scheme or unauthorized tenant access fails safely.

**Evidence required:** exact clause/source revision or explicit control class, scope, test case, expected and actual result, tested SHA, CI run and linked artifact. Record pending professional decisions separately.

## Exit conditions

All agreed engineering assertions pass, exact source/applicability gaps remain visible, canonical financial and security regressions pass, and no production execution is enabled. Update requirement register and release report.
