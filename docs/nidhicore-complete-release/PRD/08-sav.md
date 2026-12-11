# PRD-SAV: Member savings deposits

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0 if offered

## 1. Purpose
Manage permitted savings deposits without representing them as bank current accounts.

## 2. Users and scope
**Primary users:** Cashier, member service officer, accountant.
**Dependencies:** MEM, PRD, INT, PAY, GL, REG (module IDs; shared contracts may be developed in parallel).
**Workflow:** Open → receive/withdraw → accrue → credit → freeze or close.
**Data entities:** SavingsAccount; SavingsTransaction; Balance; InterestAccrual; Hold.
**Proposed screens:** Savings opening; teller deposit/withdrawal; statement; passbook; freeze.

## 3. Business rules and boundaries
Distinguish account balance from balance qualifying for interest under Rule 13; no overdraft or current-account functionality.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-SAV-001 | Open savings | P0 if offered | [US-SAV-001](#us-sav-001) |
| FR-SAV-002 | Receive deposit | P0 if offered | [US-SAV-002](#us-sav-002) |
| FR-SAV-003 | Withdrawal | P0 if offered | [US-SAV-003](#us-sav-003) |
| FR-SAV-004 | Interest | P0 if offered | [US-SAV-004](#us-sav-004) |
| FR-SAV-005 | Freeze and closure | P0 if offered | [US-SAV-005](#us-sav-005) |

### US-SAV-001
**Open savings** | FR-SAV-001 | P0 if offered

As a member service officer, I want to open savings deposit for eligible member, so that I can enable approved savings service.

**Acceptance criteria**

- [ ] **AC-SAV-001-01:** Member and shareholding checks pass; product published and lawful company/office status verified.
- [ ] **AC-SAV-001-02:** Account number unique; no current-account or cheque-issuing functionality.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SAV-002
**Receive deposit** | FR-SAV-002 | P0 if offered

As a cashier, I want to credit cleared funds, so that I can maintain accurate available balance.

**Acceptance criteria**

- [ ] **AC-SAV-002-01:** Capacity and payment controls pass; cash/bank and liability posted together.
- [ ] **AC-SAV-002-02:** Uncleared payment not available for withdrawal.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SAV-003
**Withdrawal** | FR-SAV-003 | P0 if offered

As a cashier, I want to withdraw permitted available balance, so that I can avoid overdrafts.

**Acceptance criteria**

- [ ] **AC-SAV-003-01:** Available balance excludes holds and uncleared funds; simultaneous withdrawals cannot overdraw.
- [ ] **AC-SAV-003-02:** Cash limits, identity, approval and payment mode checked before posting.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SAV-004
**Interest** | FR-SAV-004 | P0 if offered

As a accountant, I want to credit approved savings interest, so that I can meet contract and legal cap.

**Acceptance criteria**

- [ ] **AC-SAV-004-01:** Calculation applies approved interest-qualifying balance cap and rate basis, not simply all funds.
- [ ] **AC-SAV-004-02:** Batch preview reconciles totals; retries do not duplicate credits.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SAV-005
**Freeze and closure** | FR-SAV-005 | P0 if offered

As a compliance officer, I want to restrict or close account with evidence, so that I can handle claims and risks.

**Acceptance criteria**

- [ ] **AC-SAV-005-01:** Freeze stores scope, reason and effective date; authorised servicing rules are explicit.
- [ ] **AC-SAV-005-02:** Closure requires zero or settled balance and no active hold; statements remain accessible.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Availability at launch, minimum balance, withdrawal rules, interest qualifying balance.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
