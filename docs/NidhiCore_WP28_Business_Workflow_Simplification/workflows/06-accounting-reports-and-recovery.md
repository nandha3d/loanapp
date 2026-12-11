# Workflow PRD 06 — Accounting, financial reports & recovery

## Existing workspace

Accounting & Tally; Compliance report catalogue and recovery exports; reuse ledger, voucher, statement, period and recovery services.

## Target journey

Choose accounting date and scope → preview actual balances → inspect journal → propose controlled voucher/batch → approve → post → reconcile → statements/export. Recovery work requests use actual loan and approved aging.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-06-01 — Manual voucher

**Requirement:** WP28-FR-06-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Accountant, I want to prepare balanced voucher from accounts and reason, so that I can correct accounting with approval.

**Acceptance**

- [ ] `WP28-AC-06-01-01` — Form validates debit/credit, period, branch, evidence and approved chart; preview shows posting.
- [ ] `WP28-AC-06-01-02` — Independent approval uses canonical ledger once; unbalanced or unauthorized voucher denied.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-06-02 — Period closing and accrual

**Requirement:** WP28-FR-06-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Accountant, I want to review closing and interest batch before execution, so that I can reconcile and close safely.

**Acceptance**

- [ ] `WP28-AC-06-02-01` — Preview shows outstanding tasks, reconciliation exceptions, proposed accrual and period impact.
- [ ] `WP28-AC-06-02-02` — Actual services execute authorized batch/year close with idempotency and measurable results; no record-only completion.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-06-03 — Statements and reports

**Requirement:** WP28-FR-06-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Accountant, I want to open reports by scope/date and drill into records, so that I can explain actual financial position.

**Acceptance**

- [ ] `WP28-AC-06-03-01` — Trial balance, statements and reports derive from authorized source and display as-of date, current-only restrictions and reconciliation.
- [ ] `WP28-AC-06-03-02` — Exports preserve scope, masking, watermarks and audit; sign-off required is not displayed as signed.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-06-04 — Recovery and provisioning

**Requirement:** WP28-FR-06-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review overdue accounts and proposed recovery actions, so that I can monitor risk and approve corrections.

**Acceptance**

- [ ] `WP28-AC-06-04-01` — Show actual aging, asset class, provisioning, historical basis and proposed settlement/write-off impact.
- [ ] `WP28-AC-06-04-02` — Independent authorization and canonical posting retain history; incorrect accounting or unauthorized exception rejected.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
