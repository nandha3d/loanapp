# Daily member operations and E2E verification — User stories & acceptance criteria

**Phase 5 | 38 stories / 76 criteria | All NOT RUN.**

Use separate independent scoped actors, synthetic fixture, fixed business date and disposable migrated sandbox. For every denial assert no unauthorized mutation, external initiation, inappropriate approval, posting, consumption or disclosure (denial audit may append). Capture exact matching assertion, build, run, source, actor, state and financial reconciliation where applicable.

### P5-15-US01 — Start authorized business day and shift

**Priority:** P0 · **Journey:** J10

**As a** Teller, **I want to** start authorized business day and shift, **so that** cash operations start from verified balances.

**P5-15-AC01A — Positive**

- Given: An authenticated, appropriately scoped Teller, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Verify business date/open period and approved opening cash; open assigned shift.
- Then: One active authorized shift with correct opening amount and actor.

**Status:** NOT RUN.

**P5-15-AC01B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Open duplicate, wrong branch, revoked grant or closed period.
- Then: Denied; no cash event or false ready.

**Status:** NOT RUN.

### P5-15-US02 — Register synthetic member and screen duplicate

**Priority:** P0 · **Journey:** J04

**As a** Member Maker, **I want to** register synthetic member and screen duplicate, **so that** new accounts start from eligible identity profile.

**P5-15-AC02A — Positive**

- Given: An authenticated, appropriately scoped Member Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Draft member with required profile, address and staged evidence; run duplicate screen.
- Then: Exact member draft and duplicate results; no approval on creation.

**Status:** NOT RUN.

**P5-15-AC02B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Missing required evidence or duplicate identity conflict.
- Then: Held for review; no auto-link/verified identity.

**Status:** NOT RUN.

### P5-15-US03 — Independently review KYC and admission

**Priority:** P0 · **Journey:** J04

**As a** Membership Checker, **I want to** independently review KYC and admission, **so that** membership follows approved process before product eligibility.

**P5-15-AC03A — Positive**

- Given: An authenticated, appropriately scoped Membership Checker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Return deficient draft, corrected revision then approve exact KYC/admission.
- Then: Maker history and exact eligible member state.

**Status:** NOT RUN.

**P5-15-AC03B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Self-approve, stale revision or false evidence flag.
- Then: Denied; no active member or product bypass.

**Status:** NOT RUN.

### P5-15-US04 — Verify nomination with version history

**Priority:** P0 · **Journey:** J04

**As a** Member Maker, **I want to** verify nomination with version history, **so that** claim and agreement records stay correct.

**P5-15-AC04A — Positive**

- Given: An authenticated, appropriately scoped Member Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Submit nominee evidence, independent review and later approved change.
- Then: Exact verified version and historic accepted snapshots retained.

**Status:** NOT RUN.

**P5-15-AC04B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Cross-member nominee or missing required verification.
- Then: Denied/held; no overwrite or disclosure leak.

**Status:** NOT RUN.

### P5-15-US05 — Quote share purchase from effective policy

**Priority:** P0 · **Journey:** J04

**As a** Share officer, **I want to** quote share purchase from effective policy, **so that** holdings reflect actual reviewed terms.

**P5-15-AC05A — Positive**

- Given: An authenticated, appropriately scoped Share officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Use approved 10-share × INR10 fixture, submit independently.
- Then: Correct INR100 quote, pending purchase/allotment until actual payment.

**Status:** NOT RUN.

**P5-15-AC05B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Invalid qty/price, stale policy or insufficient permission.
- Then: Denied; no capital/certificate.

**Status:** NOT RUN.

### P5-15-US06 — Post separate share purchase and allotment

**Priority:** P0 · **Journey:** J04

**As a** Settlement executor, **I want to** post separate share purchase and allotment, **so that** repeat purchase preserves existing history.

**P5-15-AC06A — Positive**

- Given: An authenticated, appropriately scoped Settlement executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: On approved clone with 15 shares/INR150 confirm exact INR100, allot and issue certificate.
- Then: 25 fully paid/allotted, INR250; +100 journal, independent certificate and receipt.

**Status:** NOT RUN.

**P5-15-AC06B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Repeat payment/allotment or reuse original certificate/settlement.
- Then: One incremental event; original 15 share record intact.

**Status:** NOT RUN.

### P5-15-US07 — Navigate multiple independent product accounts

**Priority:** P0 · **Journey:** J04/J05

**As a** Member officer, **I want to** navigate multiple independent product accounts, **so that** member profile cannot route to wrong account.

**P5-15-AC07A — Positive**

- Given: An authenticated, appropriately scoped Member officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Open eligible FD/RD/savings/loan actions for same member and distinct existing contracts.
- Then: Exact kind, number, branch and linked history; qualifying shares checked.

**Status:** NOT RUN.

**P5-15-AC07B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: No matching kind or another account task reused.
- Then: No fallback; actual blocker and no mutation.

**Status:** NOT RUN.

### P5-15-US08 — Open and fund FD with exact authorization

**Priority:** P0 · **Journey:** J05

**As a** Deposit Maker, **I want to** open and fund FD with exact authorization, **so that** contract and receipt follow actual settlement.

**P5-15-AC08A — Positive**

- Given: An authenticated, appropriately scoped Deposit Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Quote 50,000 fixture, accept terms, independent approval and confirm bank line.
- Then: Pending before funding; one active contract, certificate and 50k liability.

**Status:** NOT RUN.

**P5-15-AC08B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Wrong bank/direction or changed quote after acceptance.
- Then: Held/requote; no unauthorized event.

**Status:** NOT RUN.

### P5-15-US09 — Settle FD maturity or renewal once

**Priority:** P0 · **Journey:** J05

**As a** Deposit executor, **I want to** settle FD maturity or renewal once, **so that** remaining liability is faithfully paid.

**P5-15-AC09A — Positive**

- Given: An authenticated, appropriately scoped Deposit executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Quote signed remaining principal/interest, verify destination, independently approve exact settlement.
- Then: Gross/net/withholding and ledger match; new approved contract if renewal.

**Status:** NOT RUN.

**P5-15-AC09B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Repeat execution, change destination or renewal unavailable (P4-10-AC12B).
- Then: No duplicate payout; re-review or held payable remains.

**Status:** NOT RUN.

### P5-15-US10 — Bind RD opening offer and first contribution

**Priority:** P0 · **Journey:** J06

**As a** RD Maker, **I want to** bind RD opening offer and first contribution, **so that** actual payments never become confused with scheduled principal.

**P5-15-AC10A — Positive**

- Given: An authenticated, appropriately scoped RD Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Quote 1,000 × 12, accept exact terms, approve and confirm first payment.
- Then: 12,000 scheduled, 1,000 posted, 11 dues remaining on applicable fixture.

**Status:** NOT RUN.

**P5-15-AC10B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Changed amount/date/term, FD-only scheme, another account payment or replay.
- Then: Requote/reaccept, no duplicate allocation; original criteria P4-11-AC06B/07B verified.

**Status:** NOT RUN.

### P5-15-US11 — Allocate RD due receipt to exact account

**Priority:** P0 · **Journey:** J06

**As a** Collection officer, **I want to** allocate RD due receipt to exact account, **so that** collection allocation is deterministic.

**P5-15-AC11A — Positive**

- Given: An authenticated, appropriately scoped Collection officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Preview next due, post confirmed exact amount.
- Then: One receipt and correct due/actual principal.

**Status:** NOT RUN.

**P5-15-AC11B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Foreign due or changed amount after approval (P4-11-AC08B).
- Then: Denied/re-review; no wrong-account or extra allocation.

**Status:** NOT RUN.

### P5-15-US12 — Process late and missed RD instalments

**Priority:** P0 · **Journey:** J06

**As a** Collection officer, **I want to** process late and missed RD instalments, **so that** timing and interest use actual dated contributions.

**P5-15-AC12A — Positive**

- Given: An authenticated, appropriately scoped Collection officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: SB-13 reviewed early/late fixture with 400 +600 if partial allowed, miss next due, actual late receipt.
- Then: Due state, allocation and accrual trace by date; no fabricated receipt.

**Status:** NOT RUN.

**P5-15-AC12B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Disallowed early/late/penalty or force missed due paid.
- Then: Denied; no fictitious principal; P4-11-AC10A covered with positive timing test.

**Status:** NOT RUN.

### P5-15-US13 — Reverse RD receipt and recompute due/interest

**Priority:** P0 · **Journey:** J06

**As a** Accountant, **I want to** reverse RD receipt and recompute due/interest, **so that** correction keeps original ledger and actual amounts.

**P5-15-AC13A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Approve linked receipt reversal, reconcile due, principal and accrual adjustment.
- Then: Original and reverse events, actual due and balanced journal.

**Status:** NOT RUN.

**P5-15-AC13B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Replay or attempt reverse closed period/delete original.
- Then: Denied or original result; P4-11-AC11A/B verified.

**Status:** NOT RUN.

### P5-15-US14 — Settle RD using actual validated cash flows

**Priority:** P0 · **Journey:** J06

**As a** Deposit executor, **I want to** settle RD using actual validated cash flows, **so that** imported chart cannot override contractual payout.

**P5-15-AC14A — Positive**

- Given: An authenticated, appropriately scoped Deposit executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Quote maturity with missed/late contribution using signed actual timing/rounding method and applicable tax.
- Then: Actual paid principal and eligible interest/tax/net trace, exact settlement.

**Status:** NOT RUN.

**P5-15-AC14B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Imported amount override or reuse closed intent.
- Then: Denied; no duplicate payout; P4-11-AC12A/B verified.

**Status:** NOT RUN.

### P5-15-US15 — Issue and protect RD passbook

**Priority:** P0 · **Journey:** J06

**As a** Document officer, **I want to** issue and protect RD passbook, **so that** member sees only authorized actual record.

**P5-15-AC15A — Positive**

- Given: An authenticated, appropriately scoped Document officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Print own confirmed RD passbook showing due vs paid and exact receipt.
- Then: Correct original version/authorized reissue, sandbox watermark.

**Status:** NOT RUN.

**P5-15-AC15B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Other member retrieve or duplicate issue (P4-11-AC14B).
- Then: Denied; no foreign data or extra active doc.

**Status:** NOT RUN.

### P5-15-US16 — Reconcile RD register ageing and as-of report

**Priority:** P1 · **Journey:** J06/J11

**As a** Auditor, **I want to** reconcile RD register ageing and as-of report, **so that** scheduled dues and posted liability are not mixed.

**P5-15-AC16A — Positive**

- Given: An authenticated, appropriately scoped Auditor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Compare actual receipt minus reversals to GL and ageing for selected date.
- Then: Posted and future dues distinctly reconcile; scope clear.

**Status:** NOT RUN.

**P5-15-AC16B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Earlier as-of date or mismatched legacy receipt.
- Then: Historical output correct or unavailable honestly; exception surfaced; assess P4-11-AC15A/B original assertions.

**Status:** NOT RUN.

### P5-15-US17 — Open eligible savings and settle receipts

**Priority:** P0 · **Journey:** J07

**As a** Savings officer, **I want to** open eligible savings and settle receipts, **so that** cleared balances reflect approved scheme.

**P5-15-AC17A — Positive**

- Given: An authenticated, appropriately scoped Savings officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Authorized member scheme, independent review and exact confirmed initial receipt.
- Then: Unique account, cleared and pending separate.

**Status:** NOT RUN.

**P5-15-AC17B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Unapproved member, insufficient holdings, disabled scheme or duplicate receipt.
- Then: No account bypass or double liability.

**Status:** NOT RUN.

### P5-15-US18 — Control withdrawals, holds and closure

**Priority:** P0 · **Journey:** J07

**As a** Savings executor, **I want to** control withdrawals, holds and closure, **so that** no overdraft or incomplete payout.

**P5-15-AC18A — Positive**

- Given: An authenticated, appropriately scoped Savings executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Under fixture cleared 5k/hold500, verify available; clear incoming1k; review withdrawal, authorize freeze release; close after zero and final settlement.
- Then: Available 4,500 then 5,500 before later restriction, journal/statement accurate; close once.

**Status:** NOT RUN.

**P5-15-AC18B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Competing above available, pending/held funds, unauthorized release or close with unresolved items.
- Then: At most permissible amount posts; no overdraft or premature closure.

**Status:** NOT RUN.

### P5-15-US19 — Verify eligible ownership and pledge capacity

**Priority:** P0 · **Journey:** J08

**As a** Collateral officer, **I want to** verify eligible ownership and pledge capacity, **so that** loan collateral belongs to correct eligible facility.

**P5-15-AC19A — Positive**

- Given: An authenticated, appropriately scoped Collateral officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Register valid approved synthetic collateral and valuation, exact custody and encumbrance.
- Then: Reviewed recognized value, unique ref/lien and scope.

**Status:** NOT RUN.

**P5-15-AC19B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Ineligible type/owner or competing pledge beyond recognized value (P4-13-AC04B/06B).
- Then: Sanction blocked; no invented value or double lien.

**Status:** NOT RUN.

### P5-15-US20 — Bind quote and agreement to exact collateral and amount

**Priority:** P0 · **Journey:** J08

**As a** Loan Maker, **I want to** bind quote and agreement to exact collateral and amount, **so that** stale loan agreements cannot authorize funding.

**P5-15-AC20A — Positive**

- Given: An authenticated, appropriately scoped Loan Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Submit exact reviewed quote, 60,000 max fixture, valuation and accepted agreement.
- Then: Immutable application with correct exposure and pricing references.

**Status:** NOT RUN.

**P5-15-AC20B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Tamper amount/valuation/terms or destination after consent (P4-13-AC08B).
- Then: Invalidate quote/consent and resubmit; no stale sanction.

**Status:** NOT RUN.

### P5-15-US21 — Separate sanction and disbursement approval

**Priority:** P0 · **Journey:** J08

**As a** Loan Checker, **I want to** separate sanction and disbursement approval, **so that** approved application never implies actual loan payout.

**P5-15-AC21A — Positive**

- Given: An authenticated, appropriately scoped Loan Checker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Independent sanction under current reviewed exposure and custody; stage exact confirmed outbound.
- Then: Pending until external evidence; one receivable and active loan once posted.

**Status:** NOT RUN.

**P5-15-AC21B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Self-approve, wrong request, competing exposure or mismatched bank line (P4-13-AC09B).
- Then: No unauthorized disbursement; held on mismatch.

**Status:** NOT RUN.

### P5-15-US22 — Allocate loan payments to interest and principal correctly

**Priority:** P0 · **Journey:** J08

**As a** Collection executor, **I want to** allocate loan payments to interest and principal correctly, **so that** receipts match exact loan and obligations.

**P5-15-AC22A — Positive**

- Given: An authenticated, appropriately scoped Collection executor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Reviewed 600 interest and 5,600 receipt fixture, then 550 interest-only.
- Then: Principal 55,000 after first and unchanged with interest-only; GL matches.

**Status:** NOT RUN.

**P5-15-AC22B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Duplicate, wrong loan, invalid ordering or unapproved partial (P4-13-AC12B).
- Then: No extra allocation or posting; policy reason.

**Status:** NOT RUN.

### P5-15-US23 — Reconcile late partial loan payment and reversal

**Priority:** P0 · **Journey:** J08

**As a** Accountant, **I want to** reconcile late partial loan payment and reversal, **so that** actual arrears and outstanding remain explainable.

**P5-15-AC23A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Use approved late/partial fixture, post and independently reverse identified allocation.
- Then: Accrual/arrears/principal recalc trace and linked balanced correction (P4-13-AC13A).

**Status:** NOT RUN.

**P5-15-AC23B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Try direct delete or unapproved penalty.
- Then: Denied; original remains; no invented fee.

**Status:** NOT RUN.

### P5-15-US24 — Close loan and separately authorize release

**Priority:** P0 · **Journey:** J08

**As a** Loan officer, **I want to** close loan and separately authorize release, **so that** security remains held until all liabilities clear.

**P5-15-AC24A — Positive**

- Given: An authenticated, appropriately scoped Loan officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Reviewed foreclosure quote, confirmed full payment, independent release and custody handover.
- Then: Zero outstanding and exact approved release, record retained.

**Status:** NOT RUN.

**P5-15-AC24B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Another linked outstanding facility, missing receipt or self-approval (P4-13-AC15B).
- Then: Release denied, custody retained.

**Status:** NOT RUN.

### P5-15-US25 — Route overdue case through approved review

**Priority:** P0 · **Journey:** J09

**As a** Recovery officer, **I want to** route overdue case through approved review, **so that** automatic or unauthorized asset disposal is prevented.

**P5-15-AC25A — Positive**

- Given: An authenticated, appropriately scoped Recovery officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: SB-14 simulated reviewed case evidence, notices, approvals, exact synthetic proceeds and waterfall.
- Then: Actual stage transitions and approved allocation/shortfall/surplus, history.

**Status:** NOT RUN.

**P5-15-AC25B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Skip evidence/notice/approval, auto-dispose or direct adjustment (P4-13-AC16B).
- Then: Denied; custody/balance unchanged, exception owned.

**Status:** NOT RUN.

### P5-15-US26 — Reconcile loan, exposure and custody registers

**Priority:** P1 · **Journey:** J08/J11

**As a** Auditor, **I want to** reconcile loan, exposure and custody registers, **so that** sanction and posted receivable are clearly distinct.

**P5-15-AC26A — Positive**

- Given: An authenticated, appropriately scoped Auditor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Compare disbursements, allocations, outstanding, reservations, arrears, GL and custody register.
- Then: Reconciled actual as-of balances and scoped export.

**Status:** NOT RUN.

**P5-15-AC26B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Read foreign collateral or count sanction as receivable (P4-13-AC17A/B).
- Then: Denied or pending separated; actual historical limitation explicit.

**Status:** NOT RUN.

### P5-15-US27 — Use unified receipt centre and exact settlement

**Priority:** P0 · **Journey:** J10

**As a** Collection officer, **I want to** use unified receipt centre and exact settlement, **so that** cash and bank collection workflows align.

**P5-15-AC27A — Positive**

- Given: An authenticated, appropriately scoped Collection officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Select exact account/dues, preview split, confirm allowed payment, get durable receipt.
- Then: Exact paid amount and allocation matches journal and receipt.

**Status:** NOT RUN.

**P5-15-AC27B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Wrong account or same amount line used twice, fake confirmed flag.
- Then: No second payment/event or unauthorized post.

**Status:** NOT RUN.

### P5-15-US28 — Handle authorized vault and teller transfers

**Priority:** P0 · **Journey:** J10

**As a** Teller, **I want to** handle authorized vault and teller transfers, **so that** cash counts reflect verified movements.

**P5-15-AC28A — Positive**

- Given: An authenticated, appropriately scoped Teller, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Open valid shift, submit independent transfer and confirm destination.
- Then: Paired movement, pending transit separate; correct actual cash.

**Status:** NOT RUN.

**P5-15-AC28B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Insufficient vault funds, wrong destination, duplicate or unconfirmed transfer.
- Then: Denied/held, no phantom available cash.

**Status:** NOT RUN.

### P5-15-US29 — Match statements and resolve unknown settlements

**Priority:** P0 · **Journey:** J03/J10

**As a** Bank reconciler, **I want to** match statements and resolve unknown settlements, **so that** bank and GL reconcile without manual fabrication.

**P5-15-AC29A — Positive**

- Given: An authenticated, appropriately scoped Bank reconciler, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Stage synthetic statement, independent confirm, match exact line to one intent and reconcile.
- Then: Unique line consumption; opening/closing statement and GL tie with documented pending items.

**Status:** NOT RUN.

**P5-15-AC29B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Duplicate import, wrong currency/direction/account or force match unknown.
- Then: Conflict held; no duplicate or unverified post.

**Status:** NOT RUN.

### P5-15-US30 — Run due accrual batch idempotently

**Priority:** P0 · **Journey:** J11

**As a** Accountant, **I want to** run due accrual batch idempotently, **so that** scheduled interest is not falsely marked paid.

**P5-15-AC30A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Select fixed business period, preview, run twice with injected item failure and retry.
- Then: Per-account period key; processed/skipped/held/failed totals, trace and posted events only once.

**Status:** NOT RUN.

**P5-15-AC30B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Retry entire run after partial commit or use invalid closed date.
- Then: Only unposted eligible work or denial; no duplicate interest.

**Status:** NOT RUN.

### P5-15-US31 — Reconcile withholding and gross/net settlement

**Priority:** P0 · **Journey:** J05/J06/J11

**As a** Accountant, **I want to** reconcile withholding and gross/net settlement, **so that** tax and interest reporting tie to actual event.

**P5-15-AC31A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Use reviewed synthetic applicable tax rule, execute one payout; reconcile gross/net/withheld.
- Then: Gross = net + withheld, appropriate payable and statement journal.

**Status:** NOT RUN.

**P5-15-AC31B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Missing policy coverage or repeated deduction/event.
- Then: Hold or idempotent; no arbitrary tax default.

**Status:** NOT RUN.

### P5-15-US32 — Validate physical count and variance before shift close

**Priority:** P0 · **Journey:** J10/J11

**As a** Teller, **I want to** validate physical count and variance before shift close, **so that** cash close cannot mask unexplained difference.

**P5-15-AC32A — Positive**

- Given: An authenticated, appropriately scoped Teller, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Compute opening + posted in − out ± confirmed transfers, enter reviewed count.
- Then: Expected=count; exact independently authorized close snapshot.

**Status:** NOT RUN.

**P5-15-AC32B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Variance or unconfirmed close-critical transfer.
- Then: Close held; authorized correction/reconciliation route, no automatic balancing.

**Status:** NOT RUN.

### P5-15-US33 — Verify ledger and subledger reconciliation

**Priority:** P0 · **Journey:** J11

**As a** Accountant, **I want to** verify ledger and subledger reconciliation, **so that** every financial event balances to paise.

**P5-15-AC33A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Run illustrative cumulative fixture and actual event-to-journal checks.
- Then: 124,100 debits/credits and bank delta +100 for stated fixture; GL and subledgers match.

**Status:** NOT RUN.

**P5-15-AC33B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Duplicate posting or unexpected difference/suspense without evidence.
- Then: Explicit blocker, no direct balancing or false reconciliation.

**Status:** NOT RUN.

### P5-15-US34 — Close operational day atomically

**Priority:** P0 · **Journey:** J03/J11

**As a** Branch Checker, **I want to** close operational day atomically, **so that** business date rollover cannot race posting.

**P5-15-AC34A — Positive**

- Given: An authenticated, appropriately scoped Branch Checker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Review reconciled close snapshot, independently approve valid close and advance date.
- Then: Exactly one close/next date event, correct period and state.

**Status:** NOT RUN.

**P5-15-AC34B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Concurrent new posting, open close-critical unknown, stale snapshot or self-review.
- Then: Hold/recompute; no closure with unresolved blocker or stale posting.

**Status:** NOT RUN.

### P5-15-US35 — Handle late callback after date close

**Priority:** P0 · **Journey:** J11

**As a** Accountant, **I want to** handle late callback after date close, **so that** financial event posts only in valid period with trace.

**P5-15-AC35A — Positive**

- Given: An authenticated, appropriately scoped Accountant, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Receive verified delayed callback for existing intent after controlled date close under reviewed correction/posting rules.
- Then: Linked value/posting dates and reconciliation; no silent reopen.

**Status:** NOT RUN.

**P5-15-AC35B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Attempt backdate closed period or repeat external send.
- Then: Denied/held; no new transfer or overwrite historical journal.

**Status:** NOT RUN.

### P5-15-US36 — Deliver honest scoped operational reports

**Priority:** P0 · **Journey:** J11

**As a** Auditor, **I want to** deliver honest scoped operational reports, **so that** staff and oversight can reconcile actual results.

**P5-15-AC36A — Positive**

- Given: An authenticated, appropriately scoped Auditor, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Run member statement, share, deposit, savings, loan/custody, teller, bank, GL and applicable tax/reserve reports with exact as-of.
- Then: Posted/pending/scheduled separated, actual totals and scope; masked export trail.

**Status:** NOT RUN.

**P5-15-AC36B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Unsupported history or cross-branch unauthorized export.
- Then: Clearly unavailable or denied; no relabeled current totals or data leak.

**Status:** NOT RUN.

### P5-15-US37 — Issue member receipts and certificates after posting

**Priority:** P0 · **Journey:** J04/J05/J12

**As a** Document officer, **I want to** issue member receipts and certificates after posting, **so that** printed evidence reflects valid contract and settlement.

**P5-15-AC37A — Positive**

- Given: An authenticated, appropriately scoped Document officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Retrieve exact approved FD/RD/share/loan receipt/statement document and controlled reissue.
- Then: Trace exact version/posted event, watermark, original preserved.

**Status:** NOT RUN.

**P5-15-AC37B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Print fake receipt before event, duplicate issue or foreign download.
- Then: Blocked, no fabricated signature or foreign record.

**Status:** NOT RUN.

### P5-15-US38 — Review end-of-day incident and handoff

**Priority:** P1 · **Journey:** J11/J12

**As a** Operations owner, **I want to** review end-of-day incident and handoff, **so that** support can resume unfinished valid work safely.

**P5-15-AC38A — Positive**

- Given: An authenticated, appropriately scoped Operations owner, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: List held payments, current exceptions, owner and safe remediation; record next shift handoff.
- Then: Accurate pending state and linked evidence; no fake completed task.

**Status:** NOT RUN.

**P5-15-AC38B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Attempt ignore critical incident or manually resolve before verified evidence.
- Then: Held, assigned and not counted as resolved; no new posting.

**Status:** NOT RUN.
