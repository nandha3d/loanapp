# PRD-SEC: Identity, roles & approvals

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Protect financial actions using least privilege, scope and independent approvals.

## 2. Users and scope
**Primary users:** Security administrator, director, manager, auditor, employee.
**Dependencies:** ORG, AUD (module IDs; shared contracts may be developed in parallel).
**Workflow:** Invite → assign role/scope → authenticate → request action → independent decision → execute.
**Data entities:** User; Role; Permission; Scope; ApprovalPolicy; ApprovalRequest; Session.
**Proposed screens:** User list; role matrix; approval inbox; login/session history.

## 3. Business rules and boundaries
Default deny. Approval is bound to payload version and amount. Privileged administrators cannot bypass financial or legal controls.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-SEC-001 | Staff onboarding | P0 | [US-SEC-001](#us-sec-001) |
| FR-SEC-002 | Authentication | P0 | [US-SEC-002](#us-sec-002) |
| FR-SEC-003 | Scoped permissions | P0 | [US-SEC-003](#us-sec-003) |
| FR-SEC-004 | Approval rules | P0 | [US-SEC-004](#us-sec-004) |
| FR-SEC-005 | Approval inbox | P0 | [US-SEC-005](#us-sec-005) |
| FR-SEC-006 | Access revocation | P0 | [US-SEC-006](#us-sec-006) |

### US-SEC-001
**Staff onboarding** | FR-SEC-001 | P0

As a security administrator, I want to invite and assign users to roles and offices, so that I can give appropriate access.

**Acceptance criteria**

- [ ] **AC-SEC-001-01:** Invitation expires and requires verified enrolment; disabled users cannot authenticate.
- [ ] **AC-SEC-001-02:** Role assignment is approved and recorded; no implicit access to other offices.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SEC-002
**Authentication** | FR-SEC-002 | P0

As a employee, I want to sign in securely with appropriate MFA, so that I can protect my account.

**Acceptance criteria**

- [ ] **AC-SEC-002-01:** Invalid credentials return generic error and throttling applies.
- [ ] **AC-SEC-002-02:** Privileged access requires MFA; session expiry and revocation are enforced server-side.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SEC-003
**Scoped permissions** | FR-SEC-003 | P0

As a branch manager, I want to access only permitted office resources, so that I can protect confidential records.

**Acceptance criteria**

- [ ] **AC-SEC-003-01:** Cross-branch and cross-company requests return denial even with a guessed record ID.
- [ ] **AC-SEC-003-02:** Report exports enforce the same filters as screens.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SEC-004
**Approval rules** | FR-SEC-004 | P0

As a director, I want to configure approval thresholds and makers/checkers, so that I can control financial risk.

**Acceptance criteria**

- [ ] **AC-SEC-004-01:** Rules are versioned by action, amount and scope; missing rule fails closed.
- [ ] **AC-SEC-004-02:** Maker cannot approve own restricted request even with multiple roles.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SEC-005
**Approval inbox** | FR-SEC-005 | P0

As a approver, I want to review evidence and approve, return or reject requests, so that I can make informed decisions.

**Acceptance criteria**

- [ ] **AC-SEC-005-01:** Approval shows amount, maker, policy and supporting records; reason is mandatory for rejection.
- [ ] **AC-SEC-005-02:** Concurrent approvals cannot execute the same action twice; expired or changed request requires reapproval.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-SEC-006
**Access revocation** | FR-SEC-006 | P0

As a security administrator, I want to disable staff and revoke sessions, so that I can stop former staff access.

**Acceptance criteria**

- [ ] **AC-SEC-006-01:** Revocation terminates active tokens and blocks future requests.
- [ ] **AC-SEC-006-02:** Pending tasks are reassigned explicitly; historical creator and approver identities remain unchanged.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Roles, approval bands, delegated authority, MFA and session policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
