# Corrective workflow — Secured Lending And Collateral

Preserve original WP28 stories and exact acceptance text below. Screen/field designs are proposed; verify against canonical schema, applicable rules and role grants. All statuses remain unverified until actual tests pass. Use [wireframes](../03-screen-wireframes.md), [UI system](../02-ui-ux-design-system.md) and [backend contract](../05-backend-and-security.md).

## WP28-US-04-01 — Loan quote and application
**Requirement:** `WP28-FR-04-01` · **Modules:** LON COL REG INT
As a Maker, I want to select approved member, security and loan terms, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S05 Loan application.
**Visible fields and content:** Member, collateral type/record, terms, amount, tenure, quote and schedule.
**Backend/transition:** Pending application linked to sanction task.
**Next action:** Review sanction.
**Negative/empty/stale state:** Exposure/LTV/eligibility/collateral failure blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-01-01` — Preview uses approved terms, exposure, LTV, valuation and reducing-balance schedule; immutable quote binds amount and date.
- [ ] `WP28-AC-04-01-02` — Missing ownership, expired valuation, exposure breach, policy hold or unauthorized branch prevents sanction; no ledger effect.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-04-02 — Collateral intake
**Requirement:** `WP28-FR-04-02` · **Modules:** COL DOC
As a Maker, I want to record gold/property/FD lien evidence, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S05 Collateral intake.
**Visible fields and content:** Gold weight/purity/value/appraiser/packet, property or FD lien facts, proof.
**Backend/transition:** Canonical collateral review, custody/lien state.
**Next action:** Use verified collateral.
**Negative/empty/stale state:** Ineligible security or missing custody proof blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-02-01` — Gold records weight/purity/rate/barcode/custody; property records title/valuation/encumbrance evidence; FD lien checks available amount.
- [ ] `WP28-AC-04-02-02` — Independent custody/appraisal evidence, duplicate pledge and ownership checks enforced; no fabricated appraisal or custody pass.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-04-03 — Loan sanction
**Requirement:** `WP28-FR-04-03` · **Modules:** LON REG
As a Checker, I want to review eligibility, security and schedule, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S08 Loan sanction.
**Visible fields and content:** Exact quote, policy checks, schedule, collateral, applicant.
**Backend/transition:** Independent approval and canonical sanction only.
**Next action:** Open disbursement task.
**Negative/empty/stale state:** Stale quote or changed collateral requires new review.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-03-01` — Checker sees human evidence, machine checks, amount/rate/term and expected schedule and signs independent review.
- [ ] `WP28-AC-04-03-02` — Canonical sanction uses correct decision(s); stale valuation or changed terms require new review; no disbursement yet.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-04-04 — Disbursement
**Requirement:** `WP28-FR-04-04` · **Modules:** LON BNK GL
As a Checker, I want to authorize and execute eligible synthetic loan funding, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S06 Disbursement.
**Visible fields and content:** Sanctioned loan, amount, value date, matching settlement, permitted executor.
**Backend/transition:** Separate funding authority and canonical loan/ledger posting.
**Next action:** View active loan and receipt.
**Negative/empty/stale state:** Mismatched/replayed payment blocked.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-04-01` — Funding screen shows sanctioned terms, required approval and ledger decision phases, matched synthetic debit and beneficiary reference.
- [ ] `WP28-AC-04-04-02` — Funding posts once with balanced GL and schedule/account state; mismatch or replay does not duplicate cash flow.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-04-05 — Reschedule and close loan
**Requirement:** `WP28-FR-04-05` · **Modules:** LON INT COL
As a Maker, I want to request repayment change or settlement, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S05 Reschedule/close.
**Visible fields and content:** Loan, original/revised schedule, reason, settlement quote, remaining obligations.
**Backend/transition:** Immutable schedule version or eligible settlement; separate release.
**Next action:** View history/closure.
**Negative/empty/stale state:** No collateral release before verified eligible settlement.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-05-01` — Preview shows revised schedule or closure amount and before/after principal/interest; paid rows immutable.
- [ ] `WP28-AC-04-05-02` — Independent approval and canonical settlement preserve revisions, reconcile totals and release collateral only after obligations satisfied.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.

## WP28-US-04-06 — Recovery and custody exceptions
**Requirement:** `WP28-FR-04-06` · **Modules:** REC COL GL
As a Checker, I want to review arrears, foreclosure, custody or disposal requests, so that I can complete the permitted business operation without technical plumbing.

**Screen:** S05/S11 Recovery/custody.
**Visible fields and content:** Arrears, valuation, custody move/recovery/disposal request, documents.
**Backend/transition:** Independent approved recovery/custody action and ledger if applicable.
**Next action:** Inspect movement or recovery event.
**Negative/empty/stale state:** Missing legal approval or custody conflict blocks.
**Interaction:** preview in context, submit exact revision, independent review where applicable, show real status and permitted next action; no raw decision selector/hash/command or separate technical finalization.

**Original acceptance criteria (unchanged):**
- [ ] `WP28-AC-04-06-01` — Show aging, classification, provision and security disposition evidence, approvals and legally applicable action eligibility.
- [ ] `WP28-AC-04-06-02` — Unauthorized disposal/write-off or stale valuation blocked; approved compensation and journal entries reconcile with original obligation.

**Evidence:** rendered browser journey with exact actor/scope, API/DB assertions and linked financial events/journal where applicable; negative tests and exact commit/CI run.
