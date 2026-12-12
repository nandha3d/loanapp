# Corrective workflow — Shares And Dividends

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-02-01 — Share subscription
**Requirement:** `WP28-FR-02-01` · **Modules:** SHR PAY
As a Maker, I want to choose an approved member and share count, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S03 Share subscription.
**Visible fields and content:** Active member, approved terms, share count, computed amount, payment evidence.
**Backend/transition:** Pending subscription; matched receipt separate.
**Next action:** Review allotment.
**Negative/empty/stale state:** Unapproved terms or payment mismatch blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-02-01-01` — Preview derives total from approved share terms and member holdings; submit binds terms and amount.
- [ ] `WP28-AC-02-01-02` — Approval alone does not post payment; matching synthetic settlement is required before canonical subscription posting.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-02-02 — Share allotment and certificate
**Requirement:** `WP28-FR-02-02` · **Modules:** SHR DOC
As a Checker, I want to review paid subscription and resolution, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S03 Share allotment.
**Visible fields and content:** Subscription, verified payment, resolution and entitlement.
**Backend/transition:** Canonical allotment and certificate only after eligible execution.
**Next action:** Download certificate.
**Negative/empty/stale state:** Duplicate allocation or insufficient paid shares blocked.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-02-02-01` — Allotment is linked to approved subscription, verified evidence and appropriate decision; share register changes once.
- [ ] `WP28-AC-02-02-02` — Certificate is generated from posted allotment, unique numbering and watermark; reprint does not create shares.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-02-03 — Share transfer and redemption
**Requirement:** `WP28-FR-02-03` · **Modules:** SHR MEM GL
As a Maker, I want to request transfer or redemption using member references, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S03 Transfer/redemption.
**Visible fields and content:** From/to eligible members, share count, reason, obligations, documents.
**Backend/transition:** Separate review and posting/refund when due.
**Next action:** Inspect updated holdings.
**Negative/empty/stale state:** Insufficient shares or blocked exit → no movement.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-02-03-01` — Preview identifies source/recipient and eligible shares, remaining holdings and liabilities; records approved revision.
- [ ] `WP28-AC-02-03-02` — Independent execution rejects excess, invalid claimant or unsettled obligations; history and ledger reconcile.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-02-04 — Dividend declaration and payout
**Requirement:** `WP28-FR-02-04` · **Modules:** SHR INT BNK
As a Accountant, I want to prepare entitlement and payout from approved resolution, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Dividend.
**Visible fields and content:** Approved resolution, period, eligible holdings, rate/amount, payout batch.
**Backend/transition:** Entitlement and separate approved payout via canonical ledger.
**Next action:** Reconcile dividend register.
**Negative/empty/stale state:** Unapproved resolution/mismatched payout blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-02-04-01` — Preview shows period, distributable amount, rate, eligible shares and withholding; evidence required before declaration.
- [ ] `WP28-AC-02-04-02` — Payout follows separately authorized batch and settlement; failed/returned payouts do not mark paid and ledger reconciles.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
