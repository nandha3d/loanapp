# Withholding Tax Policy — User Stories & Acceptance Criteria

**Phase 3 · P0 · All criteria NOT RUN.** Run using separate scoped Maker and Checker sessions, migrated disposable sandbox, fixed business date and reviewed synthetic evidence. Preserve source records. For each denied mutation assert no protected data or journal changed. Record actual outputs, build, tester, reviewer, evidence and defects in the register.

### P3-09A-US01 — Configure legal regime and table-item references

**As a** Finance Maker, **I want to** configure legal regime and table-item references, **so that** tax policy uses correct law.

**P3-09A-AC01A — Positive**

- Given: an authorized Finance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Create separate pre-April-2026 and post-April-2026 rule versions with verified evidence.
- Then: Both are searchable; exact references resolved by trigger date.

**P3-09A-AC01B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use old 194A reference for a new-law event without approved mapping.
- Then: Hold or validation error; no tax posting.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US02 — Classify payee and PAN status

**As a** Finance officer, **I want to** classify payee and PAN status, **so that** the correct reviewed rule applies.

**P3-09A-AC02A — Positive**

- Given: an authorized Finance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Select valid resident classification and verified PAN fixture.
- Then: Matching rule and rationale shown.

**P3-09A-AC02B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use unsupported nonresident class or unverified PAN without configured applicable rule.
- Then: Unresolved, payout held for review; no zero default.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US03 — Configure threshold and taxable base semantics

**As a** Maker, **I want to** configure threshold and taxable base semantics, **so that** crossing threshold follows reviewed rule.

**P3-09A-AC03A — Positive**

- Given: an authorized Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use fixture specifying full-base deduction on threshold crossing.
- Then: Simulator computes cumulative obligation minus prior deductions.

**P3-09A-AC03B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Change threshold behavior without approval or omit mode.
- Then: Cannot publish ambiguous policy.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US04 — Aggregate interest across member accounts and branches

**As a** Accountant, **I want to** aggregate interest across member accounts and branches, **so that** splitting accounts does not bypass thresholds.

**P3-09A-AC04A — Positive**

- Given: an authorized Accountant and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Credit same payee at two branches in same tax year.
- Then: Aggregate once at company/payee scope with trace.

**P3-09A-AC04B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Attempt separate per-branch threshold or duplicate credit event.
- Then: Reject unsupported aggregation or deduplicate event.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US05 — Validate declarations and reduced deduction certificates

**As a** Compliance officer, **I want to** validate declarations and reduced deduction certificates, **so that** only eligible exemptions are applied.

**P3-09A-AC05A — Positive**

- Given: an authorized Compliance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use verified in-scope unexpired synthetic certificate with approved amount limit.
- Then: Correct reviewed treatment and remaining allowance.

**P3-09A-AC05B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use expired or another payee certificate.
- Then: No exemption; resolve applicable default or hold.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US06 — Approve an independently reviewed tax revision

**As a** Checker, **I want to** approve an independently reviewed tax revision, **so that** tax rates cannot be changed by ordinary staff.

**P3-09A-AC06A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve exact submitted matrix with CA evidence.
- Then: Scheduled/effective version, audit and reviewer visible.

**P3-09A-AC06B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Self-approve or approve overlapping ambiguous classification.
- Then: Denied with no active-rule change.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US07 — Handle credit/payment transition across April 2026

**As a** Finance officer, **I want to** handle credit/payment transition across April 2026, **so that** old obligations retain their regime.

**P3-09A-AC07A — Positive**

- Given: an authorized Finance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Credit interest 31 March 2026 and pay 2 April 2026; separate credit 1 April.
- Then: First retains old regime; second uses new regime.

**P3-09A-AC07B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Apply payment-date-only tax and deduct first twice.
- Then: Reject or resolve existing event; no duplicate payable.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US08 — Post gross, deduction and net safely

**As a** Executor, **I want to** post gross, deduction and net safely, **so that** payout and liability reconcile.

**P3-09A-AC08A — Positive**

- Given: an authorized Executor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use gross 10000, tax 1000, net 9000 fixture.
- Then: Balanced journal and exact event links.

**P3-09A-AC08B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Retry or supply different payment amount.
- Then: Idempotent result or reject; no duplicate tax or payout.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US09 — Reconcile tax remittance and reporting

**As a** Accountant, **I want to** reconcile tax remittance and reporting, **so that** liabilities can be traced to evidence.

**P3-09A-AC09A — Positive**

- Given: an authorized Accountant and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Record authorized synthetic remittance against outstanding tax and produce scoped export.
- Then: Payable reduced once; reporting regime retained.

**P3-09A-AC09B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Remit beyond payable or reuse challan allocation.
- Then: Hold with reason; no double use.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US10 — Correct tax errors through controlled adjustments

**As a** Finance Checker, **I want to** correct tax errors through controlled adjustments, **so that** historic postings remain auditable.

**P3-09A-AC10A — Positive**

- Given: an authorized Finance Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Submit reviewed adjustment for wrong deduction linked to original event.
- Then: New balanced correction and revised reporting trail.

**P3-09A-AC10B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Overwrite prior event or fabricate remittance.
- Then: Denied; original history retained.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09A-US11 — Separate synthetic and actual withholding readiness

**As a** Administrator, **I want to** separate synthetic and actual withholding readiness, **so that** training never implies statutory approval.

**P3-09A-AC11A — Positive**

- Given: an authorized Administrator and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Enable explicit synthetic no-withholding fixture and inspect readiness.
- Then: Sandbox-only label and production hold; tax/closure/disclosures separately shown.

**P3-09A-AC11B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use approved irrelevant tax policy to unlock every scheme.
- Then: Readiness remains unresolved for uncovered classes/products.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

