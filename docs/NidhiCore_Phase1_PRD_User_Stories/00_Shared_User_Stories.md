# Phase 1 — Shared integration user stories

Each story has two individually testable acceptance criteria. All criteria are proposed and **NOT RUN**. Use independent staff sessions, a migrated disposable sandbox and evidence from the exact build.

### P1-X-US01 — See a single company setup journey

**As a** Company administrator, **I want to** see a single company setup journey, **so that** I can resolve the next missing item without searching modules.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-X-AC01A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Open proposed Company Setup with incomplete 01–04; follow each role-authorized action and return. Then: Each card shows actual state, next owner, direct action and current as-of date; context preserved.
- **P1-X-AC01B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Unauthorized actor gets read-only explanation, not a privileged action.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-X-US02 — Use the same approval lifecycle throughout setup

**As a** Maker / Checker, **I want to** use the same approval lifecycle throughout setup, **so that** I avoid duplicated tasks and inconsistent statuses.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-X-AC02A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Submit one revision, approve or return in separate sessions; refresh both workspaces. Then: Exactly one review task, synchronized statuses and separate attribution.
- **P1-X-AC02B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Retry, double-click or stale revision never duplicates approval or overwrites history.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-X-US03 — See readiness derived from evaluated facts

**As a** Compliance officer, **I want to** see readiness derived from evaluated facts, **so that** an approved record is not mistaken for compliance.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-X-AC03A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Approve supported financial input with a reserve shortfall; refresh readiness and deposit module. Then: Input approved, reserve shortfall, Phase 1 not complete; both views agree.
- **P1-X-AC03B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Force client-side active state or call affected command directly; server gate remains authoritative.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-X-US04 — Preserve existing tenant and member records

**As a** Migration engineer, **I want to** preserve existing tenant and member records, **so that** upgrade does not destroy prior work.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-X-AC04A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Rehearse additive migration on copy of existing sandbox with member, nominee and 15 shares. Then: IDs, share certificate, ledger totals, original actors and history unchanged; incomplete legacy setup annotated.
- **P1-X-AC04B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Missing evidence is not auto-approved; failed migration/rollback does not alter protected records.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

### P1-X-US05 — Separate configuration readiness from production authorization

**As a** Release owner, **I want to** separate configuration readiness from production authorization, **so that** client demos cannot execute live money movements.

**Priority:** P0 · **Status:** Planned acceptance / NOT RUN

- **P1-X-AC05A — Positive:** Given an authorized actor and required sandbox prerequisites, when: Complete coherent synthetic 01–04 and review readiness; inspect production guard and logs. Then: Phase 1 synthetic setup may pass; phase 2–5 requirements and production gate remain separate.
- **P1-X-AC05B — Negative / boundary:** Given the relevant protected record or invalid input, when exercising this case: Synthetic approval or client request cannot switch production execution on.

**Verification:** Capture the rendered result, corresponding API outcome and persisted state or audit record. For rejected writes, compare before/after protected records. Record evidence against both IDs independently.

