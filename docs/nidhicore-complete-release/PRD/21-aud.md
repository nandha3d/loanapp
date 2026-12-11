# PRD-AUD: Audit, security & privacy operations

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Protect sensitive information and provide reliable financial and security evidence.

## 2. Users and scope
**Primary users:** Auditor, security administrator, privacy owner.
**Dependencies:** SEC, ORG, GL (module IDs; shared contracts may be developed in parallel).
**Workflow:** Record events → monitor → investigate → retain → authorised export.
**Data entities:** AuditEvent; SecurityIncident; AccessLog; RetentionPolicy; LegalHold.
**Proposed screens:** Audit explorer; access logs; incident register; retention settings.

## 3. Business rules and boundaries
Audit records must be append-only with separate access controls; do not log raw credentials or unnecessary identity numbers.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-AUD-001 | Audit events | P0 | [US-AUD-001](#us-aud-001) |
| FR-AUD-002 | Access review | P0 | [US-AUD-002](#us-aud-002) |
| FR-AUD-003 | Privacy controls | P0 | [US-AUD-003](#us-aud-003) |
| FR-AUD-004 | Incident handling | P0 | [US-AUD-004](#us-aud-004) |
| FR-AUD-005 | Audit export | P0 | [US-AUD-005](#us-aud-005) |

### US-AUD-001
**Audit events** | FR-AUD-001 | P0

As a auditor, I want to trace financial actions and approvals, so that I can verify accountability.

**Acceptance criteria**

- [ ] **AC-AUD-001-01:** Append-only events include actor, action, object, timestamp, branch and correlation ID.
- [ ] **AC-AUD-001-02:** Sensitive values masked; alteration/deletion attempts denied and monitored.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-AUD-002
**Access review** | FR-AUD-002 | P0

As a security administrator, I want to review privileged access and sessions, so that I can remove excessive permissions.

**Acceptance criteria**

- [ ] **AC-AUD-002-01:** Report lists roles, scopes, last use and privileged changes.
- [ ] **AC-AUD-002-02:** Approved revocation takes effect immediately and retains evidence.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-AUD-003
**Privacy controls** | FR-AUD-003 | P0

As a privacy owner, I want to apply data minimisation and retention rules, so that I can protect member data.

**Acceptance criteria**

- [ ] **AC-AUD-003-01:** Only necessary fields collected; encryption and masking applied.
- [ ] **AC-AUD-003-02:** Deletion/redaction requests reviewed against statutory retention and legal hold; no unlawful ledger deletion.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-AUD-004
**Incident handling** | FR-AUD-004 | P0

As a security administrator, I want to record and respond to security incidents, so that I can limit harm.

**Acceptance criteria**

- [ ] **AC-AUD-004-01:** Incident tracks severity, evidence, owner, containment and notification assessment.
- [ ] **AC-AUD-004-02:** Secrets never included in logs; access to evidence restricted.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-AUD-005
**Audit export** | FR-AUD-005 | P0

As a auditor, I want to export tamper-evident records, so that I can support independent review.

**Acceptance criteria**

- [ ] **AC-AUD-005-01:** Authorised scope, time range and checksum recorded.
- [ ] **AC-AUD-005-02:** Export is access logged and expires per policy.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Retention schedule, incident owners, legal hold, access review policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
