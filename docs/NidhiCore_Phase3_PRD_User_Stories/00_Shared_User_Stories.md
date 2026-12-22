# Shared readiness, security and migration — User Stories & Acceptance Criteria

**Phase 3 · P0 · All criteria NOT RUN.** Run using separate scoped Maker and Checker sessions, migrated disposable sandbox, fixed business date and reviewed synthetic evidence. Preserve source records. For each denied mutation assert no protected data or journal changed. Record actual outputs, build, tester, reviewer, evidence and defects in the register.

### P3-00-US01 — See actionable Phase 3 readiness

**As a** Setup administrator, **I want to** see actionable Phase 3 readiness, **so that** I can resolve missing prerequisites without guessing.

**P3-00-AC01A — Positive**

- Given: an authorized Setup administrator and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Load company with active limits but missing closure and disclosure policies.
- Then: Independent cards, role, observed/required state, direct authorized action.

**P3-00-AC01B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: One withholding policy exists but no matching closure/disclosure.
- Then: Combined status cannot pass; no false green.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-00-US02 — Review and return exact tasks

**As a** Checker, **I want to** review and return exact tasks, **so that** workflow inbox stays consistent.

**P3-00-AC02A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Submit a policy revision, return, revise, then approve successor.
- Then: Original actor preserved; counts match current tasks; next action correct.

**P3-00-AC02B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Open old request/deep link or self-approve via API.
- Then: Stale action blocked; historical task read-only.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-00-US03 — Enforce company and branch isolation

**As a** Security officer, **I want to** enforce company and branch isolation, **so that** policy and evidence cannot leak or be misused.

**P3-00-AC03A — Positive**

- Given: an authorized Security officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Access company-wide policy with scoped legal-entity permission.
- Then: Permitted fields and audit visible; branch context preserved.

**P3-00-AC03B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use foreign ID, expired grant or direct API mutation.
- Then: 403/appropriate denial, no leaked data or write.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-00-US04 — Migrate legacy policy references non-destructively

**As a** Migration engineer, **I want to** migrate legacy policy references non-destructively, **so that** existing contracts and financial history remain intact.

**P3-00-AC04A — Positive**

- Given: an authorized Migration engineer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Dry-run legacy limits, synthetic tax reference and embedded closure terms.
- Then: Map only unambiguous references; unresolved cases quarantined, report and rollback plan.

**P3-00-AC04B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Re-run migration or conflicting reference.
- Then: Idempotent; no invented approval, no historic mutation.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-00-US05 — Hand off Phase 3 to product schemes

**As a** Product owner, **I want to** hand off Phase 3 to product schemes, **so that** product setup receives exact approved references.

**P3-00-AC05A — Positive**

- Given: an authorized Product owner and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Complete all required policies and run applicable positive/negative fixtures.
- Then: Phase 4 input manifest and readiness per service; production disabled.

**P3-00-AC05B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Missing evidence or pending acceptance tests.
- Then: Record blocked/not run, never claim release GO.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

