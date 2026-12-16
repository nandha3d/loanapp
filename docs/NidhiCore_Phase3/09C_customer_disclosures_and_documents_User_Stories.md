# Customer Disclosures & Documents — User Stories & Acceptance Criteria

**Phase 3 · P0 · All criteria NOT RUN.** Run using separate scoped Maker and Checker sessions, migrated disposable sandbox, fixed business date and reviewed synthetic evidence. Preserve source records. For each denied mutation assert no protected data or journal changed. Record actual outputs, build, tester, reviewer, evidence and defects in the register.

### P3-09C-US01 — Manage document categories and required notices

**As a** Compliance Maker, **I want to** manage document categories and required notices, **so that** each scheme uses complete reviewed content.

**P3-09C-AC01A — Positive**

- Given: an authorized Compliance Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Create FD application, terms, receipt and certificate templates with clause references.
- Then: Required types and applicability displayed.

**P3-09C-AC01B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Omit a required notice or use placeholder source.
- Then: Publication held with missing requirement.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US02 — Preview versioned templates with canonical variables

**As a** Maker, **I want to** preview versioned templates with canonical variables, **so that** printed data matches the contract.

**P3-09C-AC02A — Positive**

- Given: an authorized Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Render synthetic 50000 FD using approved variable mappings.
- Then: Correct principal, rate, dates, company and member data.

**P3-09C-AC02B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Inject HTML/script or reference undefined required variable.
- Then: Escape/reject and block publication if incomplete.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US03 — Approve accurate language versions

**As a** Localization reviewer, **I want to** approve accurate language versions, **so that** member can understand terms.

**P3-09C-AC03A — Positive**

- Given: an authorized Localization reviewer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Review Tamil and English revisions for same approved content.
- Then: Locale and review status recorded.

**P3-09C-AC03B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Use unapproved translation or silently substitute wrong language.
- Then: Hold or explicit approved fallback with member confirmation.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US04 — Approve exact document revision

**As a** Checker, **I want to** approve exact document revision, **so that** template changes are controlled.

**P3-09C-AC04A — Positive**

- Given: an authorized Checker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Independently approve draft with legal review evidence.
- Then: Immutable approved version and reviewer history.

**P3-09C-AC04B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Self-approve or change content after submission.
- Then: Denied; no effective template change.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US05 — Capture exact member acknowledgement

**As a** Member service Maker, **I want to** capture exact member acknowledgement, **so that** accepted terms are provable.

**P3-09C-AC05A — Positive**

- Given: an authorized Member service Maker and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Show approved rendered quote and record consent method/evidence.
- Then: Store exact artifact hash, member and revision.

**P3-09C-AC05B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Submit only boolean or reuse another account acknowledgement.
- Then: Reject/hold where evidence required.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US06 — Revalidate acceptance when terms change

**As a** Executor, **I want to** revalidate acceptance when terms change, **so that** member is not bound to unaccepted terms.

**P3-09C-AC06A — Positive**

- Given: an authorized Executor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Change material rate/tenure before funding and regenerate terms.
- Then: Old consent marked stale; new acknowledgement required.

**P3-09C-AC06B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Execute with old acknowledged quote.
- Then: Reject before financial posting.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US07 — Preserve historic accepted documents

**As a** Auditor, **I want to** preserve historic accepted documents, **so that** new templates do not change old contracts.

**P3-09C-AC07A — Positive**

- Given: an authorized Auditor and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Publish V2 and retrieve V1 accepted artifact.
- Then: Original bytes/version unchanged; new applications use V2.

**P3-09C-AC07B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Replace stored V1 with V2 or edit accepted evidence.
- Then: Denied; audit preserved.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US08 — Issue and retrieve certificate safely

**As a** Authorized staff, **I want to** issue and retrieve certificate safely, **so that** only valid events produce documents.

**P3-09C-AC08A — Positive**

- Given: an authorized Authorized staff and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Issue after approved funded deposit; download as authorized member/staff.
- Then: Unique serial, correct contract and visible sandbox watermark.

**P3-09C-AC08B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Retry issuance or request another member file.
- Then: Return same document or deny access; no duplicate serial.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

### P3-09C-US09 — Reissue or cancel through authorized workflow

**As a** Document officer, **I want to** reissue or cancel through authorized workflow, **so that** original issuance remains traceable.

**P3-09C-AC09A — Positive**

- Given: an authorized Document officer and the applicable scoped fixture, reviewed evidence and effective prerequisites.
- When: Approve documented replacement and link superseded original.
- Then: Both versions retained; verification shows status.

**P3-09C-AC09B — Negative / boundary**

- Given: the same business context with the stated invalid or boundary condition.
- When: Cancel without authority or delete original.
- Then: Denied; no loss of audit.

**Verification:** Capture rendered state, API result and persisted state/history; reconcile amounts and journal for financial cases. **Status: NOT RUN.**

