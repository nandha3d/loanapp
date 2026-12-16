# Secured lending schemes & loan lifecycle — User stories & acceptance criteria

**Phase 4 | 17 stories / 34 criteria | All NOT RUN.**

Run in a disposable migrated sandbox with synthetic records, reviewed fixture terms, fixed business date, separate authorized actors and matching effective prerequisites unless the criterion specifies a missing/invalid input. For denial cases assert no unauthorized mutation, new financial event, capacity change or disclosure leak. For financial criteria capture API response, exact ledger/event references and reconciliation; for UI capture rendering and same server result. Record actual result, evidence, tester, reviewer, build, date and defects in the register.

### P4-13-US01 — Version effective lending terms

**Priority:** P0

**As a** Compliance Maker, **I want to** version effective lending terms, **so that** loan schemes use reviewed policy inputs.

**P4-13-AC01A — Positive**

- Given: An authenticated, appropriately scoped Compliance Maker and a reviewed synthetic fixture at a fixed business date.
- When: Enter reviewed collateral scope, exposure, valuation, LTV, pricing/spread and authority.
- Then: Exact revision and evidence; no active change until approval.

**Status:** NOT RUN.

**P4-13-AC01B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Missing current legal/financial rule source or dummy evidence hash.
- Then: Held; no defaults or fabricated approval.

**Status:** NOT RUN.

### P4-13-US02 — Build secured loan scheme

**Priority:** P0

**As a** Product Maker, **I want to** build secured loan scheme, **so that** staff can quote reusable approved terms.

**P4-13-AC02A — Positive**

- Given: An authenticated, appropriately scoped Product Maker and a reviewed synthetic fixture at a fixed business date.
- When: Create scheme linked to approved lending terms, amount/tenure, method and allocation.
- Then: Validated inputs and representative quote; actual supported method persisted.

**Status:** NOT RUN.

**P4-13-AC02B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Rate/tenure/LTV outside approved terms or unsupported method.
- Then: Publication blocked; precise diagnostics.

**Status:** NOT RUN.

### P4-13-US03 — Review and publish lending scheme independently

**Priority:** P0

**As a** Checker, **I want to** review and publish lending scheme independently, **so that** only valid scope becomes available.

**P4-13-AC03A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Review exact terms, evidence and sample schedule; approve future version.
- Then: Scheduled then available; old contract preserved.

**Status:** NOT RUN.

**P4-13-AC03B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Self-approval or overlapping effective versions.
- Then: Rejected; no extra availability.

**Status:** NOT RUN.

### P4-13-US04 — Record and verify eligible collateral ownership

**Priority:** P0

**As a** Collateral officer, **I want to** record and verify eligible collateral ownership, **so that** lending is backed by known valid security.

**P4-13-AC04A — Positive**

- Given: An authenticated, appropriately scoped Collateral officer and a reviewed synthetic fixture at a fixed business date.
- When: Register approved category with ownership, source, value, identity and custody evidence.
- Then: Exact unique collateral reference, verification and history.

**Status:** NOT RUN.

**P4-13-AC04B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Ineligible type, missing ownership evidence or mismatched member.
- Then: Appraisal/sanction blocked; no invented value.

**Status:** NOT RUN.

### P4-13-US05 — Record current recognized value

**Priority:** P0

**As a** Valuer, **I want to** record current recognized value, **so that** LTV uses current approved valuation.

**P4-13-AC05A — Positive**

- Given: An authenticated, appropriately scoped Valuer and a reviewed synthetic fixture at a fixed business date.
- When: Submit dated independent valuation and reviewed haircut on synthetic collateral.
- Then: Eligible value derived, expiry and source trace.

**Status:** NOT RUN.

**P4-13-AC05B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Use stale valuation/unauthorized valuer or altered evidence.
- Then: Held; no valid maximum based on stale data.

**Status:** NOT RUN.

### P4-13-US06 — Manage pledge and encumbrance

**Priority:** P0

**As a** Custodian, **I want to** manage pledge and encumbrance, **so that** collateral cannot be overcommitted.

**P4-13-AC06A — Positive**

- Given: An authenticated, appropriately scoped Custodian and a reviewed synthetic fixture at a fixed business date.
- When: Record custody and link exact FD or physical collateral to authorized facility.
- Then: One scoped encumbrance and custody audit; deposit lien visible where linked.

**Status:** NOT RUN.

**P4-13-AC06B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Concurrent facility tries reuse beyond recognized value or member-only link.
- Then: Blocked; no double pledge or unauthorized closure.

**Status:** NOT RUN.

### P4-13-US07 — Quote eligible secured loan

**Priority:** P0

**As a** Loan Maker, **I want to** quote eligible secured loan, **so that** member sees valid principal and schedule.

**P4-13-AC07A — Positive**

- Given: An authenticated, appropriately scoped Loan Maker and a reviewed synthetic fixture at a fixed business date.
- When: Use LON-V1 with value 100,000, approved LTV 70%, headroom 60,000 and scheme max 80,000.
- Then: Maximum 60,000; exact pricing and schedule plus exposure trace.

**Status:** NOT RUN.

**P4-13-AC07B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Request 60,001, expired valuation, unapproved member or pricing breach.
- Then: Quote/apply rejected or held; no exception by arbitrary override.

**Status:** NOT RUN.

### P4-13-US08 — Submit exact application and agreement

**Priority:** P0

**As a** Loan Maker, **I want to** submit exact application and agreement, **so that** sanction is based on accepted terms.

**P4-13-AC08A — Positive**

- Given: An authenticated, appropriately scoped Loan Maker and a reviewed synthetic fixture at a fixed business date.
- When: Accept server quote and approved agreements for exact collateral/member/destination.
- Then: Immutable application, separate sanction request.

**Status:** NOT RUN.

**P4-13-AC08B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Change amount, valuation, terms or destination after acceptance.
- Then: Invalidate quote/consent and resubmit; no stale sanction.

**Status:** NOT RUN.

### P4-13-US09 — Independently sanction loan

**Priority:** P0

**As a** Checker, **I want to** independently sanction loan, **so that** application does not equal disbursement.

**P4-13-AC09A — Positive**

- Given: An authenticated, appropriately scoped Checker and a reviewed synthetic fixture at a fixed business date.
- When: Review exact quote, current exposure/custody/evidence and sanction.
- Then: Sanctioned pending disbursement; no principal receivable yet.

**Status:** NOT RUN.

**P4-13-AC09B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Self-approve, wrong request ID, competing exposure above limit.
- Then: Rejected; no new disbursement authorization.

**Status:** NOT RUN.

### P4-13-US10 — Execute confirmed disbursement

**Priority:** P0

**As a** Settlement executor, **I want to** execute confirmed disbursement, **so that** loan activates only after real authorized settlement.

**P4-13-AC10A — Positive**

- Given: An authenticated, appropriately scoped Settlement executor and a reviewed synthetic fixture at a fixed business date.
- When: Confirm 60,000 exact outbound intent to approved destination; execute.
- Then: One active loan and balanced receivable/bank journal; one disbursement ref.

**Status:** NOT RUN.

**P4-13-AC10B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Wrong bank line/destination, revoked authority, expired valuation or replay.
- Then: No unauthorized/double disbursement; reconcile unknown outcomes.

**Status:** NOT RUN.

### P4-13-US11 — Display exact loan schedule and outstanding

**Priority:** P0

**As a** Account officer, **I want to** display exact loan schedule and outstanding, **so that** staff distinguish principal and interest.

**P4-13-AC11A — Positive**

- Given: An authenticated, appropriately scoped Account officer and a reviewed synthetic fixture at a fixed business date.
- When: Use LON-V2 and show initial 60,000 principal and 600 accrued for reviewed period.
- Then: Scheduled amounts separate from actual, exact terms and lien visible.

**Status:** NOT RUN.

**P4-13-AC11B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Scheme rate changed or another same-member loan selected.
- Then: Old contract does not silently reprice; correct loan shown.

**Status:** NOT RUN.

### P4-13-US12 — Allocate loan repayment per approved contract

**Priority:** P0

**As a** Collection executor, **I want to** allocate loan repayment per approved contract, **so that** interest and principal reductions are accurate.

**P4-13-AC12A — Positive**

- Given: An authenticated, appropriately scoped Collection executor and a reviewed synthetic fixture at a fixed business date.
- When: Post LON-V2 5,600 receipt interest-first, then LON-V3 550 interest-only.
- Then: Principal 55,000 and remains 55,000 after interest-only; journal matched.

**Status:** NOT RUN.

**P4-13-AC12B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Duplicate receipt, wrong loan, invalid order or unauthorized partial repayment.
- Then: No extra allocation, unsupported behavior held.

**Status:** NOT RUN.

### P4-13-US13 — Manage late repayment and linked correction

**Priority:** P0

**As a** Accountant, **I want to** manage late repayment and linked correction, **so that** delinquency does not rewrite history.

**P4-13-AC13A — Positive**

- Given: An authenticated, appropriately scoped Accountant and a reviewed synthetic fixture at a fixed business date.
- When: Post valid late/partial payment, authorize reversal of specified allocation.
- Then: Actual arrears/interest and principal recalculated per approved method; lineage.

**Status:** NOT RUN.

**P4-13-AC13B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Try unapproved penalty, closed period bypass or delete journal.
- Then: Denied; no invented fee or erased history.

**Status:** NOT RUN.

### P4-13-US14 — Quote and settle foreclosure

**Priority:** P0

**As a** Loan officer, **I want to** quote and settle foreclosure, **so that** all obligations reconcile before closure.

**P4-13-AC14A — Positive**

- Given: An authenticated, appropriately scoped Loan officer and a reviewed synthetic fixture at a fixed business date.
- When: Use LON-V4 55,550 due, exact authorized settlement.
- Then: Zero principal/interest after confirmed receipt; closed state and custody still separate.

**Status:** NOT RUN.

**P4-13-AC14B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Partial/unknown payout, expired quote or duplicate execute.
- Then: Held until reconciled; no duplicate settlement.

**Status:** NOT RUN.

### P4-13-US15 — Release collateral only after authorization

**Priority:** P0

**As a** Custodian, **I want to** release collateral only after authorization, **so that** security is not returned while obligations remain.

**P4-13-AC15A — Positive**

- Given: An authenticated, appropriately scoped Custodian and a reviewed synthetic fixture at a fixed business date.
- When: After full reconciled closure and all encumbrances cleared, independent release with handover evidence.
- Then: Released status, custody receipt and preserved history.

**Status:** NOT RUN.

**P4-13-AC15B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Outstanding another linked loan, missing receipt or self-approval.
- Then: Release denied; collateral stays held.

**Status:** NOT RUN.

### P4-13-US16 — Route delinquency and realization to reviewed workflow

**Priority:** P0

**As a** Recovery officer, **I want to** route delinquency and realization to reviewed workflow, **so that** unsupported enforcement cannot bypass policy.

**P4-13-AC16A — Positive**

- Given: An authenticated, appropriately scoped Recovery officer and a reviewed synthetic fixture at a fixed business date.
- When: Open overdue case, record approved notice/evidence and assigned authority.
- Then: Reviewed workflow with no automatic transfer or sale; appropriate accounting if supported.

**Status:** NOT RUN.

**P4-13-AC16B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Attempt automatic disposal or direct adjustment without approval.
- Then: Blocked; custody and loan history unchanged.

**Status:** NOT RUN.

### P4-13-US17 — Reconcile lending and security registers

**Priority:** P1

**As a** Auditor, **I want to** reconcile lending and security registers, **so that** company exposure and custody can be verified.

**P4-13-AC17A — Positive**

- Given: An authenticated, appropriately scoped Auditor and a reviewed synthetic fixture at a fixed business date.
- When: Compare disbursements, allocations, arrears, exposure, GL and collateral register as of date.
- Then: Outstanding and reservations align, scoped export with evidence.

**Status:** NOT RUN.

**P4-13-AC17B — Negative / boundary / recovery**

- Given: The same product/account/operation context, with the stated invalid, competing or boundary condition.
- When: Read foreign collateral or count sanction as posted receivable.
- Then: Denied or pending separated; no inflated loan balance.

**Status:** NOT RUN.
