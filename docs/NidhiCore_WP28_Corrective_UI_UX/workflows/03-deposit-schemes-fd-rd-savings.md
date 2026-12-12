# Corrective workflow — Deposit Schemes Fd Rd Savings

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-03-01 — Create deposit scheme
**Requirement:** `WP28-FR-03-01` · **Modules:** PRD REG
As a Maker, I want to configure a named scheme with terms and effective dates, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S04 Scheme setup.
**Visible fields and content:** Name, kind, rate, tenure range, min/max, frequency, maturity and calculation method.
**Backend/transition:** Effective immutable product version after checker approval.
**Next action:** Select approved scheme.
**Negative/empty/stale state:** Invalid terms or overlaps rejected.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-01-01` — Product form shows amount/tenure/rate/calculation/payout settings and applicable limits with evidence.
- [ ] `WP28-AC-03-01-02` — Checker approves independent version; only effective approved schemes selectable and historic contracts unchanged.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-02 — FD quotation and application
**Requirement:** `WP28-FR-03-02` · **Modules:** FD INT REG
As a Maker, I want to select member and scheme, enter amount and tenure, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S04 FD application.
**Visible fields and content:** Active member, approved scheme, amount, tenure, nominee, quote.
**Backend/transition:** Canonical quote + one pending account and linked review.
**Next action:** Open authorized funding task.
**Negative/empty/stale state:** Stale quote/capacity/eligibility failure blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-02-01` — Server quote shows effective rate, interest, maturity and version; submission creates one linked pending account.
- [ ] `WP28-AC-03-02-02` — Invalid membership, capacity, branch limit, stale quote or product change blocks or returns request; no posting on quote/application.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-03 — FD approval and funding
**Requirement:** `WP28-FR-03-03` · **Modules:** FD BNK GL
As a Checker, I want to review the application then confirm matching funds, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 FD funding.
**Visible fields and content:** Approved account, amount, date, matching permitted settlement evidence.
**Backend/transition:** Independent stage approval then canonical contribution + journal.
**Next action:** View active FD / certificate.
**Negative/empty/stale state:** Mismatch/replay prevents duplicate contribution.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-03-01` — Approval uses matching request revision; UI states approved/funding pending, not paid.
- [ ] `WP28-AC-03-03-02` — Matching synthetic bank/cash evidence via permitted existing route produces one contribution and balanced posting; replay/mismatch denied.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-04 — RD opening and receipts
**Requirement:** `WP28-FR-03-04` · **Modules:** RD PAY INT
As a Maker, I want to open RD and request installment collection, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S04 RD.
**Visible fields and content:** Member, approved scheme, instalment, term, schedule, receipt quote.
**Backend/transition:** Separate opening and installment posting.
**Next action:** View schedule and receipt.
**Negative/empty/stale state:** Late/mismatched receipt follows canonical allocation; no forced credit.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-04-01` — Approved scheme yields schedule with agreed periodic amount; account opening and receipt stages distinct.
- [ ] `WP28-AC-03-04-02` — Receipt quote and posting match allocation, business date and authorized evidence; duplicate receipt cannot affect balances twice.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-05 — Savings account lifecycle
**Requirement:** `WP28-FR-03-05` · **Modules:** SAV GL
As a Maker, I want to open and service permitted savings accounts, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S04 Savings.
**Visible fields and content:** Enabled scheme, member, amount, deposit/withdrawal, available balance.
**Backend/transition:** Independent required approval and canonical deposit/withdrawal.
**Next action:** View statement.
**Negative/empty/stale state:** Disabled scope or insufficient balance blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-05-01` — If scope enabled, approved terms and eligible member allow application; deposit and withdrawal checks displayed.
- [ ] `WP28-AC-03-05-02` — Withdrawals check available balance, limits and independent approval; reconciliation matches GL, disabled scope stays unavailable.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-06 — Deposit settlement and renewal
**Requirement:** `WP28-FR-03-06` · **Modules:** FD RD INT BNK
As a Checker, I want to review maturity, premature closure, renewal or claim, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 Deposit settlement.
**Visible fields and content:** Account, maturity/premature/renewal/claim, quote, lien, tax, payout evidence.
**Backend/transition:** Distinct liability and payout stages, approved renewal link.
**Next action:** View settlement or new contract.
**Negative/empty/stale state:** Unresolved lien/claim or invalid quote blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-06-01` — Quote shows principal, interest, deductions, lien and claimant requirements; approve immutable selection.
- [ ] `WP28-AC-03-06-02` — Liability and payout decisions remain separate where required; matched simulated settlement posts once; renewal retains original contract and correct transfer.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-03-07 — FD certificate, lien and RD correction
**Requirement:** `WP28-FR-03-07` · **Modules:** FD RD COL
As a Maker, I want to request certificate, lien or schedule correction from the account, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S04 Account actions.
**Visible fields and content:** Certificate, lien, RD correction, original contract, reason, evidence.
**Backend/transition:** Canonical certificate / authorized correction version.
**Next action:** View document or revised schedule.
**Negative/empty/stale state:** No overwrite of historic contract.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-03-07-01` — Eligible account actions select original contract and display impact/required proof; certificates use canonical record.
- [ ] `WP28-AC-03-07-02` — Lien substitution or schedule correction uses required independent approval and preserves prior versions; blocked lien release/closure remains blocked.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
