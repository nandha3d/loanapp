# 02. Statutory applicability & regulatory policy — User stories & acceptance criteria

**PRD:** [02_statutory_applicability_PRD.md](02_statutory_applicability_PRD.md) · **Priority:** P0

Each story has two individually testable acceptance criteria. All criteria are proposed and **NOT RUN**. Use independent staff sessions, a migrated disposable sandbox and evidence from the exact build.

### P1-02-US01 — Inspect official and archived sources

**As a** Legal reviewer, **I want to** inspect official and archived sources, **so that** the correct legal text can be reviewed.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC01A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Open library, choose instrument and clause, view verified archived copy. Then: Source has effective dates, locator and integrity result.
- **P1-02-AC01B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Placeholder URL or modified archive cannot be used as authoritative evidence.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US02 — Derive applicability from company identity

**As a** Maker, **I want to** derive applicability from company identity, **so that** the right incorporation cohort is evaluated.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC02A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Link approved entity and capture incorporation/declaration references. Then: Cohort explanation and missing conditional inputs shown.
- **P1-02-AC02B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Unknown declaration or mismatched entity is unresolved, not approved.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US03 — Record evidence for legal condition flags

**As a** Company secretary, **I want to** record evidence for legal condition flags, **so that** the UI does not invent legal eligibility.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC03A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Set applicable commencement, fit-and-proper and profit conditions with evidence. Then: Exact yes/no/unknown and evidence retained.
- **P1-02-AC03B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Blank evidence or hardcoded true cannot satisfy a mandatory legal condition.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US04 — Record the external rate source

**As a** Finance reviewer, **I want to** record the external rate source, **so that** future policies use the correct effective ceiling.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC04A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Enter reviewed dated ceiling with source and submit. Then: Current policy references approved source and rate with unit.
- **P1-02-AC04B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Expired or missing rate source blocks relevant deposit policy checks.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US05 — Propose a versioned company policy

**As a** Maker, **I want to** propose a versioned company policy, **so that** rules are traceable to statutory clauses.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC05A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Select approved source bundle, entity, dates and submit version. Then: Draft becomes pending with exact clause mapping and diff.
- **P1-02-AC05B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Overlapping applicable window or invalid source prevents activation.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US06 — Review applicability and policy

**As a** Independent Checker, **I want to** review applicability and policy, **so that** no maker can authorize own submission.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC06A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Inspect evidence and approve supported revision with notes. Then: Independent actor, reviewed snapshot and approval state persisted.
- **P1-02-AC06B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Self-approval or approval of stale/mutated payload rejected.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US07 — Inspect command-specific decisions

**As a** Compliance officer, **I want to** inspect command-specific decisions, **so that** I understand why an operation was allowed or blocked.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC07A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Run synthetic membership and FD previews and compare outcomes. Then: Applicable clauses differ; source, observed/required values and N/A rationale shown.
- **P1-02-AC07B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing mandatory evidence never appears as Pass.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US08 — Manage future and expired versions

**As a** Legal reviewer, **I want to** manage future and expired versions, **so that** historical decisions remain reproducible.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC08A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Approve future policy; inspect current and historical evaluation. Then: Current date selects current version; old decisions retain original version.
- **P1-02-AC08B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Expired/future-only policy cannot authorize current origination.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-02-US09 — Separate synthetic from professional review

**As a** Release owner, **I want to** separate synthetic from professional review, **so that** sandbox approval never authorizes production.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-02-AC09A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Review simulation fixture and professional approval metadata. Then: Sandbox status visibly distinct; production gate remains disabled.
- **P1-02-AC09B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Copy synthetic declaration/sign-off into production context; deny.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

