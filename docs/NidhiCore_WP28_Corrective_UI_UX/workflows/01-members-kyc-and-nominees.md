# Corrective workflow — Members Kyc And Nominees

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-01-01 — Create a candidate
**Requirement:** `WP28-FR-01-01` · **Modules:** MEM
As a Maker, I want to register a candidate with business fields and supporting files, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S02 Candidate wizard.
**Visible fields and content:** Name, DOB, phone, address, permitted applicant type; duplicate matches.
**Backend/transition:** Candidate draft only; candidate ref generated.
**Next action:** Review KYC.
**Negative/empty/stale state:** Duplicate/ineligible → actionable block; no member activation.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-01-01-01` — Submitting valid synthetic name, phone, DOB and allowed applicant type creates one scoped candidate with a readable reference.
- [ ] `WP28-AC-01-01-02` — Duplicate/corporate/ineligible or cross-branch candidates are blocked or routed to explicit review; no membership is activated.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-01-02 — Review KYC and duplicates
**Requirement:** `WP28-FR-01-02` · **Modules:** MEM DOC
As a Checker, I want to review identity evidence and duplicate matches in one task, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S02 KYC review.
**Visible fields and content:** Masked identity, document type, actual file, scan state, duplicate comparison.
**Backend/transition:** Independent evidence verification linked to candidate.
**Next action:** Continue membership.
**Negative/empty/stale state:** Quarantine/reject/stale → return; no auto-verification.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-01-02-01` — Reviewer sees masked fields, scan status, evidence bytes and duplicate matches; verification stores actor, date and reason.
- [ ] `WP28-AC-01-02-02` — Rejected, quarantined, stale or missing required proof cannot produce a verified KYC result; maker cannot self-verify.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-01-03 — Admit member
**Requirement:** `WP28-FR-01-03` · **Modules:** MEM REG
As a Maker, I want to submit a membership application using the candidate name and evidence, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S02 Membership admission.
**Visible fields and content:** Candidate ref, member number generated, approved eligibility and effective date.
**Backend/transition:** Canonical admission after independent review.
**Next action:** Subscribe shares.
**Negative/empty/stale state:** Pending KYC or stale policy blocks admission.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-01-03-01` — The application binds candidate, member number, date and applicable checks to an immutable submission and an inbox task.
- [ ] `WP28-AC-01-03-02` — Independent approval and canonical admitMember execution activate exactly one member; invalid eligibility leaves status pending/blocked and no duplicate shares.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-01-04 — Manage nominees
**Requirement:** `WP28-FR-01-04` · **Modules:** MEM DOC
As a Maker, I want to submit nominee details and upload proof, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S02/S03 Nominees.
**Visible fields and content:** Member, nominee name, relationship, DOB, allocation, proof as required.
**Backend/transition:** Versioned nominee proposal and independent verification.
**Next action:** View verified nominees.
**Negative/empty/stale state:** Invalid allocation or missing required proof → correct.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-01-04-01` — Nominee allocation, relationship, minor/guardian details and uploaded proof are validated; digest generated on server.
- [ ] `WP28-AC-01-04-02` — Independent verification preserves old revision and blocks wrong-branch retrieval or alteration of approved nomination.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-01-05 — Membership exit and claims
**Requirement:** `WP28-FR-01-05` · **Modules:** MEM SHR
As a Checker, I want to review exit/claim readiness and obligations, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S03 Exit/claim.
**Visible fields and content:** Member, exit/claim type, claimant proof, outstanding obligations and holdings.
**Backend/transition:** Review and permitted exit/claim execution; preserve history.
**Next action:** View settlement status.
**Negative/empty/stale state:** Lien/outstanding liability or unresolved claimant blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-01-05-01` — Review shows outstanding shares, deposits, loans and documents with closure prerequisites.
- [ ] `WP28-AC-01-05-02` — Unresolved obligations or missing claimant proof block execution; successful exit uses existing service and retains history.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
