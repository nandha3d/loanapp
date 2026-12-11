# PRD-ORG: Organisation & branch management

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Establish company identity, legal operating status and controlled branch operations.

## 2. Users and scope
**Primary users:** Directors, CS, head office administrator, branch manager.
**Dependencies:** SEC, REG, GL (module IDs; shared contracts may be developed in parallel).
**Workflow:** Company setup → compliance review → office setup → authorised activation → operation → suspension/closure.
**Data entities:** Company; Branch; RegulatoryApproval; FinancialPeriod; BranchBankAccount; Holiday.
**Proposed screens:** Company setup; branch directory; approval evidence; branch detail; branch transfer settings.

## 3. Business rules and boundaries
Company activation and branch activation are separate gates; planned branches cannot conduct live regulated operations. See REG-02 and REG-08 in the rule catalogue.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-ORG-001 | Company profile | P0 | [US-ORG-001](#us-org-001) |
| FR-ORG-002 | Operating activation | P0 | [US-ORG-002](#us-org-002) |
| FR-ORG-003 | Branch lifecycle | P0 | [US-ORG-003](#us-org-003) |
| FR-ORG-004 | Branch controls | P0 | [US-ORG-004](#us-org-004) |
| FR-ORG-005 | Branch transfer | P0 | [US-ORG-005](#us-org-005) |
| FR-ORG-006 | Branch closure | P0 | [US-ORG-006](#us-org-006) |

### US-ORG-001
**Company profile** | FR-ORG-001 | P0

As a head office administrator, I want to register company identity, CIN, PAN, TAN, registered address and incorporation date, so that I can maintain a reliable legal record.

**Acceptance criteria**

- [ ] **AC-ORG-001-01:** Required identifiers and dates are validated; identifiers are unique within the deployment.
- [ ] **AC-ORG-001-02:** Changes to legal identifiers require approval and retain prior values.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-ORG-002
**Operating activation** | FR-ORG-002 | P0

As a compliance officer, I want to record declaration evidence and authorise live operations, so that I can prevent unauthorised deposit taking and lending.

**Acceptance criteria**

- [ ] **AC-ORG-002-01:** Draft and sandbox status cannot create live deposits or disburse loans through UI or API.
- [ ] **AC-ORG-002-02:** Activation requires verified evidence, independent approval and effective date; suspension blocks new regulated activity while approved servicing remains available.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-ORG-003
**Branch lifecycle** | FR-ORG-003 | P0

As a head office administrator, I want to create planned offices and request branch activation, so that I can expand only when permitted.

**Acceptance criteria**

- [ ] **AC-ORG-003-01:** New branch defaults to planned; state, district, address and supporting evidence are required.
- [ ] **AC-ORG-003-02:** Activation checks company status, profitability history, filing status and required permission; failure records reasons and leaves branch inactive.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-ORG-004
**Branch controls** | FR-ORG-004 | P0

As a branch manager, I want to configure assigned branch calendar and transaction limits, so that I can operate within approved boundaries.

**Acceptance criteria**

- [ ] **AC-ORG-004-01:** Only authorised roles may propose limits; new versions apply from approved effective date.
- [ ] **AC-ORG-004-02:** A transaction beyond authority is routed for approval, not silently posted.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-ORG-005
**Branch transfer** | FR-ORG-005 | P0

As a accountant, I want to transfer cash or funds between authorised branches, so that I can reconcile inter-office movement.

**Acceptance criteria**

- [ ] **AC-ORG-005-01:** Origin creates transfer; destination acknowledges receipt against same transfer reference.
- [ ] **AC-ORG-005-02:** In-transit balance remains visible until receipt; rejection or reversal preserves both accounting legs.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-ORG-006
**Branch closure** | FR-ORG-006 | P0

As a compliance officer, I want to manage closure plan and remaining obligations, so that I can protect member servicing.

**Acceptance criteria**

- [ ] **AC-ORG-006-01:** Closure request requires evidence, settlement/recovery plan and approvals.
- [ ] **AC-ORG-006-02:** New business is blocked at closed office; outstanding accounts are reassigned through controlled workflow without changing history.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Branch locations, operating authority, office codes, local holidays, inter-branch servicing policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
