# PRD-BNK: Banking & reconciliation

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Reconcile bank activity and control outgoing funds.

## 2. Users and scope
**Primary users:** Accountant, finance manager.
**Dependencies:** PAY, GL, SEC, ORG (module IDs; shared contracts may be developed in parallel).
**Workflow:** Import statement → match → resolve exceptions → approve reconciliation.
**Data entities:** BankAccount; StatementImport; StatementLine; Match; PaymentBatch.
**Proposed screens:** Bank account list; statement import; matching workbench; payout batch.

## 3. Business rules and boundaries
Distinguish initiated, submitted, pending, confirmed, failed and reconciled payment states. Unknown payment status must not be automatically retried as a new payment.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-BNK-001 | Bank accounts | P0 | [US-BNK-001](#us-bnk-001) |
| FR-BNK-002 | Statement import | P0 | [US-BNK-002](#us-bnk-002) |
| FR-BNK-003 | Reconciliation | P0 | [US-BNK-003](#us-bnk-003) |
| FR-BNK-004 | Payout batch | P0 | [US-BNK-004](#us-bnk-004) |
| FR-BNK-005 | Reconciliation close | P0 | [US-BNK-005](#us-bnk-005) |

### US-BNK-001
**Bank accounts** | FR-BNK-001 | P0

As a accountant, I want to configure company-owned accounts and GL mapping, so that I can route transactions correctly.

**Acceptance criteria**

- [ ] **AC-BNK-001-01:** Account details masked and ownership evidence required.
- [ ] **AC-BNK-001-02:** New or changed payout account needs independent approval.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-BNK-002
**Statement import** | FR-BNK-002 | P0

As a accountant, I want to import statement or authorised feed, so that I can capture bank movement.

**Acceptance criteria**

- [ ] **AC-BNK-002-01:** Duplicate file/line detection; invalid format rejected with row errors.
- [ ] **AC-BNK-002-02:** Original file and import checksum retained; no automatic GL posting solely from import.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-BNK-003
**Reconciliation** | FR-BNK-003 | P0

As a accountant, I want to match ledger and bank references, so that I can identify unmatched funds.

**Acceptance criteria**

- [ ] **AC-BNK-003-01:** Supports controlled one-to-one and split matching; amounts and currency reconcile.
- [ ] **AC-BNK-003-02:** Unmatched items remain visible; manual match requires reason.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-BNK-004
**Payout batch** | FR-BNK-004 | P0

As a finance manager, I want to approve eligible disbursement or maturity payment batch, so that I can control cash outflows.

**Acceptance criteria**

- [ ] **AC-BNK-004-01:** Payee, amount and source record validated; maker/checker required.
- [ ] **AC-BNK-004-02:** Provider status reconciled; failed/unknown payments not blindly retried; idempotency prevents duplicate.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-BNK-005
**Reconciliation close** | FR-BNK-005 | P0

As a finance manager, I want to approve period bank reconciliation, so that I can validate balances.

**Acceptance criteria**

- [ ] **AC-BNK-005-01:** Opening plus movements equals ending statement balance; unmatched items documented.
- [ ] **AC-BNK-005-02:** Final report retained with approval and source snapshot.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Banks, statement format, payment APIs, payout authority, reconciliation frequency.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
