# PRD-DOC: Documents, templates & notifications

**Version:** 1.0 | **Status:** Draft — client and domain approval pending | **Date:** 2026-12-08
**Priority:** P0/P1

## 1. Purpose
Issue controlled documents and communicate permitted service messages.

## 2. Users and scope
**Primary users:** Operations manager, compliance officer, member service officer.
**Dependencies:** SEC, MEM, PAY, LON (module IDs; shared contracts may be developed in parallel).
**Workflow:** Approve template → generate from source → issue → retain → send permitted notice.
**Data entities:** TemplateVersion; Document; Attachment; Delivery; Consent; Notification.
**Proposed screens:** Template editor; document preview; member attachments; notification log.

## 3. Business rules and boundaries
No unsolicited public deposit marketing. Communications require approved template, lawful channel and appropriate preferences; preserve required disclosures.

Common controls: [Master PRD](../01-master-prd.md), [Financial contracts](../02-financial-contracts.md), [Regulatory catalogue](../03-regulatory-catalogue.md). All monetary actions use approved accounting mappings, effective-date rules, scoped access, audit and duplicate protection where applicable.

## 4. Functional requirements and user stories

| Requirement | Capability | Priority | User story |
|---|---|---|---|
| FR-DOC-001 | Document generation | P0 | [US-DOC-001](#us-doc-001) |
| FR-DOC-002 | Evidence storage | P0 | [US-DOC-002](#us-doc-002) |
| FR-DOC-003 | Template approval | P0 | [US-DOC-003](#us-doc-003) |
| FR-DOC-004 | Reminders | P1 | [US-DOC-004](#us-doc-004) |
| FR-DOC-005 | Grievance evidence | P0 | [US-DOC-005](#us-doc-005) |

### US-DOC-001
**Document generation** | FR-DOC-001 | P0

As a member service officer, I want to generate receipts, certificates, passbooks and agreements, so that I can provide reliable records.

**Acceptance criteria**

- [ ] **AC-DOC-001-01:** Approved template/version and source transaction snapshot used; mandatory disclosures present.
- [ ] **AC-DOC-001-02:** Document ID and checksum recorded; reprint does not create new financial transaction.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-DOC-002
**Evidence storage** | FR-DOC-002 | P0

As a compliance officer, I want to store KYC, approvals and loan documents securely, so that I can support audits.

**Acceptance criteria**

- [ ] **AC-DOC-002-01:** File type/size validation, malware scan and access scope applied.
- [ ] **AC-DOC-002-02:** Download links short-lived; sensitive access logged; retention and legal hold enforced.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-DOC-003
**Template approval** | FR-DOC-003 | P0

As a operations manager, I want to approve branded English/Tamil templates, so that I can standardise member communications.

**Acceptance criteria**

- [ ] **AC-DOC-003-01:** Draft preview has placeholders and language review; authorised approval required.
- [ ] **AC-DOC-003-02:** Existing issued documents preserve old version.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-DOC-004
**Reminders** | FR-DOC-004 | P1

As a member service officer, I want to send approved maturity and instalment reminders, so that I can help members stay informed.

**Acceptance criteria**

- [ ] **AC-DOC-004-01:** Notification uses verified contact, permitted channel and applicable preferences.
- [ ] **AC-DOC-004-02:** Duplicate batch messages prevented; delivery failure logged without altering financial status.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

### US-DOC-005
**Grievance evidence** | FR-DOC-005 | P0

As a compliance officer, I want to retain communication and service history, so that I can resolve disputes.

**Acceptance criteria**

- [ ] **AC-DOC-005-01:** Access restricted; audit events link to case and member.
- [ ] **AC-DOC-005-02:** Retention and redaction policy applied without deleting required financial history.

**Evidence:** test result, relevant record IDs, and ledger/audit reconciliation where applicable.

## 5. Failure handling and permissions

Validate authorization, lifecycle state, approved configuration and dependencies before mutation. Return a reason and correlation reference on failure. Reject conflicting concurrent requests or refresh stale quotes. For external payments, keep unknown outcomes pending until reconciled. Log attempted restricted actions without recording unnecessary sensitive data.

## 6. Success measures and release acceptance

- All applicable acceptance criteria pass with recorded evidence, including negative and concurrency cases.
- Operational users validate workflow and screens with representative test data; finance and compliance sign off applicable outputs.
- All reconciliations and relevant access controls pass; unresolved critical defects prevent release.

## 7. Client decisions and exclusions

**Confirm before implementation:** Languages, branding, certificate disclosures, signature authority, SMS/email/WhatsApp policy.

No undocumented business rules, unapproved integrations, or features outside the master scope are included. Optional capabilities are activated only after approval.

## 8. Sign-off

| Owner | Decision | Date / evidence |
|---|---|---|
| Product owner | Pending | |
| Business owner | Pending | |
| CA/CS (where relevant) | Pending | |
| QA lead | Pending | |
