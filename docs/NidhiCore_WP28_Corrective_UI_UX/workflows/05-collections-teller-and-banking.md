# Corrective workflow — Collections Teller And Banking

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-05-01 — Record collection
**Requirement:** `WP28-FR-05-01` · **Modules:** PAY TEL GL
As a Teller, I want to select member account and payment mode, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 Collection.
**Visible fields and content:** Member, account, amount, date, permitted mode, active teller or bank match.
**Backend/transition:** Canonical allocation/receipt/journal after required approval.
**Next action:** Print receipt.
**Negative/empty/stale state:** Overpay/mismatch/replay blocked per policy.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-01-01` — Quote shows allocation to principal, interest or installment and source transaction; teller/session/authority checks visible.
- [ ] `WP28-AC-05-01-02` — Cash or matched synthetic bank collection posts once and produces watermarked receipt with audit and ledger link.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-05-02 — Reverse receipt
**Requirement:** `WP28-FR-05-02` · **Modules:** PAY GL
As a Maker, I want to request correction by selecting original receipt, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 Reversal.
**Visible fields and content:** Original receipt picker, reason, evidence, impact preview.
**Backend/transition:** Independent reversal and compensating journal.
**Next action:** View original + reversal.
**Negative/empty/stale state:** No duplicate reversal or deletion.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-02-01` — Preview shows original allocation and reason with impact; request references original event.
- [ ] `WP28-AC-05-02-02` — Independent approval posts compensating event; double reversal, closed-period or unauthorized requests denied.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-05-03 — Open cash session and vault transfer
**Requirement:** `WP28-FR-05-03` · **Modules:** TEL PAY
As a Teller, I want to record opening cash and request transfer, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S10 Cash/vault.
**Visible fields and content:** Branch, business date, drawer, opening cash, from/to locations, amount.
**Backend/transition:** Authorized session/transfer with required acknowledgment.
**Next action:** View cash position.
**Negative/empty/stale state:** Closed session/insufficient cash blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-03-01` — Session uses actual allowed opening and business date; transfer captures sender, recipient, amount and direction.
- [ ] `WP28-AC-05-03-02` — Required dual acknowledgement/approval posts once, expected drawer/vault cash reconciles; insufficient cash or wrong role blocked.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-05-04 — Cheque lifecycle
**Requirement:** `WP28-FR-05-04` · **Modules:** TEL BNK
As a Teller, I want to record cheque receipt and track clearance, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 Cheque.
**Visible fields and content:** Account, cheque business reference, amount, date, clearing evidence.
**Backend/transition:** Pending cheque then independently approved clearance/return.
**Next action:** View status/receipt.
**Negative/empty/stale state:** No final payment on uncleared cheque.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-04-01` — Receipt/presentation states remain separate from clearing; selected account and reference visible.
- [ ] `WP28-AC-05-04-02` — Only matching approved clearance posts repayment; return/reversal follows canonical state and does not fabricate bank settlement.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-05-05 — Day close and reopen
**Requirement:** `WP28-FR-05-05` · **Modules:** TEL GL
As a Teller, I want to submit counted cash and variance, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S10 Close/reopen.
**Visible fields and content:** Counted cash, expected cash, variance, notes, reconciliation.
**Backend/transition:** Separate close/reopen approval and actual session state.
**Next action:** View closing summary.
**Negative/empty/stale state:** Unresolved variance or unposted activity handled per rules.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-05-01` — Preview shows expected and counted cash, denomination totals, variance and open exceptions.
- [ ] `WP28-AC-05-05-02` — Independent authorization closes or returns request; reopen records reason and new audit event, closed-day postings blocked.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-05-06 — Bank import and reconciliation
**Requirement:** `WP28-FR-05-06` · **Modules:** BNK GL
As a Accountant, I want to upload synthetic statement and match a transaction, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S11 Bank reconciliation.
**Visible fields and content:** Statement upload, account, date, amount, matching transaction, differences.
**Backend/transition:** Scoped import, reviewed match, canonical settlement when required.
**Next action:** View reconciliation.
**Negative/empty/stale state:** Duplicate line/wrong branch/mismatch blocked.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-05-06-01` — Server validates file, opening/closing totals, duplicates and statement range; import stages before confirmation.
- [ ] `WP28-AC-05-06-02` — Independent confirmation creates unmatched lines not financial events; matching/payout/return use canonical posting and correct account scope.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
