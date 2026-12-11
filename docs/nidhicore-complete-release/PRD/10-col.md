# PRD-COL: Collateral valuation, pledge & custody

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Maintain chain of custody and enforce permitted collateral constraints.

## 2. Users and scope
**Primary users:** Gold appraiser, loan officer, vault custodian, compliance officer.
**Dependencies:** LON, SEC, REG, DOC (module IDs; shared contracts may be developed in parallel).
**Workflow:** Capture security → value → approve → pledge → store → inspect → release/recovery.
**Data entities:** Collateral; CollateralItem; Valuation; Pledge; VaultLocation; CustodyEvent.
**Proposed screens:** Gold valuation; property/security detail; pledge packet; vault inventory; release queue.

## 3. Business rules and boundaries
Only Rule 15 permitted security; legal type-specific limits and tenure take precedence over internal LTV. Collateral cannot be released based on a pending payment.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-COL-001 | Gold/silver valuation | P0 | [US-COL-001](#us-col-001) |
| FR-COL-002 | Other security | P0 | [US-COL-002](#us-col-002) |
| FR-COL-003 | Pledge and vault | P0 | [US-COL-003](#us-col-003) |
| FR-COL-004 | Custody movement | P0 | [US-COL-004](#us-col-004) |
| FR-COL-005 | Revaluation | P0 | [US-COL-005](#us-col-005) |
| FR-COL-006 | Release | P0 | [US-COL-006](#us-col-006) |
| FR-COL-007 | Recovery disposal | P0 | [US-COL-007](#us-col-007) |

### US-COL-001
**Gold/silver valuation** | FR-COL-001 | P0

As a appraiser, I want to record item weights, purity, deductions and reference rate, so that I can derive defensible value.

**Acceptance criteria**

- [ ] **AC-COL-001-01:** Gross/net weights and purity validated; rate source and valuation timestamp recorded.
- [ ] **AC-COL-001-02:** Loanable amount applies approved legal and internal caps; manual override requires evidence and approval.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-002
**Other security** | FR-COL-002 | P0

As a loan officer, I want to record property or permitted financial security, so that I can validate security eligibility.

**Acceptance criteria**

- [ ] **AC-COL-002-01:** Type-specific evidence, value, ownership and maturity/encumbrance checks required.
- [ ] **AC-COL-002-02:** Ineligible security cannot be pledged; duplicate active pledge is blocked or reviewed per approved rule.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-003
**Pledge and vault** | FR-COL-003 | P0

As a vault custodian, I want to seal and register collateral packet, so that I can track physical assets.

**Acceptance criteria**

- [ ] **AC-COL-003-01:** Unique packet/barcode, item list and vault location recorded.
- [ ] **AC-COL-003-02:** Dual custody acceptance required; disbursement blocked until pledge/custody verified.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-004
**Custody movement** | FR-COL-004 | P0

As a vault custodian, I want to record transfer or inspection, so that I can maintain chain of custody.

**Acceptance criteria**

- [ ] **AC-COL-004-01:** Each movement has source, destination, time and responsible staff.
- [ ] **AC-COL-004-02:** Inventory discrepancies create exceptions; cannot silently edit prior event.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-005
**Revaluation** | FR-COL-005 | P0

As a appraiser, I want to record updated valuation, so that I can monitor coverage.

**Acceptance criteria**

- [ ] **AC-COL-005-01:** New valuation retains original and approved source.
- [ ] **AC-COL-005-02:** Coverage breach triggers review rather than automatic seizure or unauthorised charges.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-006
**Release** | FR-COL-006 | P0

As a vault custodian, I want to release collateral after authorised settlement, so that I can return member property safely.

**Acceptance criteria**

- [ ] **AC-COL-006-01:** Loan settlement or legally approved substitution verified; independent release approval and recipient evidence required.
- [ ] **AC-COL-006-02:** Packet cannot be released twice; custody history remains intact.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-COL-007
**Recovery disposal** | FR-COL-007 | P0

As a compliance officer, I want to record legally approved enforcement or auction, so that I can account for proceeds and member rights.

**Acceptance criteria**

- [ ] **AC-COL-007-01:** Notice evidence, waiting period and approval checked per policy; no automatic disposal solely from arrears.
- [ ] **AC-COL-007-02:** Proceeds allocation, surplus/refund and shortfall reconcile to loan and ledger.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Permitted collateral, appraisal formula, rate source, LTV, custody and auction procedure.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
