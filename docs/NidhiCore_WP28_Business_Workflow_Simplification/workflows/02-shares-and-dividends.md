# Workflow PRD 02 — Shares & dividends

## Existing workspace

Shares & Dividends; reuse requestShares, postShareSubscription, allotShares, certificate, transfer and dividend services.

## Target journey

Choose member → quote share count × approved face value → submit → approve subscription → match synthetic receipt → allot independently → certificate. Transfer/redemption/dividend must use distinct stages.

## UI and backend contract

Use shared [workflow design](../03-ux-and-approval-design.md), [compliance contract](../04-compliance-engine-contract.md) and [API contract](../05-backend-data-api-contract.md). Show business references, current scope, stage, check outcomes and next action. Reuse canonical quote, authorization and posting services; persist immutable revision, source facts, evidence and related domain IDs. Treat each listed action as its own stage where required.

## User stories and acceptance criteria

### WP28-US-02-01 — Share subscription

**Requirement:** WP28-FR-02-01 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to choose an approved member and share count, so that I can request subscription with the approved face value.

**Acceptance**

- [ ] `WP28-AC-02-01-01` — Preview derives total from approved share terms and member holdings; submit binds terms and amount.
- [ ] `WP28-AC-02-01-02` — Approval alone does not post payment; matching synthetic settlement is required before canonical subscription posting.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-02-02 — Share allotment and certificate

**Requirement:** WP28-FR-02-02 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Checker, I want to review paid subscription and resolution, so that I can allot shares and issue a certificate.

**Acceptance**

- [ ] `WP28-AC-02-02-01` — Allotment is linked to approved subscription, verified evidence and appropriate decision; share register changes once.
- [ ] `WP28-AC-02-02-02` — Certificate is generated from posted allotment, unique numbering and watermark; reprint does not create shares.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-02-03 — Share transfer and redemption

**Requirement:** WP28-FR-02-03 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Maker, I want to request transfer or redemption using member references, so that I can handle changes with auditable approval.

**Acceptance**

- [ ] `WP28-AC-02-03-01` — Preview identifies source/recipient and eligible shares, remaining holdings and liabilities; records approved revision.
- [ ] `WP28-AC-02-03-02` — Independent execution rejects excess, invalid claimant or unsettled obligations; history and ledger reconcile.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

### WP28-US-02-04 — Dividend declaration and payout

**Requirement:** WP28-FR-02-04 · **Priority:** P0 for agreed sandbox/core scope; optional modules require scope confirmation.

As a Accountant, I want to prepare entitlement and payout from approved resolution, so that I can distinguish declaration from actual payment.

**Acceptance**

- [ ] `WP28-AC-02-04-01` — Preview shows period, distributable amount, rate, eligible shares and withholding; evidence required before declaration.
- [ ] `WP28-AC-02-04-02` — Payout follows separately authorized batch and settlement; failed/returned payouts do not mark paid and ledger reconciles.

**Evidence:** Rendered UI journey and scoped API/DB assertions; for financial effects include event, journal totals and duplicate/reversal checks. Record tested revision and CI run.

## Exit gate

All new acceptance cases and affected original PRD criteria pass on pinned source revision. No bypass of scope, existing policies, maker-checker independence or sandbox execution. Record external approvals and untested optional scope explicitly.
