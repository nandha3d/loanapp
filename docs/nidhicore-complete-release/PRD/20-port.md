# PRD-PORT: Member portal & branch employee experience

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P1

## 1. Purpose
Provide secure self-service visibility and role-specific branch workflows.

## 2. Users and scope
**Primary users:** Member, cashier, branch manager, support officer.
**Dependencies:** SEC, MEM, PAY, DOC, RPT (module IDs; shared contracts may be developed in parallel).
**Workflow:** Authenticate → view authorised accounts → request service → track outcome.
**Data entities:** MemberIdentity; ServiceRequest; Grievance; DeviceSession; NotificationPreference.
**Proposed screens:** Member dashboard; deposits; loans; shares; statements; support; branch dashboard.

## 3. Business rules and boundaries
Read-only self-service first; regulated online origination and payments separately approved. No public deposit solicitation or unapproved remote collection.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-PORT-001 | Member login | P1 | [US-PORT-001](#us-port-001) |
| FR-PORT-002 | Account overview | P1 | [US-PORT-002](#us-port-002) |
| FR-PORT-003 | Statements and requests | P1 | [US-PORT-003](#us-port-003) |
| FR-PORT-004 | Permitted payments | P1 | [US-PORT-004](#us-port-004) |
| FR-PORT-005 | Grievance | P1 | [US-PORT-005](#us-port-005) |
| FR-PORT-006 | Branch workspace | P1 | [US-PORT-006](#us-port-006) |

### US-PORT-001
**Member login** | FR-PORT-001 | P1

As a member, I want to access my own accounts securely, so that I can view financial information.

**Acceptance criteria**

- [ ] **AC-PORT-001-01:** Authentication verifies linked identity; guessed account IDs cannot expose another member.
- [ ] **AC-PORT-001-02:** Rate limit, session expiry and device/session revocation supported.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PORT-002
**Account overview** | FR-PORT-002 | P1

As a member, I want to see shares, deposits, loans and due amounts, so that I can understand my position.

**Acceptance criteria**

- [ ] **AC-PORT-002-01:** Balances match approved source with as-of timestamp; pending payments distinguished.
- [ ] **AC-PORT-002-02:** Only member-linked records and permitted nominee information displayed.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PORT-003
**Statements and requests** | FR-PORT-003 | P1

As a member, I want to download statement or submit service request, so that I can reduce branch visits.

**Acceptance criteria**

- [ ] **AC-PORT-003-01:** Document download scoped to own accounts; request gets reference and status.
- [ ] **AC-PORT-003-02:** Sensitive changes require staff verification and approval; no direct financial data edits.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PORT-004
**Permitted payments** | FR-PORT-004 | P1

As a member, I want to initiate approved digital payment if enabled, so that I can pay conveniently.

**Acceptance criteria**

- [ ] **AC-PORT-004-01:** Feature disabled until channel and legal approval; amount and target account validated.
- [ ] **AC-PORT-004-02:** Pending/failure states clear; only confirmed settlement posts receipt once.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PORT-005
**Grievance** | FR-PORT-005 | P1

As a member, I want to submit and track complaint, so that I can obtain service resolution.

**Acceptance criteria**

- [ ] **AC-PORT-005-01:** Case ID, category, consent and status captured; member sees own cases only.
- [ ] **AC-PORT-005-02:** Escalation and closure notes available; sensitive staff-only notes hidden.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PORT-006
**Branch workspace** | FR-PORT-006 | P1

As a branch employee, I want to see assigned tasks and approvals, so that I can work efficiently.

**Acceptance criteria**

- [ ] **AC-PORT-006-01:** Dashboard shows scoped tasks, cash position and alerts according to role.
- [ ] **AC-PORT-006-02:** All actions use same core APIs and checks as head-office portal; no offline financial posting by default.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Mobile vs responsive web, Tamil/English, payment channels, self-service boundaries.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
