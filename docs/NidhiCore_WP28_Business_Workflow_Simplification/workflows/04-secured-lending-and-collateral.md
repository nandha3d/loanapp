# Workflow PRD 04 — Secured lending & collateral

## Existing workspace

Secured Lending; preserve quoteLoan, sanctionLoan, fundLoan, collateral custody, reschedules and recovery services.

## Target journey

Intake collateral → verify appraisal/custody → quote ₹50,000 only if eligible → submit sanction → independent review → sanction → separate funding review and bank evidence → canonical disbursement → repayment → closure → release. Show proposed terms, schedule, collateral and journal links.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-04-01 — Loan quote and application

**Requirement:** WP28-FR-04-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to select approved member, security and loan terms, so that I can request a secured loan.

**Acceptance**

- [ ] `WP28-AC-04-01-01` — Preview uses approved terms, exposure, LTV, valuation and reducing-balance schedule; immutable quote binds amount and date.
- [ ] `WP28-AC-04-01-02` — Missing ownership, expired valuation, exposure breach, policy hold or unauthorized branch prevents sanction; no ledger effect.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-04-02 — Collateral intake

**Requirement:** WP28-FR-04-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to record gold/property/FD lien evidence, so that I can link acceptable collateral to a loan.

**Acceptance**

- [ ] `WP28-AC-04-02-01` — Gold records weight/purity/rate/barcode/custody; property records title/valuation/encumbrance evidence; FD lien checks available amount.
- [ ] `WP28-AC-04-02-02` — Independent custody/appraisal evidence, duplicate pledge and ownership checks enforced; no fabricated appraisal or custody pass.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-04-03 — Loan sanction

**Requirement:** WP28-FR-04-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review eligibility, security and schedule, so that I can authorize the exact proposed terms.

**Acceptance**

- [ ] `WP28-AC-04-03-01` — Checker sees human evidence, machine checks, amount/rate/term and expected schedule and signs independent review.
- [ ] `WP28-AC-04-03-02` — Canonical sanction uses correct decision(s); stale valuation or changed terms require new review; no disbursement yet.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-04-04 — Disbursement

**Requirement:** WP28-FR-04-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to authorize and execute eligible synthetic loan funding, so that I can distinguish sanction from release of funds.

**Acceptance**

- [ ] `WP28-AC-04-04-01` — Funding screen shows sanctioned terms, required approval and ledger decision phases, matched synthetic debit and beneficiary reference.
- [ ] `WP28-AC-04-04-02` — Funding posts once with balanced GL and schedule/account state; mismatch or replay does not duplicate cash flow.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-04-05 — Reschedule and close loan

**Requirement:** WP28-FR-04-05 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to request repayment change or settlement, so that I can retain original repayment history.

**Acceptance**

- [ ] `WP28-AC-04-05-01` — Preview shows revised schedule or closure amount and before/after principal/interest; paid rows immutable.
- [ ] `WP28-AC-04-05-02` — Independent approval and canonical settlement preserve revisions, reconcile totals and release collateral only after obligations satisfied.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-04-06 — Recovery and custody exceptions

**Requirement:** WP28-FR-04-06 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review arrears, foreclosure, custody or disposal requests, so that I can manage exceptional cases safely.

**Acceptance**

- [ ] `WP28-AC-04-06-01` — Show aging, classification, provision and security disposition evidence, approvals and legally applicable action eligibility.
- [ ] `WP28-AC-04-06-02` — Unauthorized disposal/write-off or stale valuation blocked; approved compensation and journal entries reconcile with original obligation.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
