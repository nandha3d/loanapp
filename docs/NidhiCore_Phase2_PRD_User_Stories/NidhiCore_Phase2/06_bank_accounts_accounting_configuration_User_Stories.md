# 06. Bank accounts & accounting configuration — User stories & acceptance criteria

**PRD:** [06_bank_accounts_accounting_configuration_PRD.md](06_bank_accounts_accounting_configuration_PRD.md) · **Priority:** P0 · **Status:** NOT RUN

Each story has a positive and a negative/boundary criterion. Use independent authorized sessions, migrated disposable sandbox and actual persisted data. Record actual output, tester/reviewer, build, business date, evidence and defects. For rejected writes assert protected records and journals unchanged. Where prerequisite is unavailable, record BLOCKED rather than forcing a pass.

### P2-06-US01 — Register a company-owned bank account

**As a** Finance Maker, **I want to** register a company-owned bank account, **so that** settlements route to verified company infrastructure.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC01A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Propose synthetic bank account with branch/company scope, masked display, IFSC/reference, currency, evidence and intended ledger mapping; Checker approves.
- **Then:** Account active only when effective and verified; masked in normal UI; exact ledger link recorded.

**P2-06-AC01B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Duplicate account in conflicting scope, invalid identifier, personal/unverified ownership or self-approval.
- **Then:** Blocked; no enabled payment route.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US02 — Configure canonical chart of accounts

**As a** Finance officer, **I want to** configure canonical chart of accounts, **so that** all transaction types post to consistent ledgers.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC02A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Inspect required account mapping catalogue, create authorized missing mappings, validate bank, cash, share and liability roles.
- **Then:** Required mappings unique, correct account types, scope and effective revision; report 17/17 only when validated against current catalogue.

**P2-06-AC02B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Map bank asset to income, remove a used account or use another company ledger.
- **Then:** Reject invalid mapping; existing history intact.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US03 — Import reconciled opening balances

**As a** Finance Maker, **I want to** import reconciled opening balances, **so that** new setup does not invent historical money.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC03A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Import balanced synthetic opening snapshot at approved cutover date including detailed subledger reconciliation; review independently and post once.
- **Then:** Trial balance balances, source balances reconcile, opening event traceable; zero-balance startup explicit.

**P2-06-AC03B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Unbalanced import, missing member subledger, repeated import or conflicting existing ledger.
- **Then:** No posting until reconciled; idempotent replay; no duplicate balances.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US04 — Manage accounting periods and working dates

**As an** Accountant, **I want to** manage accounting periods and working dates, **so that** transactions respect authorized value dates.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC04A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Propose/open permitted fiscal period, choose approved business date and review working-day calendar; view period state.
- **Then:** Open status derived from effective record; date/branch constraints visible.

**P2-06-AC04B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Backdate posting into closed period or silently reopen a locked period.
- **Then:** Denied; governed correction/reopening route offered only if permitted.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US05 — Import or simulate statement evidence

**As a** Bank operations Maker, **I want to** import or simulate statement evidence, **so that** incoming and outgoing payments can be reconciled.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC05A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Use sandbox-only CSV date,reference,debit,credit; stage credit ₹150 with opening 0 and closing 150; attach exact account/period.
- **Then:** Validated draft, balanced statement, digest computed server-side; no journal or account credit merely from import.

**P2-06-AC05B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Invalid column/date, both debit/credit positive, unbalanced totals, duplicate statement/line or live data in synthetic flow.
- **Then:** Rejected or duplicate flagged; nothing posted.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US06 — Confirm bank evidence

**As an** Independent Checker, **I want to** confirm bank evidence, **so that** only reviewed settlement lines may be consumed.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC06A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Inspect staged statement and transaction reference; confirm exact revision with notes.
- **Then:** Confirmed unconsumed evidence eligible for matching; reviewer recorded; still no payment journal.

**P2-06-AC06B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Confirm own upload, changed statement hash or quarantined evidence.
- **Then:** Denied; line cannot be consumed.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US07 — Match a payment to its exact transaction

**As an** Authorized executor, **I want to** match a payment to its exact transaction, **so that** the same money cannot fund two applications.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC07A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Match approved ₹150 share subscription to confirmed credit using tenant, scope, account, date, direction, amount and exact funding reference; execute.
- **Then:** One canonical journal/event and receipt; consumed settlement linked to exact transaction and workflow.

**P2-06-AC07B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Match wrong member/application, amount, direction, account, expired auth or already-used line; retry concurrently.
- **Then:** Wrong matches blocked; valid replay returns original; no duplicate posting.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US08 — Configure cash drawer and open teller session

**As a** Teller supervisor, **I want to** configure cash drawer and open teller session, **so that** cash handling is attributable and constrained.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC08A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Assign authorized teller and drawer; independently approve limits, reconcile opening cash and open one session for business date.
- **Then:** Session has opening balance, custodian and limits; cash actions enabled only when permitted.

**P2-06-AC08B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Use another teller drawer, closed session, excess cash limit or concurrent duplicate open.
- **Then:** Denied; no unauthorized cash movement.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US09 — Record cash transfers under dual control

**As a** Teller and vault custodian, **I want to** record cash transfers under dual control, **so that** physical custody and ledger agree.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC09A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Request permitted cash transfer between teller and vault; counterpart reviews and acknowledges; reconcile both balances.
- **Then:** Distinct custody events and balanced ledger movement; pending transfer visible until completed.

**P2-06-AC09B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Self-confirm, exceed available balance, repeat transfer or close with transfer pending.
- **Then:** Denied/held; no duplicate cash posting.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US10 — Reconcile bank and cash and close business day

**As a** Finance reviewer, **I want to** reconcile bank and cash and close business day, **so that** unexplained differences cannot be hidden.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC10A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Compare physical count, teller ledger, bank evidence, exceptions and pending transfers; independent close after resolution.
- **Then:** Close records counts, expected cash, variance treatment and reviewer; period/day restrictions effective.

**P2-06-AC10B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Introduce unexplained shortage, outstanding transfer or unresolved settlement.
- **Then:** Close held; variance correction requires authorized recorded process, not manual balance edit.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US11 — Review ledger journals and corrections

**As an** Accountant, **I want to** review ledger journals and corrections, **so that** accounting stays auditable.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC11A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** After authorized synthetic FD funding ₹50,000, inspect balanced journal and source; reverse an erroneous posting using permitted linked correction.
- **Then:** Bank debit and FD liability credit (canonical equivalents); original remains immutable; reversal linked, balances reconcile.

**P2-06-AC11B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Edit posted amount directly or reverse twice/into forbidden period.
- **Then:** Denied; no silent edits or double reversal.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US12 — Inspect trial balance and reconciliation reports

**As a** Finance / auditor, **I want to** inspect trial balance and reconciliation reports, **so that** company and branches reconcile at a selected date.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC12A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Load trial balance, cash/bank book and reconciliation for approved date; compare branch sums to company total including interbranch elimination/mappings as applicable.
- **Then:** Debit equals credit, reported scope/as-of date correct; source IDs traceable, approved exports available.

**P2-06-AC12B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Request unauthorized branch, stale snapshot labeled current or export sensitive bank numbers.
- **Then:** Denied or explicitly stale; masked output and logged access.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.

### P2-06-US13 — Evaluate settlement readiness separately by channel

**As an** Operations lead, **I want to** evaluate settlement readiness separately by channel, **so that** a green bank card cannot imply cash readiness.

**Priority:** P0 · **Status:** NOT RUN

**P2-06-AC13A — Positive**

- **Given:** Applicable scoped fixture, independent authorized roles and prerequisites described in the PRD.
- **When:** Open readiness with bank active and complete COA but no open teller session; inspect bank versus cash path.
- **Then:** Bank configuration and current channel readiness separate; correct responsible role/next action; no global false pass.

**P2-06-AC13B — Negative / boundary**

- **Given:** Relevant protected records and invalid or boundary condition.
- **When:** Disable bank route or close accounting period after readiness evaluation and try execute.
- **Then:** Server rechecks and blocks affected execution; readiness invalidated.

Verification: capture rendered result, API outcome and persisted state/audit assertions. For monetary actions reconcile settlement, register/subledger and balanced journal; for rejected writes prove no unauthorized mutation.
