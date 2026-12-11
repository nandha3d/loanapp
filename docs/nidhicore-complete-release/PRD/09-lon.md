# PRD-LON: Secured loan origination & servicing

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Originate, approve, disburse and service legally permitted member loans.

## 2. Users and scope
**Primary users:** Loan officer, approver, cashier, accountant, member.
**Dependencies:** MEM, PRD, COL, INT, PAY, GL, REG (module IDs; shared contracts may be developed in parallel).
**Workflow:** Application → eligibility → security valuation → sanction → agreement → cleared disbursement → repayment → closure.
**Data entities:** LoanApplication; EligibilityCheck; Sanction; Agreement; LoanAccount; Schedule; Repayment; Settlement.
**Proposed screens:** Loan application; eligibility panel; approval inbox; disbursement; account statement; closure.

## 3. Business rules and boundaries
Rule 15 eligibility, security and loan cap, Rule 16 reducing balance; same class of loans uses same applicable interest rate. Recheck aggregate exposure transactionally.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-LON-001 | Application | P0 | [US-LON-001](#us-lon-001) |
| FR-LON-002 | Eligibility | P0 | [US-LON-002](#us-lon-002) |
| FR-LON-003 | Sanction | P0 | [US-LON-003](#us-lon-003) |
| FR-LON-004 | Disbursement | P0 | [US-LON-004](#us-lon-004) |
| FR-LON-005 | Repayment | P0 | [US-LON-005](#us-lon-005) |
| FR-LON-006 | Part-payment and foreclosure | P0 | [US-LON-006](#us-lon-006) |
| FR-LON-007 | Closure | P0 | [US-LON-007](#us-lon-007) |

### US-LON-001
**Application** | FR-LON-001 | P0

As a loan officer, I want to capture member purpose, amount, term and documents, so that I can evaluate a complete request.

**Acceptance criteria**

- [ ] **AC-LON-001-01:** Eligible individual member, shareholding, declared company and branch verified.
- [ ] **AC-LON-001-02:** Non-member, unsecured and prohibited products are rejected even through API.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-002
**Eligibility** | FR-LON-002 | P0

As a loan officer, I want to calculate permitted amount from audited deposits, profitability, existing exposure and collateral, so that I can avoid unlawful sanction.

**Acceptance criteria**

- [ ] **AC-LON-002-01:** Shows each cap, applicable rule version, evidence date and binding constraint.
- [ ] **AC-LON-002-02:** Missing first-year audited basis or unresolved default blocks decision pending approved interpretation; concurrent exposure requests rechecked at disbursement.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-003
**Sanction** | FR-LON-003 | P0

As a approver, I want to review application and collateral before approving, so that I can ensure independent decision.

**Acceptance criteria**

- [ ] **AC-LON-003-01:** Approval includes terms, valuation validity, exposure and expiry.
- [ ] **AC-LON-003-02:** Changed principal or terms invalidate prior approval; same maker cannot approve restricted request.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-004
**Disbursement** | FR-LON-004 | P0

As a cashier, I want to disburse approved loan after agreement and custody, so that I can fund valid loans.

**Acceptance criteria**

- [ ] **AC-LON-004-01:** System rechecks eligibility, custody, agreement, sanction and payment mode at commit.
- [ ] **AC-LON-004-02:** External payment failure stays pending/failed with no duplicate or premature final posting; confirmation posts once.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-005
**Repayment** | FR-LON-005 | P0

As a cashier, I want to apply cleared payment to loan components, so that I can reduce correct outstanding amounts.

**Acceptance criteria**

- [ ] **AC-LON-005-01:** Allocation follows approved waterfall and shows principal, interest and permitted charges.
- [ ] **AC-LON-005-02:** Schedule recalculates only per contract; duplicate request produces one receipt.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-006
**Part-payment and foreclosure** | FR-LON-006 | P0

As a loan officer, I want to quote partial or full settlement, so that I can explain member obligations.

**Acceptance criteria**

- [ ] **AC-LON-006-01:** Quote includes as-of date, outstanding principal, accrued interest and approved charges.
- [ ] **AC-LON-006-02:** Final payment revalidates quote, posts once and updates schedule or closes loan.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-LON-007
**Closure** | FR-LON-007 | P0

As a loan officer, I want to close settled loan and request collateral release, so that I can complete member obligation.

**Acceptance criteria**

- [ ] **AC-LON-007-01:** All amounts settled or approved write-off recorded; no unsettled payment pending.
- [ ] **AC-LON-007-02:** Release request is separate custody approval; closure certificate and history remain available.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Loan classes, limits, repayment types, fees, payment allocation, settlement policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
