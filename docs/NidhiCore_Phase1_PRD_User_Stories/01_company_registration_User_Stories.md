# 01. Company registration & legal information — User stories & acceptance criteria

**PRD:** [01_company_registration_PRD.md](01_company_registration_PRD.md) · **Priority:** P0

Each story has two individually testable acceptance criteria. All criteria are proposed and **NOT RUN**. Use independent staff sessions, a migrated disposable sandbox and evidence from the exact build.

### P1-01-US01 — Start or resume a legal setup case

**As a** Company administrator, **I want to** start or resume a legal setup case, **so that** the company identity is captured once.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC01A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Open overview for newly provisioned tenant; click start and save a partial draft. Then: Draft survives reload and sign-in; approved profile unchanged.
- **P1-01-AC01B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Open another tenant’s case by URL or ID; deny without disclosing data.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US02 — Capture validated incorporation details

**As a** Maker, **I want to** capture validated incorporation details, **so that** the entity matches its registration.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC02A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Enter matching name, identifier, date and certificate; submit identity. Then: Submitted revision contains normalized unique identifier and source references.
- **P1-01-AC02B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Duplicate identifier or future incorporation date fails; no duplicate record.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US03 — Manage office and support information

**As a** Maker, **I want to** manage office and support information, **so that** statutory and operational contacts stay accurate.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC03A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Save registered address, state, district, PIN, fiscal year, timezone and contact. Then: Reload returns same values; approved revision records source.
- **P1-01-AC03B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Invalid timezone, email or incomplete required address cannot submit.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US04 — Record directors and legal authority documents

**As a** Company secretary, **I want to** record directors and legal authority documents, **so that** reviewers can establish who may act.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC04A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Link valid documents and signatory references to revision. Then: Evidence list shows purpose, version and authorized preview.
- **P1-01-AC04B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing required evidence prevents submission or creates explicit unresolved hold.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US05 — Review a legal identity independently

**As a** Checker, **I want to** review a legal identity independently, **so that** incorrect profiles cannot be activated.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC05A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Open pending review, inspect diff, add notes and approve. Then: Reviewer and exact approved payload recorded; status updated after commit.
- **P1-01-AC05B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Maker self-approval or modified submitted revision denied.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US06 — Correct a returned or existing approved profile

**As a** Maker, **I want to** correct a returned or existing approved profile, **so that** historical legal records remain traceable.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC06A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Return with reason; revise and resubmit; later change address. Then: New revision and reason retained; old approved snapshot readable.
- **P1-01-AC06B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Attempt direct edit of approved snapshot or stale revision denied.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US07 — Request operating status separately

**As a** Authorized governance officer, **I want to** request operating status separately, **so that** incorporation cannot unlock finance.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC07A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Request activation while applicable legal gates unresolved; review after resolved. Then: Unresolved activation blocked; valid status change needs distinct independent review.
- **P1-01-AC07B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Suspended/servicing-only company cannot originate new FD or loan through API.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-01-US08 — Inspect identity history and tenant scope

**As a** Auditor, **I want to** inspect identity history and tenant scope, **so that** I can prove which company was reviewed.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-01-AC08A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Export or inspect identity revision and approvals; compare to certificate. Then: Audit shows legal entity, maker, reviewer, dates and evidence provenance.
- **P1-01-AC08B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Unauthorized or cross-tenant evidence/export request denied.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

