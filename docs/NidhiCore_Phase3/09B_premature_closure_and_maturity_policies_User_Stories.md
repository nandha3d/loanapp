# Premature Closure & Maturity Policies — User Stories & Acceptance Criteria

**Phase 3 · P0 · All criteria NOT RUN.** Run using separate scoped Maker and Checker sessions, migrated disposable sandbox, fixed business date and reviewed synthetic evidence. Preserve source records. For each denied mutation assert no protected data or journal changed. Record actual outputs, build, tester, reviewer, evidence and defects in the register.

### P3-09B-US01 — Create scoped closure policy

**As a** Finance Maker, **I want to** create scoped closure policy, **so that** FD and RD can use reviewed terms.

**P3-09B-AC01A — Positive**

- Given: an authorized Finance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Save FD draft and separate RD draft with source references.
- Then: Distinct revisions and product scope; no active change.

**P3-09B-AC01B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Choose closure lock-in below applicable statutory restriction.
- Then: Reject publication; show clause and field.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US02 — Validate exact month boundaries

**As a** Compliance officer, **I want to** validate exact month boundaries, **so that** ordinary early repayment follows the applicable rule.

**P3-09B-AC02A — Positive**

- Given: an authorized Compliance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Test opening 31 January and exact 3/6-month boundaries under reviewed calendar fixture.
- Then: Expected result at before/on/after boundaries matches signed vectors.

**P3-09B-AC02B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Treat all months as 30 days or allow positive interest in prohibited window.
- Then: Test fails; invalid policy held.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US03 — Configure elapsed-period rate lookup

**As a** Finance Maker, **I want to** configure elapsed-period rate lookup, **so that** penalty uses correct rate basis.

**P3-09B-AC03A — Positive**

- Given: an authorized Finance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Fixture elapsed-period ordinary rate 8%, reviewed reduction 2 points.
- Then: Quote uses 6% for that scenario, not arbitrary 2% of rate.

**P3-09B-AC03B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: No applicable elapsed-rate band or overlapping bands.
- Then: Hold quote; no guessed rate.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US04 — Reconcile prior periodic interest

**As a** Finance officer, **I want to** reconcile prior periodic interest, **so that** early payout does not overpay interest.

**P3-09B-AC04A — Positive**

- Given: an authorized Finance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use monthly payout contract and earlier paid interest greater than revised earned interest.
- Then: Show recoverable adjustment and approved treatment separately.

**P3-09B-AC04B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Ignore prior payouts or create negative settlement without authorized process.
- Then: Hold execution; no incorrect net payout.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US05 — Use actual contributions in closure quote

**As a** RD operator, **I want to** use actual contributions in closure quote, **so that** unpaid instalments do not accrue interest.

**P3-09B-AC05A — Positive**

- Given: an authorized RD operator and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Use RD with missed and partial instalments, supported policy.
- Then: Quote uses actual dated receipts and trace.

**P3-09B-AC05B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use scheduled principal instead of received principal.
- Then: Reject mismatch; no inflated refund.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US06 — Review separate eligible death claim

**As a** Checker, **I want to** review separate eligible death claim, **so that** exceptional claims are not generic overrides.

**P3-09B-AC06A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Submit verified synthetic death and claimant entitlement evidence.
- Then: Correct separate rule and review task visible.

**P3-09B-AC06B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use ordinary closure with claimed exception but missing entitlement.
- Then: Hold; no payout or bypass.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US07 — Enforce encumbrance and account holds

**As a** Compliance officer, **I want to** enforce encumbrance and account holds, **so that** pledged deposit cannot be improperly paid.

**P3-09B-AC07A — Positive**

- Given: an authorized Compliance officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Clear eligible lien through authorized workflow and refresh quote.
- Then: Closure permitted only when all checks pass.

**P3-09B-AC07B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Attempt closure while loan lien or legal hold remains.
- Then: Blocked with exact linked obligation.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US08 — Approve immutable policy and comparison

**As a** Checker, **I want to** approve immutable policy and comparison, **so that** new versions do not rewrite existing contracts.

**P3-09B-AC08A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve new effective closure revision and create new scheme reference.
- Then: New contracts use correct version; old snapshot retained.

**P3-09B-AC08B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Edit old approved rate or closure terms directly.
- Then: Rejected; history intact.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US09 — Settle maturity or premature quote exactly once

**As a** Executor, **I want to** settle maturity or premature quote exactly once, **so that** payment and liabilities stay consistent.

**P3-09B-AC09A — Positive**

- Given: an authorized Executor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve valid quote, confirm matched payout, close account.
- Then: Principal/interest/tax and journal reconciled; receipt generated.

**P3-09B-AC09B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Replay or change date/receipt after quote.
- Then: Idempotent or stale quote rejected; no duplicate payment.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09B-US10 — Renew through a new contract

**As a** Member service officer, **I want to** renew through a new contract, **so that** member sees both historic and renewed deposits.

**P3-09B-AC10A — Positive**

- Given: an authorized Member service officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Mature FD and separately authorize approved renewal terms.
- Then: Original closes; linked new contract and correct settlement.

**P3-09B-AC10B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Auto-renew into expired product or without valid consent.
- Then: Hold new opening; original obligation retained.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

