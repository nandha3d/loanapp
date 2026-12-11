# PRD-TEL: Cashier, vault & day closing

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Control physical cash, cash sessions and branch day close.

## 2. Users and scope
**Primary users:** Cashier, vault custodian, branch manager, accountant.
**Dependencies:** PAY, GL, SEC, ORG (module IDs; shared contracts may be developed in parallel).
**Workflow:** Open session → receipts/payments → transfers → count → reconcile → approve close.
**Data entities:** TellerSession; DenominationCount; CashMovement; Vault; CashDifference; DayClose.
**Proposed screens:** Teller opening; cash desk; vault transfer; denomination count; day close.

## 3. Business rules and boundaries
Teller balance cannot be altered directly. Cash discrepancy adjustment must use authorised ledger transaction.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-TEL-001 | Session opening | P0 | [US-TEL-001](#us-tel-001) |
| FR-TEL-002 | Cash receipt/payment | P0 | [US-TEL-002](#us-tel-002) |
| FR-TEL-003 | Cash transfer | P0 | [US-TEL-003](#us-tel-003) |
| FR-TEL-004 | Cash count | P0 | [US-TEL-004](#us-tel-004) |
| FR-TEL-005 | Day close | P0 | [US-TEL-005](#us-tel-005) |

### US-TEL-001
**Session opening** | FR-TEL-001 | P0

As a cashier, I want to open assigned till with verified opening cash, so that I can start controlled cash operations.

**Acceptance criteria**

- [ ] **AC-TEL-001-01:** One active session per assigned till; prior close or authorised opening evidence required.
- [ ] **AC-TEL-001-02:** Opening amount matches handover; no posting before open.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-TEL-002
**Cash receipt/payment** | FR-TEL-002 | P0

As a cashier, I want to execute approved cash transactions, so that I can maintain actual cash position.

**Acceptance criteria**

- [ ] **AC-TEL-002-01:** Session active, currency amount and limits validated; outgoing cash cannot exceed authorised available cash.
- [ ] **AC-TEL-002-02:** Ledger and till balance update together; retries cannot double post.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-TEL-003
**Cash transfer** | FR-TEL-003 | P0

As a vault custodian, I want to transfer between teller and vault, so that I can maintain safe cash levels.

**Acceptance criteria**

- [ ] **AC-TEL-003-01:** Sender and receiver acknowledge same transfer; pending transfer visible.
- [ ] **AC-TEL-003-02:** Rejected transfer returns through controlled workflow and balances reconcile.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-TEL-004
**Cash count** | FR-TEL-004 | P0

As a cashier, I want to record closing denominations, so that I can identify discrepancy.

**Acceptance criteria**

- [ ] **AC-TEL-004-01:** Denominations total automatically compared with expected cash.
- [ ] **AC-TEL-004-02:** Discrepancy recorded separately; cashier cannot self-approve adjustment.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-TEL-005
**Day close** | FR-TEL-005 | P0

As a branch manager, I want to review all tills and close branch business date, so that I can lock reconciled transactions.

**Acceptance criteria**

- [ ] **AC-TEL-005-01:** Open sessions, unresolved transfers or unapproved discrepancy block close.
- [ ] **AC-TEL-005-02:** After close new postings require next business date or authorised correction process.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Cash limits, teller/vault access, reconciliation, discrepancy authority.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
