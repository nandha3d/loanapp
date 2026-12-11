# Workflow PRD 05 — Collections, teller, vault & banking

## Existing workspace

Collections & Receipts, Teller & Day-End, Accounting & Tally. Preserve canonical receipt, cheque, cash transfer, day close and bank reconciliation contracts.

## Target journey

Open session → select obligation and quote payment → review required approval → collect or match statement → receipt → reconcile drawer → count and close. Cheques remain uncleared until actual synthetic clearance. Use unique business reference, not manual hashes.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-05-01 — Record collection

**Requirement:** WP28-FR-05-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Teller, I want to select member account and payment mode, so that I can generate an accurate receipt.

**Acceptance**

- [ ] `WP28-AC-05-01-01` — Quote shows allocation to principal, interest or installment and source transaction; teller/session/authority checks visible.
- [ ] `WP28-AC-05-01-02` — Cash or matched synthetic bank collection posts once and produces watermarked receipt with audit and ledger link.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-05-02 — Reverse receipt

**Requirement:** WP28-FR-05-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to request correction by selecting original receipt, so that I can fix an error without deleting history.

**Acceptance**

- [ ] `WP28-AC-05-02-01` — Preview shows original allocation and reason with impact; request references original event.
- [ ] `WP28-AC-05-02-02` — Independent approval posts compensating event; double reversal, closed-period or unauthorized requests denied.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-05-03 — Open cash session and vault transfer

**Requirement:** WP28-FR-05-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Teller, I want to record opening cash and request transfer, so that I can account for physical cash.

**Acceptance**

- [ ] `WP28-AC-05-03-01` — Session uses actual allowed opening and business date; transfer captures sender, recipient, amount and direction.
- [ ] `WP28-AC-05-03-02` — Required dual acknowledgement/approval posts once, expected drawer/vault cash reconciles; insufficient cash or wrong role blocked.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-05-04 — Cheque lifecycle

**Requirement:** WP28-FR-05-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Teller, I want to record cheque receipt and track clearance, so that I can avoid recognizing unsettled payment.

**Acceptance**

- [ ] `WP28-AC-05-04-01` — Receipt/presentation states remain separate from clearing; selected account and reference visible.
- [ ] `WP28-AC-05-04-02` — Only matching approved clearance posts repayment; return/reversal follows canonical state and does not fabricate bank settlement.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-05-05 — Day close and reopen

**Requirement:** WP28-FR-05-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Teller, I want to submit counted cash and variance, so that I can reconcile and close business day.

**Acceptance**

- [ ] `WP28-AC-05-05-01` — Preview shows expected and counted cash, denomination totals, variance and open exceptions.
- [ ] `WP28-AC-05-05-02` — Independent authorization closes or returns request; reopen records reason and new audit event, closed-day postings blocked.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-05-06 — Bank import and reconciliation

**Requirement:** WP28-FR-05-06 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Accountant, I want to upload synthetic statement and match a transaction, so that I can reconcile money movement.

**Acceptance**

- [ ] `WP28-AC-05-06-01` — Server validates file, opening/closing totals, duplicates and statement range; import stages before confirmation.
- [ ] `WP28-AC-05-06-02` — Independent confirmation creates unmatched lines not financial events; matching/payout/return use canonical posting and correct account scope.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
