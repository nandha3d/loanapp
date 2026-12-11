# PRD-REG: Regulatory controls & statutory compliance

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Translate verified Nidhi-specific legal obligations into governed controls and reports.

## 2. Users and scope
**Primary users:** Compliance officer, CA/CS, director, auditor.
**Dependencies:** ORG, MEM, SHR, PRD, LON, GL (module IDs; shared contracts may be developed in parallel).
**Workflow:** Collect evidence → approve rule version → evaluate → block or flag → resolve → report.
**Data entities:** RuleVersion; RuleEvaluation; Evidence; Exception; Filing; ComplianceMetric.
**Proposed screens:** Compliance dashboard; rule register; filing calendar; exceptions; evidence.

## 3. Business rules and boundaries
Regulatory baseline is not legal sign-off. Missing/stale required evidence fails closed for new regulated activity. Do not block mandatory servicing indiscriminately.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-REG-001 | Rule governance | P0 | [US-REG-001](#us-reg-001) |
| FR-REG-002 | Company status | P0 | [US-REG-002](#us-reg-002) |
| FR-REG-003 | NOF and reserve | P0 | [US-REG-003](#us-reg-003) |
| FR-REG-004 | Loan and product limits | P0 | [US-REG-004](#us-reg-004) |
| FR-REG-005 | Branch eligibility | P0 | [US-REG-005](#us-reg-005) |
| FR-REG-006 | Statutory calendar | P0 | [US-REG-006](#us-reg-006) |
| FR-REG-007 | Exceptions and audit | P0 | [US-REG-007](#us-reg-007) |

### US-REG-001
**Rule governance** | FR-REG-001 | P0

As a compliance officer, I want to maintain versioned legally reviewed rules, so that I can avoid stale limits.

**Acceptance criteria**

- [ ] **AC-REG-001-01:** Each rule has citation, applicability, effective date, approved interpretation and checker.
- [ ] **AC-REG-001-02:** Unapproved rule cannot govern live operations; mandatory law cannot be bypassed by ordinary override.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-002
**Company status** | FR-REG-002 | P0

As a director, I want to verify declaration and compliance operating status, so that I can prevent unauthorised activity.

**Acceptance criteria**

- [ ] **AC-REG-002-01:** Missing or rejected declaration/required evidence blocks new regulated transactions.
- [ ] **AC-REG-002-02:** Suspension does not automatically prevent legally required repayment or member settlement; authorised servicing paths recorded.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-003
**NOF and reserve** | FR-REG-003 | P0

As a accountant, I want to monitor capital, membership, deposit ratio and reserve, so that I can identify shortfall.

**Acceptance criteria**

- [ ] **AC-REG-003-01:** Metric calculation uses approved measurement date and source; unavailable evidence clearly marked.
- [ ] **AC-REG-003-02:** New deposit check uses atomic company-wide capacity; reserve shortfall routes as approved rule requires.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-004
**Loan and product limits** | FR-REG-004 | P0

As a compliance officer, I want to enforce permitted security, interest, tenure and exposure, so that I can protect members and company.

**Acceptance criteria**

- [ ] **AC-REG-004-01:** Boundary cases include exact slab thresholds, previous defaults, joint holders and first-year data.
- [ ] **AC-REG-004-02:** Failed check returns reason and rule version; stale data cannot be accepted silently.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-005
**Branch eligibility** | FR-REG-005 | P0

As a company secretary, I want to verify branch legal conditions, so that I can prevent premature expansion.

**Acceptance criteria**

- [ ] **AC-REG-005-01:** Branch activation evaluates three-year profitability and other applicable conditions, permission and evidence.
- [ ] **AC-REG-005-02:** Planned branches cannot transact; approval and closure evidence retained.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-006
**Statutory calendar** | FR-REG-006 | P0

As a company secretary, I want to prepare applicable forms and supporting datasets, so that I can meet filing obligations.

**Acceptance criteria**

- [ ] **AC-REG-006-01:** Form applicability derived from approved company cohort and dates; NDH-2 includes applicable permission workflows.
- [ ] **AC-REG-006-02:** Export reconciles to source snapshots; submission acknowledgment uploaded manually; no direct filing assumed.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REG-007
**Exceptions and audit** | FR-REG-007 | P0

As a auditor, I want to review violations and remediation, so that I can monitor control effectiveness.

**Acceptance criteria**

- [ ] **AC-REG-007-01:** Exceptions include severity, owner, due date and resolution evidence.
- [ ] **AC-REG-007-02:** Critical compliance failures block applicable actions; closure does not erase evaluation history.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** CA/CS legal rule interpretation, audited deposit basis, current interest ceilings, filing applicability.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
