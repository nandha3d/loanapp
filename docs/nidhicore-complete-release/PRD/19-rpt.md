# PRD-RPT: Reports, dashboards & exports

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0/P1

## 1. Purpose
Provide accurate branch and company views backed by reconciled transactions.

## 2. Users and scope
**Primary users:** Director, branch manager, accountant, auditor.
**Dependencies:** GL, MEM, FD, RD, SAV, LON, TEL, REG (module IDs; shared contracts may be developed in parallel).
**Workflow:** Select authorised scope → choose cutoff → compute → drill down → export.
**Data entities:** ReportDefinition; ReportSnapshot; ExportJob; MetricDefinition.
**Proposed screens:** Management dashboard; member/deposit/loan reports; cash/finance/compliance reports.

## 3. Business rules and boundaries
Report financial position as of explicit cutoff. Do not add cash flows to balance measures. Export applies same scope as UI.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-RPT-001 | Management dashboard | P1 | [US-RPT-001](#us-rpt-001) |
| FR-RPT-002 | Operational registers | P0 | [US-RPT-002](#us-rpt-002) |
| FR-RPT-003 | Financial reports | P0 | [US-RPT-003](#us-rpt-003) |
| FR-RPT-004 | Compliance reporting | P0 | [US-RPT-004](#us-rpt-004) |
| FR-RPT-005 | Export access | P1 | [US-RPT-005](#us-rpt-005) |

### US-RPT-001
**Management dashboard** | FR-RPT-001 | P1

As a director, I want to view members, deposits, loans and cash trends, so that I can monitor business.

**Acceptance criteria**

- [ ] **AC-RPT-001-01:** Metric definition, as-of time and branch scope displayed; deposits not confused with collections.
- [ ] **AC-RPT-001-02:** Drilldown totals reconcile to source report; missing data flagged.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-RPT-002
**Operational registers** | FR-RPT-002 | P0

As a branch manager, I want to view maturity, due, collection and collateral registers, so that I can plan daily work.

**Acceptance criteria**

- [ ] **AC-RPT-002-01:** Filters by date, branch, product and status; totals match source accounts.
- [ ] **AC-RPT-002-02:** Unauthorised branches excluded even in export.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-RPT-003
**Financial reports** | FR-RPT-003 | P0

As a accountant, I want to export trial balance, ledger, P&L and balance sheet, so that I can support accounting review.

**Acceptance criteria**

- [ ] **AC-RPT-003-01:** Approved fiscal period, report mapping and cutoff used; debit and credit totals reconcile.
- [ ] **AC-RPT-003-02:** Exports reproducible from snapshot and include filters and generated time.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-RPT-004
**Compliance reporting** | FR-RPT-004 | P0

As a compliance officer, I want to review compliance metrics and filing data, so that I can prepare statutory evidence.

**Acceptance criteria**

- [ ] **AC-RPT-004-01:** Each metric links to source and rule version; exceptions shown clearly.
- [ ] **AC-RPT-004-02:** Submission-ready dataset requires authorised review and reconciliation.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-RPT-005
**Export access** | FR-RPT-005 | P1

As a auditor, I want to download authorised report safely, so that I can perform audit.

**Acceptance criteria**

- [ ] **AC-RPT-005-01:** Export permission separate from viewing where required; fields masked by role.
- [ ] **AC-RPT-005-02:** Large exports run as tracked jobs with expiry and audit record.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Metric definitions, cutoff, report formats, branch visibility, exports.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
