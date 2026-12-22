# Company Deposit Policy & Limits — User Stories & Acceptance Criteria

**Phase 3 · P0 · All criteria NOT RUN.** Run using separate scoped Maker and Checker sessions, migrated disposable sandbox, fixed business date and reviewed synthetic evidence. Preserve source records. For each denied mutation assert no protected data or journal changed. Record actual outputs, build, tester, reviewer, evidence and defects in the register.

### P3-08-US01 — Inspect statutory inputs

**As a** Finance Maker, **I want to** inspect statutory inputs, **so that** I can see why configuration is blocked.

**P3-08-AC01A — Positive**

- Given: an authorized Finance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Load approved NOF, source bundle and external ceiling for the selected company/date.
- Then: Show exact version, dates, source and calculated cap.

**P3-08-AC01B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Remove or expire the rate source.
- Then: Show unresolved and block publication; drafts remain possible.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US02 — Save a versioned deposit policy draft

**As a** Maker, **I want to** save a versioned deposit policy draft, **so that** I can resume without exposing unapproved limits.

**P3-08-AC02A — Positive**

- Given: an authorized Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Enter FD/RD bounds and INR cap, save and reopen.
- Then: Same revision and values; no active-limit change.

**P3-08-AC02B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Submit blank cap or malformed decimal 8%%.
- Then: Field error; no submitted revision.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US03 — Enforce product-specific tenure boundaries

**As a** Compliance officer, **I want to** enforce product-specific tenure boundaries, **so that** schemes remain inside applicable rules.

**P3-08-AC03A — Positive**

- Given: an authorized Compliance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use ordinary fixture FD 6–60 and RD 12–60 with narrower internal limits.
- Then: Valid bounds accepted with clause references.

**P3-08-AC03B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Try FD 5 months or RD 11 months without approved exception.
- Then: Reject publication with exact rule reason.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US04 — Compare external and internal rate ceilings

**As a** Finance Maker, **I want to** compare external and internal rate ceilings, **so that** company can set stricter commercial limits.

**P3-08-AC04A — Positive**

- Given: an authorized Finance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Fixture verified external 12.5% and internal 11%; simulate product 10.25%.
- Then: Pass rate condition with both ceilings shown.

**P3-08-AC04B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Propose 13% or publish 11.01% under 11% internal.
- Then: Reject, no effective version change.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US05 — Calculate company-wide headroom

**As a** Finance officer, **I want to** calculate company-wide headroom, **so that** multiple branches cannot overaccept deposits.

**P3-08-AC05A — Positive**

- Given: an authorized Finance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use NOF 45 lakh, cap 8 crore, liability 4.5 crore and pending 0.5 crore.
- Then: Headroom 3 crore with components and as-of date.

**P3-08-AC05B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Duplicate reservation already included in exposure.
- Then: Count once or hold reconciliation; no inflated capacity.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US06 — Apply optional branch sublimits

**As a** Branch manager, **I want to** apply optional branch sublimits, **so that** branch authority is not extra statutory capacity.

**P3-08-AC06A — Positive**

- Given: an authorized Branch manager and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Company headroom 1 lakh; branch headroom 80k; request 60k.
- Then: Both checks pass and reserve 60k once.

**P3-08-AC06B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Try 90k at that branch or 50k from another branch after reservation.
- Then: Block relevant cap; no oversubscription.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US07 — Review exact immutable policy revision

**As a** Checker, **I want to** review exact immutable policy revision, **so that** I independently approve reviewed terms.

**P3-08-AC07A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve submitted revision with evidence and valid scoped authority.
- Then: Reviewer and payload bound; future dates stay scheduled.

**P3-08-AC07B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Maker self-approves or changes payload after submission.
- Then: Denied; no policy publication.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US08 — Resolve future and historical versions

**As a** Maker, **I want to** resolve future and historical versions, **so that** new products use correct effective terms.

**P3-08-AC08A — Positive**

- Given: an authorized Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve future revision and advance business date through boundary.
- Then: Old revision until cutover, new revision after; historical query unchanged.

**P3-08-AC08B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Create overlapping incompatible effective revisions.
- Then: Reject overlap or require explicit approved supersession.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US09 — Identify products affected by revised limits

**As a** Product administrator, **I want to** identify products affected by revised limits, **so that** existing contracts are protected.

**P3-08-AC09A — Positive**

- Given: an authorized Product administrator and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Lower internal ceiling and review impacted products.
- Then: New applications evaluated; existing contracts unchanged.

**P3-08-AC09B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Try auto-repricing existing FD or reopening stale quote.
- Then: No historic edit; quote requires revalidation.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US10 — Recheck capacity atomically

**As a** Financial executor, **I want to** recheck capacity atomically, **so that** concurrent funding cannot breach the cap.

**P3-08-AC10A — Positive**

- Given: an authorized Financial executor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Two 70k requests compete for 100k headroom.
- Then: At most one accepted; remainder and journal consistent.

**P3-08-AC10B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Replay funded request or retry timed-out settlement.
- Then: Same result returned; no duplicate liability or reservation.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-08-US11 — Reconcile readiness and policy history

**As a** Auditor, **I want to** reconcile readiness and policy history, **so that** a green row has actual evidence.

**P3-08-AC11A — Positive**

- Given: an authorized Auditor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: View active approved limits, effective policy and reserve evaluation.
- Then: Separate statuses and linked sources shown.

**P3-08-AC11B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Approved record exists but reserve insufficient or rule stale.
- Then: No full operational-ready result; corrective route shown.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

