# Corrective workflow — Accounting Reports And Recovery

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-06-01 — Manual voucher
**Requirement:** `WP28-FR-06-01` · **Modules:** GL
As a Accountant, I want to prepare balanced voucher from accounts and reason, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Voucher.
**Visible fields and content:** Accounts, debit/credit amounts, business date, narration, proof.
**Backend/transition:** Balanced pending voucher then approved canonical posting.
**Next action:** Inspect journal.
**Negative/empty/stale state:** Unbalanced/closed period/unauthorized account blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-06-01-01` — Form validates debit/credit, period, branch, evidence and approved chart; preview shows posting.
- [ ] `WP28-AC-06-01-02` — Independent approval uses canonical ledger once; unbalanced or unauthorized voucher denied.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-06-02 — Period closing and accrual
**Requirement:** `WP28-FR-06-02` · **Modules:** GL INT PLT
As a Accountant, I want to review closing and interest batch before execution, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Period/accrual.
**Visible fields and content:** Period, accounts, as-of date, preview, totals, reviewer.
**Backend/transition:** Actual scheduled/accrual/close service and immutable results.
**Next action:** Inspect batch and reconciliation.
**Negative/empty/stale state:** Failed batch not completed; safe retry.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-06-02-01` — Preview shows outstanding tasks, reconciliation exceptions, proposed accrual and period impact.
- [ ] `WP28-AC-06-02-02` — Actual services execute authorized batch/year close with idempotency and measurable results; no record-only completion.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-06-03 — Statements and reports
**Requirement:** `WP28-FR-06-03` · **Modules:** RPT GL REG
As a Accountant, I want to open reports by scope/date and drill into records, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Statements.
**Visible fields and content:** Scope, as-of date, basis, report, filters.
**Backend/transition:** Canonical scoped read/export with audit.
**Next action:** Drill down to actual records.
**Negative/empty/stale state:** Unauthorized scope and misleading historical data denied.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-06-03-01` — Trial balance, statements and reports derive from authorized source and display as-of date, current-only restrictions and reconciliation.
- [ ] `WP28-AC-06-03-02` — Exports preserve scope, masking, watermarks and audit; sign-off required is not displayed as signed.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-06-04 — Recovery and provisioning
**Requirement:** `WP28-FR-06-04` · **Modules:** REC GL
As a Checker, I want to review overdue accounts and proposed recovery actions, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Recovery.
**Visible fields and content:** Loan, overdue as-of, class, provision, proposed OTS/write-off, proof.
**Backend/transition:** Independent reviewed domain action and actual posting.
**Next action:** Inspect recovery timeline.
**Negative/empty/stale state:** Hard holds or invalid override blocked.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-06-04-01` — Show actual aging, asset class, provisioning, historical basis and proposed settlement/write-off impact.
- [ ] `WP28-AC-06-04-02` — Independent authorization and canonical posting retain history; incorrect accounting or unauthorized exception rejected.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
