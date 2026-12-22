# Shared controls, sandbox & evidence — User stories & acceptance criteria

**Phase 5 | 14 stories / 28 criteria | All NOT RUN.**

Use separate independent scoped actors, synthetic fixture, fixed business date and disposable migrated sandbox. For every denial assert no unauthorized mutation, external initiation, inappropriate approval, posting, consumption or disclosure (denial audit may append). Capture exact matching assertion, build, run, source, actor, state and financial reconciliation where applicable.

### P5-00-US01 — Enforce authenticated role and scope

**Priority:** P0 · **Journey:** J12

**As a** Security officer, **I want to** enforce authenticated role and scope, **so that** only authorized staff can view or operate exact records.

**P5-00-AC01A — Positive**

- Given: An authenticated, appropriately scoped Security officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Use Maker, Checker and auditor sessions on permitted branches and inspect exact role tasks.
- Then: Server grants only current scoped actions; viewer masked/read-only.

**Status:** NOT RUN.

**P5-00-AC01B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Direct API with foreign entity, revoked grant or tampered role.
- Then: Denied without data leak or financial change; audit denial.

**Status:** NOT RUN.

### P5-00-US02 — Isolate sandbox from production financial execution

**Priority:** P0 · **Journey:** J03

**As a** Release engineer, **I want to** isolate sandbox from production financial execution, **so that** synthetic activity can never reach live funds.

**P5-00-AC02A — Positive**

- Given: An authenticated, appropriately scoped Release engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Run sandbox with false flag, test intent and callback using synthetic adapter and network spy.
- Then: No live endpoint/credential use; mode bound to all records.

**Status:** NOT RUN.

**P5-00-AC02B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Set productionFinancialExecution=true in sandbox or send synthetic callback to prod-shaped route.
- Then: Config/route denied, zero external calls/postings; no synthetic production record.

**Status:** NOT RUN.

### P5-00-US03 — Require independent production authorization

**Priority:** P0 · **Journey:** J02/J03

**As a** Release owner, **I want to** require independent production authorization, **so that** flag alone never permits actual money movement.

**P5-00-AC03A — Positive**

- Given: An authenticated, appropriately scoped Release owner, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: In mocked deployment gate tests use production flag true plus all synthetic representations of distinct required approvals and mode.
- Then: Only production adapter selected at network mock boundary after all gate assertions; test not live authorization.

**Status:** NOT RUN.

**P5-00-AC03B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Remove any gate, use false flag, simulator payload or expired/revoked decision.
- Then: No outbound initiation; explicit reason; existing legitimate pending reconciliation preserved.

**Status:** NOT RUN.

### P5-00-US04 — Bind intent to exact financial operation

**Priority:** P0 · **Journey:** J03/J10

**As a** Payment operator, **I want to** bind intent to exact financial operation, **so that** same-member or same-amount references cannot be misused.

**P5-00-AC04A — Positive**

- Given: An authenticated, appropriately scoped Payment operator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Submit eligible exact subject/revision/amount/direction with independent approval.
- Then: Durable unique key and one matched provider reference; valid posting only after evidence.

**Status:** NOT RUN.

**P5-00-AC04B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Tamper subject, branch, destination, amount/currency or reuse approved intent.
- Then: Denied/held; no transfer, ledger or consumption for mismatched intent.

**Status:** NOT RUN.

### P5-00-US05 — Reconcile ambiguous provider outcome

**Priority:** P0 · **Journey:** J03

**As a** Payment operator, **I want to** reconcile ambiguous provider outcome, **so that** timeouts cannot cause duplicate funds movement.

**P5-00-AC05A — Positive**

- Given: An authenticated, appropriately scoped Payment operator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: SB-03 timeout after provider submission; authenticated poll/statement confirms later.
- Then: UNKNOWN hold then exact original provider ref reconciled once; one posting.

**Status:** NOT RUN.

**P5-00-AC05B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Repeat click or retry unknown without authoritative evidence.
- Then: No fresh transfer or duplicate event; hold and alert.

**Status:** NOT RUN.

### P5-00-US06 — Handle replay and order of callbacks

**Priority:** P0 · **Journey:** J03

**As a** Integration engineer, **I want to** handle replay and order of callbacks, **so that** event history and posting stay correct.

**P5-00-AC06A — Positive**

- Given: An authenticated, appropriately scoped Integration engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: SB-04/05 authentic duplicate success and delayed pending.
- Then: Durable inbox dedupe; posted status never regresses; one event/journal.

**Status:** NOT RUN.

**P5-00-AC06B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Alter same event ID payload or send incorrect signature/scope.
- Then: Conflict/denial audited; no unauthorized status regression or posting.

**Status:** NOT RUN.

### P5-00-US07 — Recover safely after provider and ledger failures

**Priority:** P0 · **Journey:** J03/J12

**As a** Accountant, **I want to** recover safely after provider and ledger failures, **so that** money is not resent after a crash.

**P5-00-AC07A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: SB-08/09 crash after confirmation before GL, then after GL before response/doc.
- Then: Recover same intent; exactly one transfer and balanced journal; retry issuance independently.

**Status:** NOT RUN.

**P5-00-AC07B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Attempt new transfer or direct mark posted during unknown state.
- Then: Denied; source and final financial reconciliation retained.

**Status:** NOT RUN.

### P5-00-US08 — Advance a deterministic sandbox calendar

**Priority:** P0 · **Journey:** J03/J06/J09

**As a** QA engineer, **I want to** advance a deterministic sandbox calendar, **so that** date-sensitive financial tests can be reproduced.

**P5-00-AC08A — Positive**

- Given: An authenticated, appropriately scoped QA engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Create disposable run with fixed clock and seed, advance approved calendar for RD and recovery scenarios.
- Then: Actual due/value/posting dates traceable, matching rerun expected effects.

**Status:** NOT RUN.

**P5-00-AC08B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Change protected company date, try reset preserved local database or control sandbox API from production.
- Then: Denied; original member and balances untouched.

**Status:** NOT RUN.

### P5-00-US09 — Protect cross-product capacity and collateral exposure

**Priority:** P0 · **Journey:** J08/J10

**As a** Finance executor, **I want to** protect cross-product capacity and collateral exposure, **so that** parallel requests cannot exceed approved bounds.

**P5-00-AC09A — Positive**

- Given: An authenticated, appropriately scoped Finance executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Under reviewed 5,000 headroom run two 3,000 deposit settlements across branches and competing pledge.
- Then: One allowable consumption, second held; no double-count reservation/posting.

**Status:** NOT RUN.

**P5-00-AC09B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Replay or stale balance between review and execute.
- Then: Canonical locked recheck prevents over-cap or double pledge; no extra events.

**Status:** NOT RUN.

### P5-00-US10 — Maintain immutable trace and privacy

**Priority:** P0 · **Journey:** J12

**As a** Auditor, **I want to** maintain immutable trace and privacy, **so that** financial events have verifiable lineage without leaking data.

**P5-00-AC10A — Positive**

- Given: An authenticated, appropriately scoped Auditor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Inspect exact quote, approval, event, journal, receipt/reversal and document digest.
- Then: Authorized scoped history and role/time preserved; redacted exports.

**Status:** NOT RUN.

**P5-00-AC10B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Try delete financial event, replace evidence or export foreign member.
- Then: Denied; no leak or hidden alteration.

**Status:** NOT RUN.

### P5-00-US11 — Migrate and restore safely

**Priority:** P0 · **Journey:** J12

**As a** Migration engineer, **I want to** migrate and restore safely, **so that** existing financial records survive Phase 5.

**P5-00-AC11A — Positive**

- Given: An authenticated, appropriately scoped Migration engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Dry-run and apply to clone of legacy data incl prior 15-share record, rerun, compare counts and journals.
- Then: No schema drift; only reviewed mapping, intact IDs and totals, reproducible backup/restore.

**Status:** NOT RUN.

**P5-00-AC11B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Ambiguous link or rerun with conflict; destructive reset attempted.
- Then: Quarantine conflict; reject protected reset; restore rehearsal verified.

**Status:** NOT RUN.

### P5-00-US12 — Require assertion-level evidence

**Priority:** P0 · **Journey:** J02/J12

**As a** QA reviewer, **I want to** require assertion-level evidence, **so that** reported passes are not mistaken for new test results.

**P5-00-AC12A — Positive**

- Given: An authenticated, appropriately scoped QA reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Link exact criterion, build, fixture, method, assertions and artifacts to a test run.
- Then: Actual result with independent reviewer; original IDs and separate reported/current status.

**Status:** NOT RUN.

**P5-00-AC12B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Upload only suite PASS or screenshot for financial criterion, copy stale build.
- Then: Remains NOT RUN/BLOCKED or evidence-review pending; not verified PASS.

**Status:** NOT RUN.

### P5-00-US13 — Monitor actionable operational incidents

**Priority:** P0 · **Journey:** J03/J12

**As a** Support engineer, **I want to** monitor actionable operational incidents, **so that** failed jobs and unknown money receive safe response.

**P5-00-AC13A — Positive**

- Given: An authenticated, appropriately scoped Support engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Inject stale callback, failed outbox, unmatched bank line and invalidated gate.
- Then: Alert contains scoped correlation and remediation, owner and severity.

**Status:** NOT RUN.

**P5-00-AC13B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Try automatic resend, fake resolution or display secrets in logs.
- Then: No new transfer/hidden issue or sensitive exposure; redacted incident.

**Status:** NOT RUN.

### P5-00-US14 — Navigate contextual accessible workspaces

**Priority:** P1 · **Journey:** J12

**As a** Staff user, **I want to** navigate contextual accessible workspaces, **so that** operations are usable on supported devices.

**P5-00-AC14A — Positive**

- Given: An authenticated, appropriately scoped Staff user, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Run role journeys at 360/768/1024/1440 px with keyboard and configured locales.
- Then: Correct member/branch/task, readable values, no clipped action, server confirmed success.

**Status:** NOT RUN.

**P5-00-AC14B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: No active scheme or stale revoked grant while screen open.
- Then: Reason and permitted route; action denied by server, no fallback.

**Status:** NOT RUN.
