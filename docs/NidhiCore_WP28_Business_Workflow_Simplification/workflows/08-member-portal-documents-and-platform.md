# Workflow PRD 08 — Member portal, documents & platform

## Existing workspace

Member self-service and shared platform; native app and live providers remain separate.

## Target journey

Member login → own account → statement or permitted request → staff inbox → approved resolution → updated member status. Document upload → quarantine/scan → authorized access → retention. Hosted environment remains sandbox.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-08-01 — Member requests and grievances

**Requirement:** WP28-FR-08-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Member, I want to submit permitted own-account service requests, so that I can receive a trackable response.

**Acceptance**

- [ ] `WP28-AC-08-01-01` — Secure scoped access creates one synthetic service request/grievance linked to member and relevant account; read-only profile denies mutations.
- [ ] `WP28-AC-08-01-02` — Staff verify and approve/resolve through inbox with independent review where required; member sees actual status not false completion.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-08-02 — Member payment and statement

**Requirement:** WP28-FR-08-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Member, I want to view activity and request permitted simulated payment, so that I can distinguish initiated from settled payment.

**Acceptance**

- [ ] `WP28-AC-08-02-01` — Own-account opt-in statements match posted ledger; payment request remains pending until approved canonical settlement.
- [ ] `WP28-AC-08-02-02` — Cross-member replay denied; provider/legal and failure/reversal gates remain open unless truly accepted; no real-money execution.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-08-03 — Documents and notifications

**Requirement:** WP28-FR-08-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to attach documents and generate approved outputs, so that I can avoid manual hashes and unsafe files.

**Acceptance**

- [ ] `WP28-AC-08-03-01` — Approved templates render from domain data; upload verifies scan, scope and digest, with accessible status.
- [ ] `WP28-AC-08-03-02` — Consent/opt-out and retention/holds enforced; synthetic notifications suppressed from real destinations; failed scan unavailable for approval.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-08-04 — Hosted access and reliability

**Requirement:** WP28-FR-08-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Admin, I want to manage safe demo access and operational checks, so that I can release a stable preview.

**Acceptance**

- [ ] `WP28-AC-08-04-01` — Named expiring accounts, MFA, revocation, health and explicit read-only/interactive gates verified on pinned revision.
- [ ] `WP28-AC-08-04-02` — Backup/restore includes encrypted attachments, ledger fingerprints and rollback; production disabled and no existing services affected.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-08-05 — Shared workflow accessibility

**Requirement:** WP28-FR-08-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to operate every routine form without technical plumbing, so that I can complete tasks in my preferred language.

**Acceptance**

- [ ] `WP28-AC-08-05-01` — Business labels, contextual errors, evidence upload, scope and status work across six locales and target viewports.
- [ ] `WP28-AC-08-05-02` — No required raw decision ID/hash entry; old advanced path guarded; direct requests cannot bypass checks.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
