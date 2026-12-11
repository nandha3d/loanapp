# PRD-INT: Interest, schedules & tax calculations

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Deliver deterministic, testable financial calculations with approved rounding and effective dates.

## 2. Users and scope
**Primary users:** Finance manager, accountant, QA engineer.
**Dependencies:** PRD, REG, GL (module IDs; shared contracts may be developed in parallel).
**Workflow:** Approve formula → quote → generate schedule → accrue → settle → reconcile.
**Data entities:** CalculationPolicy; RateVersion; ScheduleLine; AccrualEvent; TaxRule; CalculationTrace.
**Proposed screens:** Formula settings; quote preview; batch preview; calculation trace; exception queue.

## 3. Business rules and boundaries
Calculation results depend on contract and policy version, value date and rounding. Tax thresholds and interest ceiling reference dates must be versioned.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-INT-001 | FD/RD calculation | P0 | [US-INT-001](#us-int-001) |
| FR-INT-002 | Reducing-balance loan | P0 | [US-INT-002](#us-int-002) |
| FR-INT-003 | Daily and periodic jobs | P0 | [US-INT-003](#us-int-003) |
| FR-INT-004 | Tax withholding | P0 | [US-INT-004](#us-int-004) |
| FR-INT-005 | Calculation trace | P0 | [US-INT-005](#us-int-005) |
| FR-INT-006 | Backdated correction | P0 | [US-INT-006](#us-int-006) |

### US-INT-001
**FD/RD calculation** | FR-INT-001 | P0

As a finance manager, I want to define approved interest methods, so that I can produce correct maturity.

**Acceptance criteria**

- [ ] **AC-INT-001-01:** Formula includes rate basis, compounding, actual dates and rounding; worked examples signed by CA.
- [ ] **AC-INT-001-02:** Leap year, irregular month and premature closure cases match reference expected values.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-INT-002
**Reducing-balance loan** | FR-INT-002 | P0

As a loan officer, I want to generate reducing-balance schedule, so that I can explain repayments.

**Acceptance criteria**

- [ ] **AC-INT-002-01:** Principal decreases according to approved allocation; sum of scheduled principal equals financed principal.
- [ ] **AC-INT-002-02:** Last instalment adjusts rounding; reschedule only under approved policy with version history.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-INT-003
**Daily and periodic jobs** | FR-INT-003 | P0

As a accountant, I want to run accrual jobs reliably, so that I can recognise interest on time.

**Acceptance criteria**

- [ ] **AC-INT-003-01:** Each account/date/policy combination unique; retry produces no duplicate.
- [ ] **AC-INT-003-02:** Failed item isolated and surfaced; totals reconciled before batch completion.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-INT-004
**Tax withholding** | FR-INT-004 | P0

As a accountant, I want to calculate applicable tax deductions, so that I can pay and report correctly.

**Acceptance criteria**

- [ ] **AC-INT-004-01:** Approved rule version uses member classification, declarations, thresholds and effective date.
- [ ] **AC-INT-004-02:** Gross interest, tax and net payout reconcile; missing required tax evidence routes for review.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-INT-005
**Calculation trace** | FR-INT-005 | P0

As a qa engineer, I want to reproduce every quote and financial calculation, so that I can verify correctness.

**Acceptance criteria**

- [ ] **AC-INT-005-01:** Trace stores input values, versions, date basis and intermediate results with masked PII.
- [ ] **AC-INT-005-02:** Approved reference tests include boundary dates, zero/partial payments and rounding.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-INT-006
**Backdated correction** | FR-INT-006 | P0

As a finance manager, I want to recalculate affected amounts with approval, so that I can correct legitimate mistakes.

**Acceptance criteria**

- [ ] **AC-INT-006-01:** Original calculations retained; impacted dates and delta previewed.
- [ ] **AC-INT-006-02:** Closed periods protected; approved adjustment posts once and reconciles affected subledger.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Day count, compounding, rounding, holidays, value dates, tax, accrual timing.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
