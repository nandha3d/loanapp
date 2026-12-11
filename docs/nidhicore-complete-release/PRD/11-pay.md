# PRD-PAY: Collections, receipts & payments

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Unify member payments and support controlled reversals and settlement.

## 2. Users and scope
**Primary users:** Cashier, collection supervisor, accountant.
**Dependencies:** SEC, GL, TEL, INT (module IDs; shared contracts may be developed in parallel).
**Workflow:** Initiate → validate → authorise → receive/confirm → allocate → post → receipt → reconcile.
**Data entities:** Payment; PaymentAttempt; Allocation; Receipt; Reversal; SettlementEvent.
**Proposed screens:** Collection desk; allocation preview; receipt; failed payments; reversal queue.

## 3. Business rules and boundaries
No cash collection or field agent scheme outside approved legal scope. Applicable tax-law cash transaction restrictions must be validated by CA before launch.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-PAY-001 | Unified collection | P0 | [US-PAY-001](#us-pay-001) |
| FR-PAY-002 | Digital payment | P0 | [US-PAY-002](#us-pay-002) |
| FR-PAY-003 | Cheque clearing | P0 | [US-PAY-003](#us-pay-003) |
| FR-PAY-004 | Receipt | P0 | [US-PAY-004](#us-pay-004) |
| FR-PAY-005 | Reversal | P0 | [US-PAY-005](#us-pay-005) |
| FR-PAY-006 | Collection operations | P0 | [US-PAY-006](#us-pay-006) |

### US-PAY-001
**Unified collection** | FR-PAY-001 | P0

As a cashier, I want to search member and collect against eligible accounts, so that I can serve multiple dues in one workflow.

**Acceptance criteria**

- [ ] **AC-PAY-001-01:** Shows account-level due amounts; allocation totals equal payment.
- [ ] **AC-PAY-001-02:** Only authorised accounts and modes accepted; transaction and ledger commit atomically.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PAY-002
**Digital payment** | FR-PAY-002 | P0

As a member service officer, I want to record verified UPI/bank payment, so that I can avoid false credits.

**Acceptance criteria**

- [ ] **AC-PAY-002-01:** Provider callback or verified reconciliation determines status; screenshots alone do not prove payment.
- [ ] **AC-PAY-002-02:** Duplicate callbacks and references post only once; pending payment cannot be treated as cleared.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PAY-003
**Cheque clearing** | FR-PAY-003 | P0

As a cashier, I want to record and clear or dishonour cheque, so that I can manage payment uncertainty.

**Acceptance criteria**

- [ ] **AC-PAY-003-01:** Cheque recorded as pending with reference; available balances unchanged until cleared.
- [ ] **AC-PAY-003-02:** Dishonour reverses provisional entries per approved accounting map and alerts member if permitted.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PAY-004
**Receipt** | FR-PAY-004 | P0

As a cashier, I want to issue traceable receipt for completed transaction, so that I can provide proof.

**Acceptance criteria**

- [ ] **AC-PAY-004-01:** Receipt includes unique reference, account allocation, amount, mode and status.
- [ ] **AC-PAY-004-02:** Reprint is logged; voided receipt marked reversed and linked to corrective transaction.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PAY-005
**Reversal** | FR-PAY-005 | P0

As a supervisor, I want to approve correction of erroneous payment, so that I can preserve accounting integrity.

**Acceptance criteria**

- [ ] **AC-PAY-005-01:** Reason and original reference mandatory; settled dependencies checked.
- [ ] **AC-PAY-005-02:** Reversal posts compensating entries once; original receipt and audit retained.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PAY-006
**Collection operations** | FR-PAY-006 | P0

As a operations manager, I want to track authorised collection activity, so that I can monitor cash and dues.

**Acceptance criteria**

- [ ] **AC-PAY-006-01:** Only approved office/channel workflows enabled; unapproved field agents or commission flows remain disabled.
- [ ] **AC-PAY-006-02:** Collection register reconciles receipt totals, pending funds and teller/settlement records.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Cash limits, channel permissions, receipt numbering, allocation order and remote collection legality.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
