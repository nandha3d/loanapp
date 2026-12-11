# Workflow PRD 03 — Deposit schemes, FD, RD & savings

## Existing workspace

Deposits & Maturity; preserve approved product versions, quoteDeposit, applyDeposit, approveDeposit, fundFixedDeposit, postRdReceipt and savings services.

## Target journey

Approved scheme → quote → apply → review → approve account → match funding or installment evidence → post → certificate/schedule. Settlement/renewal separate. Show deposit account status and contribution status independently. Example FD ₹10,000 / 12 months at selected approved scheme rate, not an assumed quote.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-03-01 — Create deposit scheme

**Requirement:** WP28-FR-03-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to configure a named scheme with terms and effective dates, so that I can offer approved products.

**Acceptance**

- [ ] `WP28-AC-03-01-01` — Product form shows amount/tenure/rate/calculation/payout settings and applicable limits with evidence.
- [ ] `WP28-AC-03-01-02` — Checker approves independent version; only effective approved schemes selectable and historic contracts unchanged.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-02 — FD quotation and application

**Requirement:** WP28-FR-03-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to select member and scheme, enter amount and tenure, so that I can submit an FD in one workspace.

**Acceptance**

- [ ] `WP28-AC-03-02-01` — Server quote shows effective rate, interest, maturity and version; submission creates one linked pending account.
- [ ] `WP28-AC-03-02-02` — Invalid membership, capacity, branch limit, stale quote or product change blocks or returns request; no posting on quote/application.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-03 — FD approval and funding

**Requirement:** WP28-FR-03-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review the application then confirm matching funds, so that I can activate a deposit without typing a decision ID.

**Acceptance**

- [ ] `WP28-AC-03-03-01` — Approval uses matching request revision; UI states approved/funding pending, not paid.
- [ ] `WP28-AC-03-03-02` — Matching synthetic bank/cash evidence via permitted existing route produces one contribution and balanced posting; replay/mismatch denied.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-04 — RD opening and receipts

**Requirement:** WP28-FR-03-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to open RD and request installment collection, so that I can follow schedule and arrears.

**Acceptance**

- [ ] `WP28-AC-03-04-01` — Approved scheme yields schedule with agreed periodic amount; account opening and receipt stages distinct.
- [ ] `WP28-AC-03-04-02` — Receipt quote and posting match allocation, business date and authorized evidence; duplicate receipt cannot affect balances twice.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-05 — Savings account lifecycle

**Requirement:** WP28-FR-03-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to open and service permitted savings accounts, so that I can use same guided workflow.

**Acceptance**

- [ ] `WP28-AC-03-05-01` — If scope enabled, approved terms and eligible member allow application; deposit and withdrawal checks displayed.
- [ ] `WP28-AC-03-05-02` — Withdrawals check available balance, limits and independent approval; reconciliation matches GL, disabled scope stays unavailable.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-06 — Deposit settlement and renewal

**Requirement:** WP28-FR-03-06 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review maturity, premature closure, renewal or claim, so that I can pay only an eligible settlement.

**Acceptance**

- [ ] `WP28-AC-03-06-01` — Quote shows principal, interest, deductions, lien and claimant requirements; approve immutable selection.
- [ ] `WP28-AC-03-06-02` — Liability and payout decisions remain separate where required; matched simulated settlement posts once; renewal retains original contract and correct transfer.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-03-07 — FD certificate, lien and RD correction

**Requirement:** WP28-FR-03-07 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to request certificate, lien or schedule correction from the account, so that I can handle lifecycle actions without raw references.

**Acceptance**

- [ ] `WP28-AC-03-07-01` — Eligible account actions select original contract and display impact/required proof; certificates use canonical record.
- [ ] `WP28-AC-03-07-02` — Lien substitution or schedule correction uses required independent approval and preserves prior versions; blocked lien release/closure remains blocked.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
