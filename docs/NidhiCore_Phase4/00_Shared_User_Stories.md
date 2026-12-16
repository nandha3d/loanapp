# Shared readiness, security, accounting & migration — User stories & acceptance criteria

**Phase 4 | 11 stories / 22 criteria | All NOT RUN.**

Run in a disposable migrated sandbox with synthetic records, reviewed fixture terms, fixed business date, separate authorized actors and matching effective prerequisites unless the criterion specifies a missing/invalid input. For denial cases assert no unauthorized mutation, new financial event, capacity change or disclosure leak. For financial criteria capture API response, exact ledger/event references and reconciliation; for UI capture rendering and same server result. Record actual result, evidence, tester, reviewer, build, date and defects in the register.

### P4-00-US01 — See accurate Phase 4 readiness

**Priority:** P0

**As a** Product Owner, **I want to** see accurate Phase 4 readiness, **so that** I can identify the actual blocker and accountable role.

**P4-00-AC01A — Positive**

- Given: An authenticated, appropriately scoped Product Owner and a reviewed synthetic fixture at a fixed business date.
- When: Load enabled FD/RD with active schemes, savings held, lending missing reviewed terms.
- Then: Cards distinguish publication, origination and servicing; exact scope, reason, next action and production false.

**Status:** NOT RUN.

**P4-00-AC01B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Remove tax/closure/disclosure coverage for RD only.
- Then: RD affected actions held; FD unaffected where valid; no false green.

**Status:** NOT RUN.

### P4-00-US02 — Review exact product and account intent

**Priority:** P0

**As a** Checker, **I want to** review exact product and account intent, **so that** I can decide without approving another record.

**P4-00-AC02A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Submit FD v1, return and approve corrected v2; inspect task list and deep link.
- Then: Version diff and maker retained; one live task, counts match query.

**Status:** NOT RUN.

**P4-00-AC02B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Attempt v1 stale link or self-approval directly.
- Then: Denied; unchanged payload, no approval/posting.

**Status:** NOT RUN.

### P4-00-US03 — Enforce tenant and branch permissions

**Priority:** P0

**As a** Security officer, **I want to** enforce tenant and branch permissions, **so that** members and money remain isolated.

**P4-00-AC03A — Positive**

- Given: An authenticated, appropriately scoped Security officer and a reviewed synthetic fixture at a fixed business date.
- When: Sign in as branch A operator and authorized company auditor.
- Then: Only entitled scope; auditor read-only and masked sensitive fields.

**Status:** NOT RUN.

**P4-00-AC03B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try branch B/foreign company ID, revoked grant and hidden action API.
- Then: No unauthorized data/changes; denial audit.

**Status:** NOT RUN.

### P4-00-US04 — Use exact current upstream policy references

**Priority:** P0

**As a** Finance reviewer, **I want to** use exact current upstream policy references, **so that** scheme validation cannot silently fall back.

**P4-00-AC04A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer and a reviewed synthetic fixture at a fixed business date.
- When: Resolve applicable Phases 1–3 and lending inputs on business date.
- Then: Exact version/clause refs, separate capacity and reserve evaluations.

**Status:** NOT RUN.

**P4-00-AC04B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Expire limits, use future tax policy or zero-filled evidence digest.
- Then: Publication or affected command held with actual blocker; no fabricated evidence.

**Status:** NOT RUN.

### P4-00-US05 — Version and retire schemes safely

**Priority:** P0

**As a** Product Maker, **I want to** version and retire schemes safely, **so that** current catalogue and old contracts remain correct.

**P4-00-AC05A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Publish future successor and retire original at boundary.
- Then: Only one eligible version per scope/date; existing contract preserved.

**Status:** NOT RUN.

**P4-00-AC05B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Concurrent publish overlapping applicable windows.
- Then: One valid publication; conflict denied; no duplicate availability.

**Status:** NOT RUN.

### P4-00-US06 — Enforce aggregate capacity and exposure atomically

**Priority:** P0

**As a** Finance executor, **I want to** enforce aggregate capacity and exposure atomically, **so that** competing transactions cannot exceed limits.

**P4-00-AC06A — Positive**

- Given: An authenticated, appropriately scoped Finance executor and a reviewed synthetic fixture at a fixed business date.
- When: After reviewed fixture has 5,000 capacity, submit valid 3,000 deposit receipts concurrently in two branches.
- Then: One posts; other holds with recalculated remaining 2,000; reservations consumed once.

**Status:** NOT RUN.

**P4-00-AC06B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Retry confirmed receipt with conflicting amount/key or reuse another account's intent.
- Then: No duplicate posting or capacity consumption; actual error reason.

**Status:** NOT RUN.

### P4-00-US07 — Recover interrupted posting and document issuance

**Priority:** P0

**As a** Accountant, **I want to** recover interrupted posting and document issuance, **so that** retries do not corrupt financial history.

**P4-00-AC07A — Positive**

- Given: An authenticated, appropriately scoped Accountant and a reviewed synthetic fixture at a fixed business date.
- When: Interrupt after durable posting before document issuance, resume authorized pending job.
- Then: Original event/receipt returned; single certificate issued; reconciled task.

**Status:** NOT RUN.

**P4-00-AC07B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Unknown external payment outcome and duplicate callbacks.
- Then: Hold pending reconciliation; no new transfer or second journal.

**Status:** NOT RUN.

### P4-00-US08 — Reconcile financial registers and exports

**Priority:** P0

**As a** Auditor, **I want to** reconcile financial registers and exports, **so that** I can substantiate current and historical totals.

**P4-00-AC08A — Positive**

- Given: An authenticated, appropriately scoped Auditor and a reviewed synthetic fixture at a fixed business date.
- When: Compare posted subledgers with canonical GL/bank/teller and scoped as-of export.
- Then: Balanced journals, exact event refs; pending and posted separate; masked data.

**Status:** NOT RUN.

**P4-00-AC08B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: As-of prior date and unauthorized export.
- Then: No relabeling current results as prior history; no data leakage.

**Status:** NOT RUN.

### P4-00-US09 — Preserve legacy records and resolve ambiguous references

**Priority:** P0

**As a** Migration engineer, **I want to** preserve legacy records and resolve ambiguous references, **so that** existing agreements and financial balances survive upgrade.

**P4-00-AC09A — Positive**

- Given: An authenticated, appropriately scoped Migration engineer and a reviewed synthetic fixture at a fixed business date.
- When: Dry-run migration of historical contracts, existing 15-share record/nominee and legacy docs; apply reviewed mapping.
- Then: Counts/amounts reconciled; history and IDs intact; orphan queue.

**Status:** NOT RUN.

**P4-00-AC09B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Repeat migration and deliberately ambiguous policy/quote linkage.
- Then: Idempotent; quarantine conflicts; no invented approvals; rollback rehearsal restores fixture.

**Status:** NOT RUN.

### P4-00-US10 — Hand off evidenced readiness to Phase 5

**Priority:** P0

**As a** Product Owner, **I want to** hand off evidenced readiness to Phase 5, **so that** operations UAT starts from known configuration.

**P4-00-AC10A — Positive**

- Given: An authenticated, appropriately scoped Product Owner and a reviewed synthetic fixture at a fixed business date.
- When: Complete applicable module tests and assemble scoped manifest.
- Then: Build, versions, test evidence and open blockers; separate sandbox and production state.

**Status:** NOT RUN.

**P4-00-AC10B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Remove evidence for a mandatory criterion or record open critical defect.
- Then: Hold enabled capability; NOT RUN/FAIL visible; no production GO.

**Status:** NOT RUN.

### P4-00-US11 — Use accessible contextual navigation

**Priority:** P1

**As a** Staff user, **I want to** use accessible contextual navigation, **so that** tasks are usable in supported locales and screen sizes.

**P4-00-AC11A — Positive**

- Given: An authenticated, appropriately scoped Staff user and a reviewed synthetic fixture at a fixed business date.
- When: Open member action, review inbox, reports at 1440/1024/768/360 px and use keyboard.
- Then: Exact subject/role/date retained; no clipped primary action; locale labels clear.

**Status:** NOT RUN.

**P4-00-AC11B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: No eligible product or role revoked while screen open.
- Then: Actionable reason, correct owning route, server denial on stale mutation.

**Status:** NOT RUN.
