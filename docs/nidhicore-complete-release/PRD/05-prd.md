# PRD-PRD: Financial product & rate configuration

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Create approved, versioned deposit and secured loan schemes with legal guardrails.

## 2. Users and scope
**Primary users:** Finance manager, compliance officer, director.
**Dependencies:** REG, SEC, GL, INT (module IDs; shared contracts may be developed in parallel).
**Workflow:** Draft scheme → validate → approve → publish → assign contracts → retire.
**Data entities:** Product; ProductVersion; RateTier; ChargeRule; PostingMap; ApprovalPolicy.
**Proposed screens:** Product list; scheme editor; approval preview; rate history.

## 3. Business rules and boundaries
Never hardcode commercial rates; legal ceilings are independently governed. No unsecured loan or public deposit products. Contract history immutable.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-PRD-001 | Deposit scheme | P0 | [US-PRD-001](#us-prd-001) |
| FR-PRD-002 | Loan scheme | P0 | [US-PRD-002](#us-prd-002) |
| FR-PRD-003 | Versioning | P0 | [US-PRD-003](#us-prd-003) |
| FR-PRD-004 | Approval and retirement | P0 | [US-PRD-004](#us-prd-004) |
| FR-PRD-005 | Quote calculator | P0 | [US-PRD-005](#us-prd-005) |

### US-PRD-001
**Deposit scheme** | FR-PRD-001 | P0

As a finance manager, I want to configure FD, RD or savings terms, so that I can offer approved products.

**Acceptance criteria**

- [ ] **AC-PRD-001-01:** Required term, amount, rate, method and posting map are present; rule conflicts block approval.
- [ ] **AC-PRD-001-02:** Scheme cannot be opened until approved and effective.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PRD-002
**Loan scheme** | FR-PRD-002 | P0

As a finance manager, I want to configure secured lending terms, so that I can standardise loan offers.

**Acceptance criteria**

- [ ] **AC-PRD-002-01:** Only permitted security types and reducing-balance rules may be published.
- [ ] **AC-PRD-002-02:** Rate spread, tenure and collateral limits are validated against applicable approved rule version.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PRD-003
**Versioning** | FR-PRD-003 | P0

As a finance manager, I want to publish new rates with an effective date, so that I can preserve contracts.

**Acceptance criteria**

- [ ] **AC-PRD-003-01:** Existing accounts retain contractual version unless lawful approved change explicitly applies.
- [ ] **AC-PRD-003-02:** Overlapping active versions for same tier are rejected; historical quotes reproducible.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PRD-004
**Approval and retirement** | FR-PRD-004 | P0

As a director, I want to approve or retire scheme versions, so that I can control availability.

**Acceptance criteria**

- [ ] **AC-PRD-004-01:** Maker/checker separation and approval evidence required.
- [ ] **AC-PRD-004-02:** Retired product blocks new openings but supports existing servicing.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PRD-005
**Quote calculator** | FR-PRD-005 | P0

As a employee, I want to preview scheme payment or maturity, so that I can explain terms to a member.

**Acceptance criteria**

- [ ] **AC-PRD-005-01:** Quote displays assumptions, schedule and expiry/version; no financial posting occurs.
- [ ] **AC-PRD-005-02:** Invalid or out-of-range inputs show rule-specific errors.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Launch schemes, rate bands, tenure, payout rules, rounding, charges and GL mapping.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
