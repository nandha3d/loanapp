# PRD-REC: Arrears, asset classification & recovery

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Monitor overdue loans, approved prudential classification and lawful recovery.

## 2. Users and scope
**Primary users:** Recovery officer, accountant, compliance officer.
**Dependencies:** LON, COL, GL, REG, INT (module IDs; shared contracts may be developed in parallel).
**Workflow:** Identify overdue → classify → follow up → provision → settle/enforce → close.
**Data entities:** ArrearsSnapshot; AssetClassification; Provision; RecoveryCase; Notice; WriteOff.
**Proposed screens:** Overdue dashboard; classification review; notice history; recovery case; provisions.

## 3. Business rules and boundaries
Nidhi-specific prudential rules, not generic NBFC asset classifications. Enforcement requires legally approved procedure and human review.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-REC-001 | Arrears | P0 | [US-REC-001](#us-rec-001) |
| FR-REC-002 | Asset classification | P0 | [US-REC-002](#us-rec-002) |
| FR-REC-003 | Provisioning | P0 | [US-REC-003](#us-rec-003) |
| FR-REC-004 | Recovery follow-up | P0 | [US-REC-004](#us-rec-004) |
| FR-REC-005 | Settlement/write-off | P0 | [US-REC-005](#us-rec-005) |

### US-REC-001
**Arrears** | FR-REC-001 | P0

As a recovery officer, I want to view overdue loans and amounts, so that I can prioritise follow-up.

**Acceptance criteria**

- [ ] **AC-REC-001-01:** Days past due computed from actual unpaid schedule and approved business date.
- [ ] **AC-REC-001-02:** Partial payment updates component arrears; delinquency history retained.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REC-002
**Asset classification** | FR-REC-002 | P0

As a accountant, I want to classify loans under applicable Nidhi prudential rules, so that I can report correctly.

**Acceptance criteria**

- [ ] **AC-REC-002-01:** Rule version and as-of date stored; no generic RBI 90-day assumption.
- [ ] **AC-REC-002-02:** Manual classification changes require evidence and independent review.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REC-003
**Provisioning** | FR-REC-003 | P0

As a accountant, I want to calculate required loan loss provision, so that I can recognise risk.

**Acceptance criteria**

- [ ] **AC-REC-003-01:** Approved class and basis determine provision; batch delta shown against previous balance.
- [ ] **AC-REC-003-02:** Approved posting reconciles GL; rerun idempotent.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REC-004
**Recovery follow-up** | FR-REC-004 | P0

As a recovery officer, I want to record contact, commitments and lawful notices, so that I can manage fair recovery.

**Acceptance criteria**

- [ ] **AC-REC-004-01:** Communication templates and contact access approved; time and outcome captured.
- [ ] **AC-REC-004-02:** No automatic harassment, unauthorised fees or asset seizure; disputes routed for review.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-REC-005
**Settlement/write-off** | FR-REC-005 | P0

As a director, I want to approve eligible settlement or write-off, so that I can close cases lawfully.

**Acceptance criteria**

- [ ] **AC-REC-005-01:** Authority, evidence, amount and legal policy checked; write-off distinct from debt forgiveness.
- [ ] **AC-REC-005-02:** Accounting, residual claims and collateral status reconcile and remain traceable.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Nidhi-specific classification and provisioning policy, notice templates, escalation.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
