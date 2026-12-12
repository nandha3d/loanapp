# Corrective workflow — Member Portal Documents And Platform

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-08-01 — Member requests and grievances
**Requirement:** `WP28-FR-08-01` · **Modules:** PORT DOC
As a Member, I want to submit permitted own-account service requests, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Member service.
**Visible fields and content:** Own account, request type, description, evidence.
**Backend/transition:** Scoped service request/grievance and staff review.
**Next action:** Track actual status.
**Negative/empty/stale state:** Cross-member access denied.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-08-01-01` — Secure scoped access creates one synthetic service request/grievance linked to member and relevant account; read-only profile denies mutations.
- [ ] `WP28-AC-08-01-02` — Staff verify and approve/resolve through inbox with independent review where required; member sees actual status not false completion.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-08-02 — Member payment and statement
**Requirement:** `WP28-FR-08-02` · **Modules:** PORT PAY BNK
As a Member, I want to view activity and request permitted simulated payment, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Member payment.
**Visible fields and content:** Own eligible account, amount, opt-in, permitted synthetic channel.
**Backend/transition:** Pending until canonical confirmation and receipt; approved reversals.
**Next action:** View own statement.
**Negative/empty/stale state:** No live payment or false settlement.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-08-02-01` — Own-account opt-in statements match posted ledger; payment request remains pending until approved canonical settlement.
- [ ] `WP28-AC-08-02-02` — Cross-member replay denied; provider/legal and failure/reversal gates remain open unless truly accepted; no real-money execution.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-08-03 — Documents and notifications
**Requirement:** `WP28-FR-08-03` · **Modules:** DOC AUD
As a Maker, I want to attach documents and generate approved outputs, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Documents.
**Visible fields and content:** Purpose, actual uploaded file, approved template, consent and delivery mode.
**Backend/transition:** Scan/encrypt/verify; approved output from canonical data.
**Next action:** Inspect document.
**Negative/empty/stale state:** Quarantined/missing consent or unapproved template blocked.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-08-03-01` — Approved templates render from domain data; upload verifies scan, scope and digest, with accessible status.
- [ ] `WP28-AC-08-03-02` — Consent/opt-out and retention/holds enforced; synthetic notifications suppressed from real destinations; failed scan unavailable for approval.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-08-04 — Hosted access and reliability
**Requirement:** `WP28-FR-08-04` · **Modules:** PLT SEC AUD
As a Admin, I want to manage safe demo access and operational checks, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Hosted access.
**Visible fields and content:** Named expiring account, authorized scope, mode, recovery/health evidence.
**Backend/transition:** Secure invite/revoke; authorized deployment and actual restore drill.
**Next action:** View release status.
**Negative/empty/stale state:** No credential exposure or real execution.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-08-04-01` — Named expiring accounts, MFA, revocation, health and explicit read-only/interactive gates verified on pinned revision.
- [ ] `WP28-AC-08-04-02` — Backup/restore includes encrypted attachments, ledger fingerprints and rollback; production disabled and no existing services affected.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-08-05 — Shared workflow accessibility
**Requirement:** `WP28-FR-08-05` · **Modules:** PLT SEC RPT
As a Maker, I want to operate every routine form without technical plumbing, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S01–S12 Shared usability.
**Visible fields and content:** Contextual forms, translated labels, meaningful statuses and next action.
**Backend/transition:** Shared business UI and canonical guards across routes.
**Next action:** Continue business journey.
**Negative/empty/stale state:** No mandatory raw command/hash/decision, no inaccessible drawer.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-08-05-01` — Business labels, contextual errors, evidence upload, scope and status work across six locales and target viewports.
- [ ] `WP28-AC-08-05-02` — No required raw decision ID/hash entry; old advanced path guarded; direct requests cannot bypass checks.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
