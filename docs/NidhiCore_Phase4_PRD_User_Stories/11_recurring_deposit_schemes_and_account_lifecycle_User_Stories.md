# Recurring Deposit schemes & account lifecycle — User stories & acceptance criteria

**Phase 4 | 15 stories / 30 criteria | All NOT RUN.**

Run in a disposable migrated sandbox with synthetic records, reviewed fixture terms, fixed business date, separate authorized actors and matching effective prerequisites unless the criterion specifies a missing/invalid input. For denial cases assert no unauthorized mutation, new financial event, capacity change or disclosure leak. For financial criteria capture API response, exact ledger/event references and reconciliation; for UI capture rendering and same server result. Record actual result, evidence, tester, reviewer, build, date and defects in the register.

### P4-11-US01 — Configure RD scheme and collection behavior

**Priority:** P0

**As a** Product Maker, **I want to** configure RD scheme and collection behavior, **so that** member schedule and collection rules are explicit.

**P4-11-AC01A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Save 1,000/month 12-term draft with calendar, first due and late/partial flags; reload.
- Then: Terms round-trip, exact policy/engine refs, no auto-publish.

**Status:** NOT RUN.

**P4-11-AC01B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Missing first due/unsupported method or invalid contribution frequency.
- Then: Field error or hold; no fake mode.

**Status:** NOT RUN.

### P4-11-US02 — Validate RD bands and due calendar

**Priority:** P0

**As a** Finance reviewer, **I want to** validate RD bands and due calendar, **so that** rates and date boundaries are deterministic.

**P4-11-AC02A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer and a reviewed synthetic fixture at a fixed business date.
- When: Generate schedule at min/max term and month-end/leap-day with approved calendar.
- Then: Correct unique due dates/indexes and bands; trace.

**Status:** NOT RUN.

**P4-11-AC02B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Overlapping bands or 36m/11% candidate outside fixture limits.
- Then: No publication or silent parameter alteration.

**Status:** NOT RUN.

### P4-11-US03 — Import 39 maturity chart cells as staging

**Priority:** P0

**As a** Finance Maker, **I want to** import 39 maturity chart cells as staging, **so that** client inputs can be compared safely.

**P4-11-AC03A — Positive**

- Given: An authenticated, appropriately scoped Finance Maker and a reviewed synthetic fixture at a fixed business date.
- When: Import anonymized 13×3 grid with provenance and percentage normalization.
- Then: All 39 cells staged with source coordinates and exact numeric values; no scheme activated.

**Status:** NOT RUN.

**P4-11-AC03B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Duplicate/malformed row, identity fields or invalid amount.
- Then: Rejected/quarantined; no customer data imported or silent correction.

**Status:** NOT RUN.

### P4-11-US04 — Reconcile RD source and engine results

**Priority:** P0

**As a** Finance reviewer, **I want to** reconcile RD source and engine results, **so that** advertised maturity is not fabricated.

**P4-11-AC04A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer and a reviewed synthetic fixture at a fixed business date.
- When: Compare 1,000×12, 24, 36 against conditional vectors V2/V3.
- Then: Source minus engine +15/+140/+635 in that method; record explanation and approval.

**Status:** NOT RUN.

**P4-11-AC04B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try publish unreconciled advertised terms or infer 50,000/month legacy row correction.
- Then: Held; variance and inconsistent row retained; no formula fitted to totals.

**Status:** NOT RUN.

### P4-11-US05 — Publish RD only after policy and calculation review

**Priority:** P0

**As a** Checker, **I want to** publish RD only after policy and calculation review, **so that** the catalogue exposes only valid schemes.

**P4-11-AC05A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Approve exact reviewed version with signed chart disposition and eligible dates.
- Then: Active on effective date and branch; audit linked.

**Status:** NOT RUN.

**P4-11-AC05B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Attempt approve unsupported maturity mode, future use or own submission.
- Then: Blocked, no eligible scheme.

**Status:** NOT RUN.

### P4-11-US06 — Quote RD and capture exact consent

**Priority:** P0

**As a** Member service Maker, **I want to** quote RD and capture exact consent, **so that** scheduled value cannot be confused with received money.

**P4-11-AC06A — Positive**

- Given: An authenticated, appropriately scoped Member service Maker and a reviewed synthetic fixture at a fixed business date.
- When: Quote 1,000 × 12 with due schedule, approved method and agreement.
- Then: Scheduled principal 12,000; received 0 pre-funding; conditional maturity and expiry clear.

**Status:** NOT RUN.

**P4-11-AC06B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Change amount/date/term or use FD-only scheme after acceptance.
- Then: Requote and reaccept; no wrong-kind or stale apply.

**Status:** NOT RUN.

### P4-11-US07 — Approve and settle first contribution

**Priority:** P0

**As a** Checker, **I want to** approve and settle first contribution, **so that** account becomes active only at valid funding gate.

**P4-11-AC07A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Approve application; confirm first 1,000 receipt via exact intent.
- Then: One active RD with 1,000 posted and 11 future dues under V1.

**Status:** NOT RUN.

**P4-11-AC07B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Wrong account/payment or repeated callback.
- Then: No duplicate allocation/posting, pending if evidence invalid.

**Status:** NOT RUN.

### P4-11-US08 — Preview and post due instalment

**Priority:** P0

**As a** Collection Maker, **I want to** preview and post due instalment, **so that** receipts allocate against exact schedule.

**P4-11-AC08A — Positive**

- Given: An authenticated, appropriately scoped Collection Maker and a reviewed synthetic fixture at a fixed business date.
- When: Select next due for existing RD, preview and confirm approved 1,000.
- Then: Exact due marked paid; principal and receipt/journal updated.

**Status:** NOT RUN.

**P4-11-AC08B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Select another account's due or change amount after authorization.
- Then: Denied or re-review; no wrong-account allocation.

**Status:** NOT RUN.

### P4-11-US09 — Handle permitted partial instalments

**Priority:** P0

**As a** Collection Maker, **I want to** handle permitted partial instalments, **so that** outstanding due reflects actual funds.

**P4-11-AC09A — Positive**

- Given: An authenticated, appropriately scoped Collection Maker and a reviewed synthetic fixture at a fixed business date.
- When: Under approved partial policy post 400 then 600 for 1,000 due.
- Then: Part-paid 400/600 remain, then paid in exactly two receipts.

**Status:** NOT RUN.

**P4-11-AC09B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Partial-policy disabled, over-allocation or repeated receipt key.
- Then: Guard rejects; no extra allocation or negative remaining.

**Status:** NOT RUN.

### P4-11-US10 — Respect early, late and missed rules

**Priority:** P0

**As a** Collection Maker, **I want to** respect early, late and missed rules, **so that** arrears and interest follow approved actual timing.

**P4-11-AC10A — Positive**

- Given: An authenticated, appropriately scoped Collection Maker and a reviewed synthetic fixture at a fixed business date.
- When: With reviewed allowed early/late fixture post dated receipt, miss next due.
- Then: Allocation order, overdue status and timing trace accurate; no fabricated receipt.

**Status:** NOT RUN.

**P4-11-AC10B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try disallowed early/late collection or unapproved penalty.
- Then: Blocked with policy reason; no silent charge.

**Status:** NOT RUN.

### P4-11-US11 — Reverse a collection by original event

**Priority:** P0

**As a** Accountant, **I want to** reverse a collection by original event, **so that** corrections preserve accounting history.

**P4-11-AC11A — Positive**

- Given: An authenticated, appropriately scoped Accountant and a reviewed synthetic fixture at a fixed business date.
- When: Authorize reversal of one receipt, recompute due and principal.
- Then: Linked reversal and allocation state; journal balances; statement keeps both records.

**Status:** NOT RUN.

**P4-11-AC11B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Attempt replay or reversal in closed period without approved handling.
- Then: No duplicate reversal or direct deletion.

**Status:** NOT RUN.

### P4-11-US12 — Settle RD maturity from actual contributions

**Priority:** P0

**As a** Account officer, **I want to** settle RD maturity from actual contributions, **so that** missed payments are not paid as advertised principal.

**P4-11-AC12A — Positive**

- Given: An authenticated, appropriately scoped Account officer and a reviewed synthetic fixture at a fixed business date.
- When: Quote maturity with missing/late instalment using reviewed actual cash-flow method.
- Then: Actual paid principal and applicable interest/tax and net trace, exact settlement.

**Status:** NOT RUN.

**P4-11-AC12B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try overriding to imported maturity or reuse closed settlement.
- Then: No unsupported payout or duplicate; discrepancy surfaced.

**Status:** NOT RUN.

### P4-11-US13 — Quote premature closure or renewal

**Priority:** P0

**As a** Claims officer, **I want to** quote premature closure or renewal, **so that** RD settlement uses applicable reviewed conditions.

**P4-11-AC13A — Positive**

- Given: An authenticated, appropriately scoped Claims officer and a reviewed synthetic fixture at a fixed business date.
- When: Use eligible documented closure or normal maturity renewal; verify contributions and valid destination.
- Then: Independent decision, exact prior paid interest/tax and linked new contract if approved.

**Status:** NOT RUN.

**P4-11-AC13B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Lock-in/lien, unverified claimant or unavailable renewal scheme.
- Then: Blocked/held; unclaimed liability or alternate reviewed path preserved.

**Status:** NOT RUN.

### P4-11-US14 — Issue accurate RD passbook and receipts

**Priority:** P0

**As a** Document officer, **I want to** issue accurate RD passbook and receipts, **so that** member can see real paid/unpaid history.

**P4-11-AC14A — Positive**

- Given: An authenticated, appropriately scoped Document officer and a reviewed synthetic fixture at a fixed business date.
- When: Issue contract/passbook after activation, print updated posted receipt and due status.
- Then: Exact contract/receipt references and sandbox watermark; future rows not posted.

**Status:** NOT RUN.

**P4-11-AC14B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Access another member or duplicate issuance.
- Then: Denied; authorized reissue only.

**Status:** NOT RUN.

### P4-11-US15 — Reconcile RD schedule and reports

**Priority:** P1

**As a** Auditor, **I want to** reconcile RD schedule and reports, **so that** arrears and actual balances are reliable.

**P4-11-AC15A — Positive**

- Given: An authenticated, appropriately scoped Auditor and a reviewed synthetic fixture at a fixed business date.
- When: Run register, ageing and contribution vs GL totals.
- Then: Actual receipts minus reversals match liability; future dues separated.

**Status:** NOT RUN.

**P4-11-AC15B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: As-of earlier date, missed receipt or mismatched imported account.
- Then: Historical view correct; exception identified rather than fabricated receipt.

**Status:** NOT RUN.
