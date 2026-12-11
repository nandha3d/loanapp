# Workflow PRD 01 — Members, KYC & nominees

## Existing workspace

Members & KYC; reuse CustomerMembersClient, candidate/KYC panel and existing encrypted evidence APIs.

## Target journey

Candidate → duplicate screen → evidence upload → KYC review → application → membership authorization → admission → member profile. Nominee and exit are separate requests. Show CIF and membership as different states.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-01-01 — Create a candidate

**Requirement:** WP28-FR-01-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to register a candidate with business fields and supporting files, so that I can start member onboarding without internal IDs.

**Acceptance**

- [ ] `WP28-AC-01-01-01` — Submitting valid synthetic name, phone, DOB and allowed applicant type creates one scoped candidate with a readable reference.
- [ ] `WP28-AC-01-01-02` — Duplicate/corporate/ineligible or cross-branch candidates are blocked or routed to explicit review; no membership is activated.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-01-02 — Review KYC and duplicates

**Requirement:** WP28-FR-01-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review identity evidence and duplicate matches in one task, so that I can verify eligibility independently.

**Acceptance**

- [ ] `WP28-AC-01-02-01` — Reviewer sees masked fields, scan status, evidence bytes and duplicate matches; verification stores actor, date and reason.
- [ ] `WP28-AC-01-02-02` — Rejected, quarantined, stale or missing required proof cannot produce a verified KYC result; maker cannot self-verify.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-01-03 — Admit member

**Requirement:** WP28-FR-01-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to submit a membership application using the candidate name and evidence, so that I can request admission without creating policy IDs.

**Acceptance**

- [ ] `WP28-AC-01-03-01` — The application binds candidate, member number, date and applicable checks to an immutable submission and an inbox task.
- [ ] `WP28-AC-01-03-02` — Independent approval and canonical admitMember execution activate exactly one member; invalid eligibility leaves status pending/blocked and no duplicate shares.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-01-04 — Manage nominees

**Requirement:** WP28-FR-01-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to submit nominee details and upload proof, so that I can record valid nomination instructions.

**Acceptance**

- [ ] `WP28-AC-01-04-01` — Nominee allocation, relationship, minor/guardian details and uploaded proof are validated; digest generated on server.
- [ ] `WP28-AC-01-04-02` — Independent verification preserves old revision and blocks wrong-branch retrieval or alteration of approved nomination.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-01-05 — Membership exit and claims

**Requirement:** WP28-FR-01-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review exit/claim readiness and obligations, so that I can close membership only when eligible.

**Acceptance**

- [ ] `WP28-AC-01-05-01` — Review shows outstanding shares, deposits, loans and documents with closure prerequisites.
- [ ] `WP28-AC-01-05-02` — Unresolved obligations or missing claimant proof block execution; successful exit uses existing service and retains history.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
