# PRD-MEM: Membership, KYC & nominees

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0

## 1. Purpose
Maintain a single eligible individual member record and controlled lifecycle.

## 2. Users and scope
**Primary users:** Membership officer, verifier, member, compliance officer.
**Dependencies:** ORG, SEC, SHR, DOC (module IDs; shared contracts may be developed in parallel).
**Workflow:** Application → duplicate review → KYC verification → approval → share allotment → activation → servicing/exit.
**Data entities:** Member; Application; KycDocument; Verification; Nominee; MemberStatus; Consent.
**Proposed screens:** Member registration; KYC review; member 360; register; nominee change.

## 3. Business rules and boundaries
Only eligible individual members; minors and joint holdings require specific legally approved handling; no corporate/trust membership. Do not equate nominee with owner.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-MEM-001 | Member application | P0 | [US-MEM-001](#us-mem-001) |
| FR-MEM-002 | Duplicate review | P0 | [US-MEM-002](#us-mem-002) |
| FR-MEM-003 | KYC verification | P0 | [US-MEM-003](#us-mem-003) |
| FR-MEM-004 | Membership activation | P0 | [US-MEM-004](#us-mem-004) |
| FR-MEM-005 | Nominee changes | P0 | [US-MEM-005](#us-mem-005) |
| FR-MEM-006 | Member 360 | P0 | [US-MEM-006](#us-mem-006) |
| FR-MEM-007 | Exit and claims | P0 | [US-MEM-007](#us-mem-007) |

### US-MEM-001
**Member application** | FR-MEM-001 | P0

As a membership officer, I want to capture individual details and contact information, so that I can create a complete application.

**Acceptance criteria**

- [ ] **AC-MEM-001-01:** Mandatory fields and permitted member type are validated; entity membership is blocked.
- [ ] **AC-MEM-001-02:** Draft cannot open financial products; application gets unique reference.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-002
**Duplicate review** | FR-MEM-002 | P0

As a verifier, I want to identify matching identity or contact details, so that I can avoid duplicate memberships.

**Acceptance criteria**

- [ ] **AC-MEM-002-01:** Exact identity matches and potential fuzzy matches are flagged before approval.
- [ ] **AC-MEM-002-02:** Only authorised reviewer can resolve a potential duplicate with reason; no automatic merge of financial records.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-003
**KYC verification** | FR-MEM-003 | P0

As a verifier, I want to review lawful identity and address evidence, so that I can establish eligibility.

**Acceptance criteria**

- [ ] **AC-MEM-003-01:** Document type, expiry if relevant, verification status and reviewer are captured.
- [ ] **AC-MEM-003-02:** Rejected documents block activation; sensitive identifiers are masked and access logged.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-004
**Membership activation** | FR-MEM-004 | P0

As a membership officer, I want to activate an approved member after required shares are allotted, so that I can allow eligible services.

**Acceptance criteria**

- [ ] **AC-MEM-004-01:** Activation requires approval, KYC and applicable shareholding conditions.
- [ ] **AC-MEM-004-02:** Member ID is unique company-wide; concurrent activation cannot create duplicate membership.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-005
**Nominee changes** | FR-MEM-005 | P0

As a member service officer, I want to record or update nominee instructions, so that I can support future claims.

**Acceptance criteria**

- [ ] **AC-MEM-005-01:** Nominee relationship and required proof are captured; amendments retain previous versions.
- [ ] **AC-MEM-005-02:** Sensitive changes require authenticated request and independent approval as policy requires.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-006
**Member 360** | FR-MEM-006 | P0

As a branch employee, I want to view authorised shares, deposits, loans and requests, so that I can serve members efficiently.

**Acceptance criteria**

- [ ] **AC-MEM-006-01:** Balances match underlying ledgers as of displayed time.
- [ ] **AC-MEM-006-02:** Scope restrictions and masked fields apply; member profile does not permit direct balance edits.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-MEM-007
**Exit and claims** | FR-MEM-007 | P0

As a compliance officer, I want to process resignation, death or eligible claim, so that I can settle obligations correctly.

**Acceptance criteria**

- [ ] **AC-MEM-007-01:** Exit checks outstanding liabilities, liens and share obligations; unresolved items block completion.
- [ ] **AC-MEM-007-02:** Claimant evidence, approval and accounting settlement are recorded; history is preserved.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Approved KYC proofs, age rules, joint holding rules, nomination and exit policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
