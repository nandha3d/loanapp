# Workflow PRD 07 — Company, staff, policies & governance

## Existing workspace

Company & Branches, Staff & Authority, Compliance & Reports. Advanced administration remains separate.

## Target journey

Configure entity → approved operating/branch limits → named staff authority → review active policy → approve statutory input → snapshot → monitor exceptions. Ordinary operations use existing policy; no repeated policy creation.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-07-01 — Company and branch setup

**Requirement:** WP28-FR-07-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Admin, I want to configure company and planned branches with evidence, so that I can prepare an eligible branch.

**Acceptance**

- [ ] `WP28-AC-07-01-01` — Show operating status, planned/active distinction, jurisdiction, evidence and required reviewer; no default production activation.
- [ ] `WP28-AC-07-01-02` — Branch activation/closure follows approved legal and operational controls; missing limits fail closed where mandatory.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-07-02 — Financial authority and handover

**Requirement:** WP28-FR-07-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Admin, I want to assign scoped role and transfer tasks, so that I can maintain separation of duties.

**Acceptance**

- [ ] `WP28-AC-07-02-01` — Show app role separately from maker/checker/teller grants, branch, expiry and read-only status.
- [ ] `WP28-AC-07-02-02` — Conflicting grants/self-approval denied; revocation takes effect and handover preserves requester/reviewer history.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-07-03 — Policy review and source validity

**Requirement:** WP28-FR-07-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Compliance officer, I want to review policy version and source catalogue, so that I can understand the actual regulatory basis.

**Acceptance**

- [ ] `WP28-AC-07-03-01` — Policy drawer shows reviewed sources, actual evidence digest, validity, configured terms and history; invalid URLs labelled.
- [ ] `WP28-AC-07-03-02` — Checker review binds immutable version and evidence; overlapping/self-approved or rejected version cannot activate.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-07-04 — Statutory inputs and compliance snapshot

**Requirement:** WP28-FR-07-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to submit supported financial facts for review, so that I can identify missing compliance prerequisites.

**Acceptance**

- [ ] `WP28-AC-07-04-01` — Form explains NOF, reference date, reserve and source fields; digest from actual document and approved values shown.
- [ ] `WP28-AC-07-04-02` — Company-authorized checker approves independently; snapshot computes from approved inputs and actual ledger, no false green state.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-07-05 — Unified inbox and exceptions

**Requirement:** WP28-FR-07-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review all assigned requests by business reference, so that I can authorize or return work from one place.

**Acceptance**

- [ ] `WP28-AC-07-05-01` — Scoped queue supports search, stage, branch, expiry and source navigation; reviewer sees facts and evidence.
- [ ] `WP28-AC-07-05-02` — Return/reject records reason, new revision invalidates stale approval; conflicts and unauthorized exports denied.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-07-06 — Audit and privacy

**Requirement:** WP28-FR-07-06 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Compliance officer, I want to inspect events, review access and handle incidents, so that I can trace actions and protect information.

**Acceptance**

- [ ] `WP28-AC-07-06-01` — Safe drill-down shows maker, checker, actual timeline and linked records; unknown history clearly marked.
- [ ] `WP28-AC-07-06-02` — Authorized review/redaction respects obligations and legal holds; audit export scoped and integrity checked.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
