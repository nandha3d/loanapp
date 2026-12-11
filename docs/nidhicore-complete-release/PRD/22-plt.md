# PRD-PLT: Platform, integrations & operational reliability

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0/P1

## 1. Purpose
Deliver resilient financial services with controlled external dependencies.

## 2. Users and scope
**Primary users:** Technical lead, DevOps engineer, integration operator, QA.
**Dependencies:** SEC, AUD, GL (module IDs; shared contracts may be developed in parallel).
**Workflow:** Deploy → monitor → process jobs → reconcile → recover.
**Data entities:** IntegrationConfig; IdempotencyRecord; OutboxEvent; JobRun; BackupManifest; Alert.
**Proposed screens:** Integration health; job history; incident dashboard; operational settings.

## 3. Business rules and boundaries
Financial consistency is more important than availability of new financial actions. Fail safely on dependency failure and reconcile before recovery.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-PLT-001 | Environment setup | P0 | [US-PLT-001](#us-plt-001) |
| FR-PLT-002 | Reliable API | P0 | [US-PLT-002](#us-plt-002) |
| FR-PLT-003 | Integration events | P1 | [US-PLT-003](#us-plt-003) |
| FR-PLT-004 | Scheduled jobs | P0 | [US-PLT-004](#us-plt-004) |
| FR-PLT-005 | Backup and restore | P0 | [US-PLT-005](#us-plt-005) |
| FR-PLT-006 | Monitoring | P0 | [US-PLT-006](#us-plt-006) |
| FR-PLT-007 | Opening data | P0 | [US-PLT-007](#us-plt-007) |

### US-PLT-001
**Environment setup** | FR-PLT-001 | P0

As a devops engineer, I want to deploy isolated development, staging and production, so that I can protect live data.

**Acceptance criteria**

- [ ] **AC-PLT-001-01:** Secrets managed outside source; test data synthetic or approved masked.
- [ ] **AC-PLT-001-02:** Production changes require reviewed release and rollback plan.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-002
**Reliable API** | FR-PLT-002 | P0

As a technical lead, I want to enforce transactional idempotency and scope, so that I can prevent duplicate financial effects.

**Acceptance criteria**

- [ ] **AC-PLT-002-01:** Same idempotency key and same payload returns original outcome; conflicting payload rejected.
- [ ] **AC-PLT-002-02:** Database constraints and transaction locks prevent overdraw and aggregate capacity races.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-003
**Integration events** | FR-PLT-003 | P1

As a integration operator, I want to process verified payment and messaging callbacks, so that I can maintain correct status.

**Acceptance criteria**

- [ ] **AC-PLT-003-01:** Signature, replay and correlation checks enforced where supported.
- [ ] **AC-PLT-003-02:** Retries bounded; unknown settlement state reconciled before retry; dead-letter alerts assigned.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-004
**Scheduled jobs** | FR-PLT-004 | P0

As a accountant, I want to run accrual and report jobs dependably, so that I can avoid missed processing.

**Acceptance criteria**

- [ ] **AC-PLT-004-01:** Job run keyed by business date and target; locking prevents duplicate execution.
- [ ] **AC-PLT-004-02:** Failures surface with affected records; rerun is controlled and reconciled.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-005
**Backup and restore** | FR-PLT-005 | P0

As a devops engineer, I want to restore encrypted data from tested backup, so that I can recover from outage.

**Acceptance criteria**

- [ ] **AC-PLT-005-01:** Backup monitored and access restricted; restore drill verifies ledger and attachments.
- [ ] **AC-PLT-005-02:** Actual RPO/RTO measured against agreed targets and exceptions reported.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-006
**Monitoring** | FR-PLT-006 | P0

As a devops engineer, I want to monitor performance and security events, so that I can detect incidents early.

**Acceptance criteria**

- [ ] **AC-PLT-006-01:** Alerts for job failure, posting mismatch, callback errors and resource pressure.
- [ ] **AC-PLT-006-02:** Correlation IDs support diagnosis without exposing PII; escalation owner defined.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-PLT-007
**Opening data** | FR-PLT-007 | P0

As a accountant, I want to load approved initial capital and opening balances if needed, so that I can start with reconciled books.

**Acceptance criteria**

- [ ] **AC-PLT-007-01:** Import dry run validates mapping and rejects duplicates; no live member data migration assumed.
- [ ] **AC-PLT-007-02:** Approved opening journal balances and subledgers reconcile before activation.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Hosting, scale, SLA, RPO/RTO, vendors, migration/opening data.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
