# Corrective workflow — Company Staff And Governance

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-07-01 — Company and branch setup
**Requirement:** `WP28-FR-07-01` · **Modules:** ORG REG
As a Admin, I want to configure company and planned branches with evidence, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Company/branch.
**Visible fields and content:** Company profile/legal status, planned branch address, eligibility evidence, effective dates.
**Backend/transition:** Planned creation separate approved activation and limits.
**Next action:** View setup checklist.
**Negative/empty/stale state:** No business in unauthorized branch.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-01-01` — Show operating status, planned/active distinction, jurisdiction, evidence and required reviewer; no default production activation.
- [ ] `WP28-AC-07-01-02` — Branch activation/closure follows approved legal and operational controls; missing limits fail closed where mandatory.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-07-02 — Financial authority and handover
**Requirement:** `WP28-FR-07-02` · **Modules:** SEC AUD
As a Admin, I want to assign scoped role and transfer tasks, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S12 Staff.
**Visible fields and content:** Staff, application role, financial role, branch scope, dates, handover reason.
**Backend/transition:** Independent grants and assignment separate from historical actors.
**Next action:** View effective permissions.
**Negative/empty/stale state:** Self approval/mixed maker-checker or revoked session denied.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-02-01` — Show app role separately from maker/checker/teller grants, branch, expiry and read-only status.
- [ ] `WP28-AC-07-02-02` — Conflicting grants/self-approval denied; revocation takes effect and handover preserves requester/reviewer history.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-07-03 — Policy review and source validity
**Requirement:** `WP28-FR-07-03` · **Modules:** REG PRD DOC
As a Compliance officer, I want to review policy version and source catalogue, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S09 Policy.
**Visible fields and content:** Entity, reviewed regime/catalogue, effective dates, uploaded reviewed file.
**Backend/transition:** Independent version review/approval or rejection.
**Next action:** Inspect current policy.
**Negative/empty/stale state:** Overlap/placeholder/unverified required source blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-03-01` — Policy drawer shows reviewed sources, actual evidence digest, validity, configured terms and history; invalid URLs labelled.
- [ ] `WP28-AC-07-03-02` — Checker review binds immutable version and evidence; overlapping/self-approved or rejected version cannot activate.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-07-04 — Statutory inputs and compliance snapshot
**Requirement:** `WP28-FR-07-04` · **Modules:** REG GL
As a Maker, I want to submit supported financial facts for review, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S09 Statutory.
**Visible fields and content:** Value/period/reference date, financial facts, actual source doc, reviewer.
**Backend/transition:** Independent company-level review then snapshot calculation.
**Next action:** View snapshot and corrective links.
**Negative/empty/stale state:** Missing facts shown unavailable, not zero pass.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-04-01` — Form explains NOF, reference date, reserve and source fields; digest from actual document and approved values shown.
- [ ] `WP28-AC-07-04-02` — Company-authorized checker approves independently; snapshot computes from approved inputs and actual ledger, no false green state.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-07-05 — Unified inbox and exceptions
**Requirement:** `WP28-FR-07-05` · **Modules:** SEC REG AUD
As a Checker, I want to review all assigned requests by business reference, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S07/S08 Tasks.
**Visible fields and content:** Business ref, scope, revision, evidence, remarks and next action.
**Backend/transition:** Exact immutable review and stage authorization, no technical finalize.
**Next action:** Open origin record.
**Negative/empty/stale state:** Concurrent/stale/self approval denied.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-05-01` — Scoped queue supports search, stage, branch, expiry and source navigation; reviewer sees facts and evidence.
- [ ] `WP28-AC-07-05-02` — Return/reject records reason, new revision invalidates stale approval; conflicts and unauthorized exports denied.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-07-06 — Audit and privacy
**Requirement:** `WP28-FR-07-06` · **Modules:** AUD DOC
As a Compliance officer, I want to inspect events, review access and handle incidents, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S09 Audit/privacy.
**Visible fields and content:** Scope, actor, event, timeframe, access review/incident, reason.
**Backend/transition:** Authorized audit read/export and separate controlled privacy/incident action.
**Next action:** View timeline.
**Negative/empty/stale state:** No history overwrite or cross-tenant exposure.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-07-06-01` — Safe drill-down shows maker, checker, actual timeline and linked records; unknown history clearly marked.
- [ ] `WP28-AC-07-06-02` — Authorized review/redaction respects obligations and legal holds; audit export scoped and integrity checked.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
