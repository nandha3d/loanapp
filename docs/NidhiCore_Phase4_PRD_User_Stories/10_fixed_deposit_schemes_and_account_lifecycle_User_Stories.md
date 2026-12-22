# Fixed Deposit schemes & account lifecycle — User stories & acceptance criteria

**Phase 4 | 15 stories / 30 criteria | All NOT RUN.**

Run in a disposable migrated sandbox with synthetic records, reviewed fixture terms, fixed business date, separate authorized actors and matching effective prerequisites unless the criterion specifies a missing/invalid input. For denial cases assert no unauthorized mutation, new financial event, capacity change or disclosure leak. For financial criteria capture API response, exact ledger/event references and reconciliation; for UI capture rendering and same server result. Record actual result, evidence, tester, reviewer, build, date and defects in the register.

### P4-10-US01 — Create a reusable FD draft

**Priority:** P0

**As a** Product Maker, **I want to** create a reusable FD draft, **so that** staff quote consistent approved terms.

**P4-10-AC01A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Enter FD code, allowed 50,000/12m band, method and payout, save and reload.
- Then: All entered fields including closure/tax/disclosure and calendar refs round-trip; still draft.

**Status:** NOT RUN.

**P4-10-AC01B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Leave required field blank, enter negative amount or ambiguous percentage.
- Then: Precise errors, no approval or publish.

**Status:** NOT RUN.

### P4-10-US02 — Validate FD rate and tenure boundaries

**Priority:** P0

**As a** Finance reviewer, **I want to** validate FD rate and tenure boundaries, **so that** pricing remains within approved company policy.

**P4-10-AC02A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer and a reviewed synthetic fixture at a fixed business date.
- When: Preview candidate at exact min/max and amount/term band edges.
- Then: Exactly one allowed rate per input, trace with matching policy.

**Status:** NOT RUN.

**P4-10-AC02B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Use gaps/overlap or 10.25% candidate against approved 8% fixture cap.
- Then: Invalid product publication rejected; no auto-cap increase.

**Status:** NOT RUN.

### P4-10-US03 — Configure supported FD payout methods

**Priority:** P0

**As a** Product Maker, **I want to** configure supported FD payout methods, **so that** periodic and cumulative products are not confused.

**P4-10-AC03A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Compare V1 maturity and V2 periodic fixtures with approved method and calendar.
- Then: Explicit annual rate, schedule and gross values; residual reconciles.

**Status:** NOT RUN.

**P4-10-AC03B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Select unsupported frequency, day count or stub handling.
- Then: Hold draft with capability blocker, no fabricated schedule.

**Status:** NOT RUN.

### P4-10-US04 — Approve and publish exact FD scheme

**Priority:** P0

**As a** Checker, **I want to** approve and publish exact FD scheme, **so that** only authorized versions become available.

**P4-10-AC04A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Review policy diff, representative quotes, evidence and approve future start.
- Then: Scheduled until business-date start, active within permitted scope.

**Status:** NOT RUN.

**P4-10-AC04B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try premature use, wrong branch, missing applicable policy or self-approval.
- Then: No new FD available, no record/posting.

**Status:** NOT RUN.

### P4-10-US05 — Choose correct FD scheme from Member 360

**Priority:** P0

**As a** Member service Maker, **I want to** choose correct FD scheme from Member 360, **so that** the selected member gets the intended product.

**P4-10-AC05A — Positive**

- Given: An authenticated, appropriately scoped Member service Maker and a reviewed synthetic fixture at a fixed business date.
- When: Open FD for eligible member with qualifying holdings and two published FD schemes.
- Then: Only eligible FD list; exact member/branch context preserved.

**Status:** NOT RUN.

**P4-10-AC05B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: No active FD but RD exists; try expired or foreign member.
- Then: No RD fallback; role-aware setup or eligibility blocker.

**Status:** NOT RUN.

### P4-10-US06 — Obtain authoritative FD quotation

**Priority:** P0

**As a** Member service Maker, **I want to** obtain authoritative FD quotation, **so that** the member sees precise contract cash flows.

**P4-10-AC06A — Positive**

- Given: An authenticated, appropriately scoped Member service Maker and a reviewed synthetic fixture at a fixed business date.
- When: Quote FD-V1; inspect principal, 8% annual, maturity, gross and trace.
- Then: 4,000 gross and 54,000 maturity if selected fixture mode supported.

**Status:** NOT RUN.

**P4-10-AC06B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Modify amount, tenure, date, payout instruction or expiry before apply.
- Then: Old quote invalid, submission blocked until requote.

**Status:** NOT RUN.

### P4-10-US07 — Capture member acceptance and submit exact contract

**Priority:** P0

**As a** Member service Maker, **I want to** capture member acceptance and submit exact contract, **so that** consent matches displayed terms.

**P4-10-AC07A — Positive**

- Given: An authenticated, appropriately scoped Member service Maker and a reviewed synthetic fixture at a fixed business date.
- When: Accept approved rendering and nominee/destination, submit.
- Then: Application pins quote, disclosure digest, input/member and policy versions.

**Status:** NOT RUN.

**P4-10-AC07B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Alter quote/consent, missing nominee when required or generic checkbox only.
- Then: Stale/missing acceptance held; no application approval bypass.

**Status:** NOT RUN.

### P4-10-US08 — Independently approve FD opening

**Priority:** P0

**As a** Checker, **I want to** independently approve FD opening, **so that** funding only follows correct authorization.

**P4-10-AC08A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Review exact eligible application, approve.
- Then: Pending funding; no principal liability/receipt before actual confirmed payment.

**Status:** NOT RUN.

**P4-10-AC08B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Use another same-member application's task or stale approval.
- Then: Denied; other application and journal unchanged.

**Status:** NOT RUN.

### P4-10-US09 — Confirm FD funding and activate account

**Priority:** P0

**As a** Settlement executor, **I want to** confirm FD funding and activate account, **so that** receipt matches one actual payment.

**P4-10-AC09A — Positive**

- Given: An authenticated, appropriately scoped Settlement executor and a reviewed synthetic fixture at a fixed business date.
- When: Stage and confirm exact 50,000 incoming line; fund.
- Then: One liability/receipt and active account; durable reference and certificate issuance job.

**Status:** NOT RUN.

**P4-10-AC09B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Wrong amount, direction, bank, branch, date or duplicate confirmation/cap breach.
- Then: Blocked or original result on identical replay; no double fund or receipt.

**Status:** NOT RUN.

### P4-10-US10 — Manage multiple FD contracts per member

**Priority:** P0

**As a** Account officer, **I want to** manage multiple FD contracts per member, **so that** each placement remains independent.

**P4-10-AC10A — Positive**

- Given: An authenticated, appropriately scoped Account officer and a reviewed synthetic fixture at a fixed business date.
- When: Open two FDs of equal principal with different dates and find each Account 360.
- Then: Distinct numbers, receipts, quotes, schedules and certificate refs; aggregate sum correct.

**Status:** NOT RUN.

**P4-10-AC10B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try top-up or reuse payment/quote from account A for B.
- Then: Unsupported top-up and cross-account reuse denied.

**Status:** NOT RUN.

### P4-10-US11 — Accrue and pay FD interest correctly

**Priority:** P0

**As a** Accountant, **I want to** accrue and pay FD interest correctly, **so that** periodic payout is distinct from principal.

**P4-10-AC11A — Positive**

- Given: An authenticated, appropriately scoped Accountant and a reviewed synthetic fixture at a fixed business date.
- When: Use FD-V2/V3 reviewed vectors and execute authorized accrual/payout.
- Then: Gross calculation trace, tax/net reconciliation, paid interest tracked separately.

**Status:** NOT RUN.

**P4-10-AC11B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Repeat period or correct prior event via unauthorized direct edit.
- Then: No double accrual/payout; only linked approved correction permitted.

**Status:** NOT RUN.

### P4-10-US12 — Settle normal FD maturity or approved renewal

**Priority:** P0

**As a** Settlement executor, **I want to** settle normal FD maturity or approved renewal, **so that** principal and remaining interest are paid once.

**P4-10-AC12A — Positive**

- Given: An authenticated, appropriately scoped Settlement executor and a reviewed synthetic fixture at a fixed business date.
- When: Use FD-V4 and reviewed payout instruction; confirm settlement or create approved linked renewal.
- Then: 53,000 remaining gross fixture; old contract closed, separate renewal record if chosen.

**Status:** NOT RUN.

**P4-10-AC12B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Repeat execution, changed destination or unavailable renewal scheme.
- Then: No duplicate payout; re-review or hold renewal, existing liability preserved.

**Status:** NOT RUN.

### P4-10-US13 — Handle premature closure and exceptional claim

**Priority:** P0

**As a** Claims officer, **I want to** handle premature closure and exceptional claim, **so that** settlement follows reviewed policy and lien checks.

**P4-10-AC13A — Positive**

- Given: An authenticated, appropriately scoped Claims officer and a reviewed synthetic fixture at a fixed business date.
- When: Quote eligible elapsed-period or documented claim with paid interest, tax and approved claimant.
- Then: Calculation trace, independent review and exact net payment.

**Status:** NOT RUN.

**P4-10-AC13B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try ordinary locked period, missing claim evidence, lien or unsupported part closure.
- Then: No payout; actual policy reason and required remediation.

**Status:** NOT RUN.

### P4-10-US14 — Issue and reissue accurate FD certificates

**Priority:** P0

**As a** Document officer, **I want to** issue and reissue accurate FD certificates, **so that** members receive exact immutable terms.

**P4-10-AC14A — Positive**

- Given: An authenticated, appropriately scoped Document officer and a reviewed synthetic fixture at a fixed business date.
- When: Issue post-activation certificate, print and retrieve after v2 published.
- Then: Original version, receipt, approved template digest and sandbox watermark unchanged.

**Status:** NOT RUN.

**P4-10-AC14B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Attempt duplicate issue, fabricated signature or foreign download.
- Then: No second active document or sensitive leak; controlled reissue only.

**Status:** NOT RUN.

### P4-10-US15 — Reconcile FD portfolio and maturity reports

**Priority:** P1

**As a** Auditor, **I want to** reconcile FD portfolio and maturity reports, **so that** posted principal and interest remain explainable.

**P4-10-AC15A — Positive**

- Given: An authenticated, appropriately scoped Auditor and a reviewed synthetic fixture at a fixed business date.
- When: Compare FD register, maturity queue and GL at selected date.
- Then: Distinct contracts and accurate outstanding/accrued/paid/tax totals.

**Status:** NOT RUN.

**P4-10-AC15B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Compare future scheduled payout against actual posted event and closed contract.
- Then: Schedule NOT counted as paid; closed balance correct.

**Status:** NOT RUN.
