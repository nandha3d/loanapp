# 00. Shared setup, security and handoff — User stories & acceptance criteria

**PRD:** [00_Phase2_Master_PRD.md](00_Phase2_Master_PRD.md) · **Priority:** P0 · **Status:** NOT RUN

Each story has a positive and a negative/boundary criterion. Use independent authorized sessions, migrated disposable sandbox and actual persisted data. Record actual output, tester/reviewer, build, business date, evidence and defects. For rejected writes assert protected records and journals unchanged. Where prerequisite is unavailable, record BLOCKED rather than forcing a pass.

### P2-X-US01 — See a single operational setup workspace

**As a** Setup administrator, **I want to** see a single operational setup workspace, **so that** I can resolve missing prerequisites without hunting across modules.

**Priority:** P0 · **Status:** NOT RUN

**P2-X-AC01A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Open Phase 2 with an approved legal identity, missing bank mapping and draft share terms; follow each permitted action and return.
- **Then:** Cards show company/branch scope, current record, evaluation status, owner and next action; saved context and progress persist.

**P2-X-AC01B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Sign in as a viewer and attempt a setup mutation through the URL/API.
- **Then:** Read-only view is shown; server denies mutation and records no approval.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-X-US02 — Use a single revision-based approval process

**As a** Maker and Checker, **I want to** use a single revision-based approval process, **so that** we can review exactly what was submitted.

**Priority:** P0 · **Status:** NOT RUN

**P2-X-AC02A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Submit a branch or share policy revision twice, review from a separate authorized account, and refresh both sessions.
- **Then:** Exactly one actionable task; immutable submission, distinct reviewer and synchronized effective state.

**P2-X-AC02B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Attempt self-approval, replay an approval or approve after dependencies change.
- **Then:** Self-approval denied, replay returns prior result without new events, stale decision held for reevaluation.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-X-US03 — Distinguish configuration, operation and release readiness

**As a** Compliance officer, **I want to** distinguish configuration, operation and release readiness, **so that** I cannot mistake sandbox setup for statutory permission.

**Priority:** P0 · **Status:** NOT RUN

**P2-X-AC03A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Evaluate a new company with only its registered office and valid Phase 1 identity but unresolved branch-expansion eligibility.
- **Then:** Head-office readiness evaluated separately; optional expansion marked unavailable with reason; production NO-GO retained.

**P2-X-AC03B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Try to open a deposit using synthetic approvals or bypass Phase 1 hold through a direct API.
- **Then:** Production execution denied; origination hold enforced; authorized servicing separately evaluated.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-X-US04 — Preserve existing financial and staff history

**As a** Migration engineer, **I want to** preserve existing financial and staff history, **so that** the upgrade does not destroy working sandbox data.

**Priority:** P0 · **Status:** NOT RUN

**P2-X-AC04A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Migrate a copy of the existing sandbox; compare member, 15 shares, CERT-1, balances, actor history and source references before/after.
- **Then:** Canonical IDs, financial totals and valid approvals preserved; gaps marked imported/unverified; migration repeatable.

**P2-X-AC04B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Run migration again with incomplete historical actor attribution and duplicate legacy tasks.
- **Then:** No duplicate data or guessed actor; unresolved lineage reported; only demonstrably superseded tasks excluded from action queue.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-X-US05 — Trace and verify Phase 2 completion

**As an** Auditor / QA lead, **I want to** trace and verify Phase 2 completion, **so that** the next phase receives reliable evidence.

**Priority:** P0 · **Status:** NOT RUN

**P2-X-AC05A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Execute section checks using distinct sessions; export readiness, actor/evidence trace and acceptance results for build.
- **Then:** Every PASS has actual result, environment, build, tester and evidence; crosswalk retained.

**P2-X-AC05B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Mark a test PASS with no evidence or attempt cross-tenant export.
- **Then:** Release gate remains open; unauthorized export denied; no sensitive data leaked.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.
