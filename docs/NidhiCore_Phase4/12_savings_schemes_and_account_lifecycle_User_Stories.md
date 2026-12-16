# Savings schemes & account lifecycle — User stories & acceptance criteria

**Phase 4 | 12 stories / 24 criteria | All NOT RUN.**

Run in a disposable migrated sandbox with synthetic records, reviewed fixture terms, fixed business date, separate authorized actors and matching effective prerequisites unless the criterion specifies a missing/invalid input. For denial cases assert no unauthorized mutation, new financial event, capacity change or disclosure leak. For financial criteria capture API response, exact ledger/event references and reconciliation; for UI capture rendering and same server result. Record actual result, evidence, tester, reviewer, build, date and defects in the register.

### P4-12-US01 — Record savings enablement and reviewed scope

**Priority:** P0

**As a** Product Owner, **I want to** record savings enablement and reviewed scope, **so that** unsupported service cannot be activated.

**P4-12-AC01A — Positive**

- Given: An authenticated, appropriately scoped Product Owner and a reviewed synthetic fixture at a fixed business date.
- When: Configure reviewed enabled savings in allowed branch/date.
- Then: Applicable readiness, exact approved policy and route.

**Status:** NOT RUN.

**P4-12-AC01B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Disable or omit reviewed applicability.
- Then: Not applicable only with reviewed reason; otherwise held, no opening.

**Status:** NOT RUN.

### P4-12-US02 — Draft approved savings terms

**Priority:** P0

**As a** Product Maker, **I want to** draft approved savings terms, **so that** limits, interest and channels are reusable.

**P4-12-AC02A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Enter balance bounds, rate tiers, interest/rounding, withdrawal/hold rules, templates and save.
- Then: Exact fields and version round-trip; no active effects.

**Status:** NOT RUN.

**P4-12-AC02B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Malformed limits, unsupported rate/channel or cheque facility.
- Then: Draft validation rejects or holds; no publish.

**Status:** NOT RUN.

### P4-12-US03 — Independently publish savings scheme

**Priority:** P0

**As a** Checker, **I want to** independently publish savings scheme, **so that** availability matches current policy.

**P4-12-AC03A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Review scheme, eligibility and approval evidence; publish effective date.
- Then: Available for authorized branch and date.

**Status:** NOT RUN.

**P4-12-AC03B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try self-approve, future use or missing tax/interest coverage.
- Then: No activation or false Ready.

**Status:** NOT RUN.

### P4-12-US04 — Open savings for eligible member

**Priority:** P0

**As a** Member service Maker, **I want to** open savings for eligible member, **so that** member-only savings follows approved eligibility.

**P4-12-AC04A — Positive**

- Given: An authenticated, appropriately scoped Member service Maker and a reviewed synthetic fixture at a fixed business date.
- When: Select eligible member, exact scheme, acceptance and zero-opening option if approved.
- Then: Independent approval, canonical unique account number and allowed status; no fictitious journal.

**Status:** NOT RUN.

**P4-12-AC04B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Unapproved member, insufficient qualifying shares, duplicate number or unaccepted disclosure.
- Then: Rejected and no account or balance mutation.

**Status:** NOT RUN.

### P4-12-US05 — Post confirmed member savings receipt

**Priority:** P0

**As a** Teller, **I want to** post confirmed member savings receipt, **so that** cleared and pending funds are distinguishable.

**P4-12-AC05A — Positive**

- Given: An authenticated, appropriately scoped Teller and a reviewed synthetic fixture at a fixed business date.
- When: Execute SAV-V1 incoming 1,000 through verified settlement.
- Then: Before clearance pending separate; after valid posting 6,000 cleared, 5,500 available.

**Status:** NOT RUN.

**P4-12-AC05B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Wrong teller/bank scope, duplicate receipt, pending funds used for withdrawal.
- Then: No unauthorized post/duplicate or spending uncleared funds.

**Status:** NOT RUN.

### P4-12-US06 — Inspect posted and available balances

**Priority:** P0

**As a** Account officer, **I want to** inspect posted and available balances, **so that** staff can determine actual spendable funds.

**P4-12-AC06A — Positive**

- Given: An authenticated, appropriately scoped Account officer and a reviewed synthetic fixture at a fixed business date.
- When: Use SAV-V2 with 5,000, hold 500 and min retained 200.
- Then: 4,300 available; holds and pending shown separately.

**Status:** NOT RUN.

**P4-12-AC06B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Hold appears in two sources or stale statement after posting.
- Then: No double subtraction; server reconcilable current and as-of view.

**Status:** NOT RUN.

### P4-12-US07 — Withdraw within funds and authority

**Priority:** P0

**As a** Settlement executor, **I want to** withdraw within funds and authority, **so that** overdraw and unauthorized payouts are prevented.

**P4-12-AC07A — Positive**

- Given: An authenticated, appropriately scoped Settlement executor and a reviewed synthetic fixture at a fixed business date.
- When: Quote valid withdrawal, review, settle exact authorized amount.
- Then: One liability debit/confirmed settlement; available recalculated.

**Status:** NOT RUN.

**P4-12-AC07B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try concurrent 3,000 + 2,000 under SAV-V2, above limit or prohibited channel.
- Then: At most one succeeds; no negative available or cheque payout.

**Status:** NOT RUN.

### P4-12-US08 — Freeze and release savings restrictions

**Priority:** P0

**As a** Checker, **I want to** freeze and release savings restrictions, **so that** holds are auditable and action specific.

**P4-12-AC08A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Independently approve partial hold then authorized release.
- Then: Available funds reflect hold; reason/evidence/actor and events retained.

**Status:** NOT RUN.

**P4-12-AC08B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try blocked withdrawal or unauthorized unfreeze.
- Then: Denied; hold and journal unchanged; lawful independent servicing evaluated separately.

**Status:** NOT RUN.

### P4-12-US09 — Credit savings interest accurately

**Priority:** P0

**As a** Finance executor, **I want to** credit savings interest accurately, **so that** interest follows approved eligible balances.

**P4-12-AC09A — Positive**

- Given: An authenticated, appropriately scoped Finance executor and a reviewed synthetic fixture at a fixed business date.
- When: Use SAV-V3 dated balance and approved method, credit unique period.
- Then: Gross 32.88 conditional fixture, correct net/tax and journal.

**Status:** NOT RUN.

**P4-12-AC09B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Repeat credit, stale rate, unsupported basis or cap breach.
- Then: No duplicate and unresolved rule held.

**Status:** NOT RUN.

### P4-12-US10 — Correct a savings transaction through reversal

**Priority:** P0

**As a** Accountant, **I want to** correct a savings transaction through reversal, **so that** no financial history is overwritten.

**P4-12-AC10A — Positive**

- Given: An authenticated, appropriately scoped Accountant and a reviewed synthetic fixture at a fixed business date.
- When: Approve linked correction of identified posted receipt/withdrawal.
- Then: Reconciled ledger and statement shows original and reversal.

**Status:** NOT RUN.

**P4-12-AC10B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try delete original, self-approve or reverse twice.
- Then: Denied; original event preserved.

**Status:** NOT RUN.

### P4-12-US11 — Close savings with complete settlement

**Priority:** P0

**As a** Account officer, **I want to** close savings with complete settlement, **so that** no liabilities or holds disappear.

**P4-12-AC11A — Positive**

- Given: An authenticated, appropriately scoped Account officer and a reviewed synthetic fixture at a fixed business date.
- When: Quote SAV-V4, verify no pending or holds, final interest and payout.
- Then: 1,010 gross fixture, zero balance, closed once with final statement.

**Status:** NOT RUN.

**P4-12-AC11B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Hold, pending withdrawal, unposted interest or duplicate payout.
- Then: Closure held or identical replay; no new financial event.

**Status:** NOT RUN.

### P4-12-US12 — View authorized statements and savings register

**Priority:** P1

**As a** Auditor, **I want to** view authorized statements and savings register, **so that** balances can be independently verified.

**P4-12-AC12A — Positive**

- Given: An authenticated, appropriately scoped Auditor and a reviewed synthetic fixture at a fixed business date.
- When: Export scoped posted entries/interest/holds as-of date.
- Then: Masked identity; running balances and GL match.

**Status:** NOT RUN.

**P4-12-AC12B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try cross-member read or export pending as posted.
- Then: Denied or correctly separated status; no leakage.

**Status:** NOT RUN.
