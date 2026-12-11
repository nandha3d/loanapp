# PRD-SHR: Share capital & shareholder lifecycle

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Maintain statutory share records and reconcile equity with the ledger.

## 2. Users and scope
**Primary users:** Membership officer, company secretary, accountant.
**Dependencies:** MEM, GL, SEC, DOC (module IDs; shared contracts may be developed in parallel).
**Workflow:** Subscribe → receive funds → approve allotment → issue certificate → permitted transfer/claim/dividend.
**Data entities:** ShareSubscription; Allotment; Certificate; Holding; Transfer; Dividend.
**Proposed screens:** Share application; allotment queue; certificates; shareholder register; dividend batch.

## 3. Business rules and boundaries
Apply approved face value/minimum share subscription, restriction on transfers during active loans/deposits and dividend cap. Do not treat share surrender as a normal withdrawal.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-SHR-001 | Share subscription | P0 | [US-SHR-001](#us-shr-001) |
| FR-SHR-002 | Allotment | P0 | [US-SHR-002](#us-shr-002) |
| FR-SHR-003 | Share transfer | P0 | [US-SHR-003](#us-shr-003) |
| FR-SHR-004 | Dividend | P0 | [US-SHR-004](#us-shr-004) |
| FR-SHR-005 | Refund or transmission | P0 | [US-SHR-005](#us-shr-005) |

### US-SHR-001
**Share subscription** | FR-SHR-001 | P0

As a membership officer, I want to record share application and payment, so that I can track capital before allotment.

**Acceptance criteria**

- [ ] **AC-SHR-001-01:** Payment links to application and posts to approved pending capital account.
- [ ] **AC-SHR-001-02:** Cancelled or rejected application follows authorised refund workflow.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SHR-002
**Allotment** | FR-SHR-002 | P0

As a company secretary, I want to approve shares and issue certificate, so that I can maintain valid ownership.

**Acceptance criteria**

- [ ] **AC-SHR-002-01:** Allotment respects authorised capital and applicable minimum holdings.
- [ ] **AC-SHR-002-02:** Certificate numbers are unique; holding and equity posting update atomically.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SHR-003
**Share transfer** | FR-SHR-003 | P0

As a company secretary, I want to process permitted ownership changes, so that I can maintain accurate register.

**Acceptance criteria**

- [ ] **AC-SHR-003-01:** Transfer checks outstanding deposit/loan restrictions and minimum holding; prohibited transfer is rejected.
- [ ] **AC-SHR-003-02:** Both holdings and certificate histories reconcile after approval; transfer is not a cash withdrawal.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SHR-004
**Dividend** | FR-SHR-004 | P0

As a accountant, I want to process board-approved dividend batch, so that I can pay eligible shareholders.

**Acceptance criteria**

- [ ] **AC-SHR-004-01:** Batch uses approved record date and legally permitted rate; duplicate batch execution is prevented.
- [ ] **AC-SHR-004-02:** Payable, withholding where applicable and payment entries reconcile; failed payout remains payable.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SHR-005
**Refund or transmission** | FR-SHR-005 | P0

As a company secretary, I want to process eligible refund or death-related transmission, so that I can handle exceptional ownership events.

**Acceptance criteria**

- [ ] **AC-SHR-005-01:** Legal evidence and independent approval required; outstanding liens and obligations are evaluated.
- [ ] **AC-SHR-005-02:** Final holding and accounting entries reconcile; original certificate is marked appropriately rather than deleted.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Face value, minimum holdings, allotment process, dividend and transfer policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
