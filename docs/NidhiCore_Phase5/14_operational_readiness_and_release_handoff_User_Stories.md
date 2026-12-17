# Operational readiness and release handoff — User stories & acceptance criteria

**Phase 5 | 20 stories / 40 criteria | All NOT RUN.**

Use separate independent scoped actors, synthetic fixture, fixed business date and disposable migrated sandbox. For every denial assert no unauthorized mutation, external initiation, inappropriate approval, posting, consumption or disclosure (denial audit may append). Capture exact matching assertion, build, run, source, actor, state and financial reconciliation where applicable.

### P5-14-US01 — View complete company readiness

**Priority:** P0 · **Journey:** J01

**As a** Company administrator, **I want to** view complete company readiness, **so that** I can locate all required upstream setup and operational tasks.

**P5-14-AC01A — Positive**

- Given: An authenticated, appropriately scoped Company administrator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Open scoped company/date dashboard with some effective and some missing prerequisite records.
- Then: Individual gates and actual states with observed/required, owner, expiry, route.

**Status:** NOT RUN.

**P5-14-AC01B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Remove approved legal profile or set future approval only.
- Then: Affected execution held, not pass by existence.

**Status:** NOT RUN.

### P5-14-US02 — Evaluate actual applicability and source bundle

**Priority:** P0 · **Journey:** J01

**As a** Compliance reviewer, **I want to** evaluate actual applicability and source bundle, **so that** scheme eligibility is based on reviewed current facts.

**P5-14-AC02A — Positive**

- Given: An authenticated, appropriately scoped Compliance reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Select company with approved dated regulatory bundle and verify source/version.
- Then: Correct effective scope and reason trace.

**Status:** NOT RUN.

**P5-14-AC02B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Expire source or mismatch legal entity/profile.
- Then: Unresolved/held; no auto-approval or alternate policy fallback.

**Status:** NOT RUN.

### P5-14-US03 — Evaluate audited NOF and reserve separately

**Priority:** P0 · **Journey:** J01

**As a** Finance reviewer, **I want to** evaluate audited NOF and reserve separately, **so that** approved inputs do not imply financial compliance.

**P5-14-AC03A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Use reviewed financial inputs and trace actual qualifying reserve vs required.
- Then: Distinct NOF/capacity and reserve outcomes, actual amounts.

**Status:** NOT RUN.

**P5-14-AC03B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Approved reserve input but insufficient qualifying funds.
- Then: Fail reserve; affected new operations held; service obligations separately evaluated.

**Status:** NOT RUN.

### P5-14-US04 — Evaluate bank, accounting and teller prerequisites

**Priority:** P0 · **Journey:** J01/J10

**As a** Finance administrator, **I want to** evaluate bank, accounting and teller prerequisites, **so that** authorized transactions have a valid posting route.

**P5-14-AC04A — Positive**

- Given: An authenticated, appropriately scoped Finance administrator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Verify open period, reviewed bank route, complete mapping and authorized teller shift.
- Then: Operation-specific readiness for bank/cash.

**Status:** NOT RUN.

**P5-14-AC04B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Close period, missing mapping, inactive shift or wrong branch.
- Then: Affected execution held with actual owning route; no journal.

**Status:** NOT RUN.

### P5-14-US05 — Expose member and share policy dependencies

**Priority:** P0 · **Journey:** J01/J04

**As a** Membership officer, **I want to** expose member and share policy dependencies, **so that** product setup and member eligibility are distinct.

**P5-14-AC05A — Positive**

- Given: An authenticated, appropriately scoped Membership officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Inspect active membership/share policy and eligible fixture member.
- Then: Company setup and exact member eligibility displayed separately.

**Status:** NOT RUN.

**P5-14-AC05B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Unapproved KYC or holdings below reviewed threshold.
- Then: Member action held with reason; no false company-wide failure.

**Status:** NOT RUN.

### P5-14-US06 — Evaluate capacity and effective limits

**Priority:** P0 · **Journey:** J01

**As a** Finance reviewer, **I want to** evaluate capacity and effective limits, **so that** approved products cannot exceed applicable company limits.

**P5-14-AC06A — Positive**

- Given: An authenticated, appropriately scoped Finance reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Load current deposit limit and posted/reserved exposure across branches.
- Then: Actual headroom and separate qualifying rule result.

**Status:** NOT RUN.

**P5-14-AC06B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Stale mismatched policy or aggregate headroom below request.
- Then: Affected product/operation blocked; exact reason.

**Status:** NOT RUN.

### P5-14-US07 — Show independent tax, closure and document readiness

**Priority:** P0 · **Journey:** J01

**As a** Compliance reviewer, **I want to** show independent tax, closure and document readiness, **so that** one approval cannot imply all policies valid.

**P5-14-AC07A — Positive**

- Given: An authenticated, appropriately scoped Compliance reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Configure applicable reviewed coverage for each enabled product and event.
- Then: Independent states and exact refs.

**Status:** NOT RUN.

**P5-14-AC07B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Tax only approved, closure or disclosure missing for RD.
- Then: Only valid service-specific actions allowed; missing gates explicit.

**Status:** NOT RUN.

### P5-14-US08 — Evaluate FD, RD, savings and lending scope independently

**Priority:** P0 · **Journey:** J01

**As a** Product administrator, **I want to** evaluate FD, RD, savings and lending scope independently, **so that** readiness reflects effective product and operation.

**P5-14-AC08A — Positive**

- Given: An authenticated, appropriately scoped Product administrator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Activate approved versions for one branch and reviewed savings exclusion.
- Then: Separate product and origination/funding/servicing states; reviewed N/A shown.

**Status:** NOT RUN.

**P5-14-AC08B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Wrong branch, future/retired scheme or unsupported calculation.
- Then: No eligibility for new business; historical obligations not silently frozen.

**Status:** NOT RUN.

### P5-14-US09 — Route blockers to exact accountable workflow

**Priority:** P0 · **Journey:** J01

**As a** Administrator, **I want to** route blockers to exact accountable workflow, **so that** teams resolve the correct underlying issue.

**P5-14-AC09A — Positive**

- Given: An authenticated, appropriately scoped Administrator, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Open missing tax/closure, branch and policy task links.
- Then: Exact responsible role and authorized subject; scoped counts match.

**Status:** NOT RUN.

**P5-14-AC09B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Foreign deep link or stale completion attempt.
- Then: Denied/read-only; no false resolved state.

**Status:** NOT RUN.

### P5-14-US10 — Review corrected setup with immutable revision

**Priority:** P0 · **Journey:** J01

**As a** Checker, **I want to** review corrected setup with immutable revision, **so that** remediation is independent and auditable.

**P5-14-AC10A — Positive**

- Given: An authenticated, appropriately scoped Checker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Maker submits fix, Checker returns then independently approves successor.
- Then: Old revision preserved; actual state refresh and re-evaluation.

**Status:** NOT RUN.

**P5-14-AC10B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Same-actor decision, changed payload or stale review.
- Then: Denied; gate remains held until valid approval and actual evaluation.

**Status:** NOT RUN.

### P5-14-US11 — Re-evaluate readiness on effective change

**Priority:** P0 · **Journey:** J01

**As a** Operations owner, **I want to** re-evaluate readiness on effective change, **so that** dashboard and direct commands agree.

**P5-14-AC11A — Positive**

- Given: An authenticated, appropriately scoped Operations owner, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Advance approved business date or invalidate policy after previous valid evaluation.
- Then: Recomputed view, reason and command gate.

**Status:** NOT RUN.

**P5-14-AC11B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Use stale green dashboard to submit financial command.
- Then: Server rechecks and blocks affected operation; no new posting.

**Status:** NOT RUN.

### P5-14-US12 — Import inherited Phase 4 carryovers without false pass

**Priority:** P0 · **Journey:** J02

**As a** QA lead, **I want to** import inherited Phase 4 carryovers without false pass, **so that** unexecuted requirements remain visible.

**P5-14-AC12A — Positive**

- Given: An authenticated, appropriately scoped QA lead, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Load exactly 23 reported NOT RUN original IDs, priorities and actions.
- Then: 19 P0, 4 P1; linked to separate Phase 5 journeys and original IDs.

**Status:** NOT RUN.

**P5-14-AC12B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Try mark inherited criterion passed by unrelated test or drop one from register.
- Then: Rejected/review needed; counts and historical status retained.

**Status:** NOT RUN.

### P5-14-US13 — Validate earlier Phase 4 reported PASS assertions

**Priority:** P0 · **Journey:** J02/J06

**As a** QA reviewer, **I want to** validate earlier Phase 4 reported PASS assertions, **so that** regression evidence matches original requirements.

**P5-14-AC13A — Positive**

- Given: An authenticated, appropriately scoped QA reviewer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Review reported 117 PASS against exact original action, build and artifacts; compare P4-11-AC04A vectors/method.
- Then: Verified only after matching evidence; different-method RD figures explicitly reviewed.

**Status:** NOT RUN.

**P5-14-AC13B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Treat 12,516 report as proof of conditional +15/+140/+635 without matching assumptions.
- Then: Evidence review pending; no automatic verified pass.

**Status:** NOT RUN.

### P5-14-US14 — Record current execution and retest evidence

**Priority:** P0 · **Journey:** J02/J12

**As a** QA tester, **I want to** record current execution and retest evidence, **so that** acceptance reflects what actually ran.

**P5-14-AC14A — Positive**

- Given: An authenticated, appropriately scoped QA tester, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Record criterion run with evidence and actual assertions; fail then retest successor.
- Then: History retained, reviewer and current result trace.

**Status:** NOT RUN.

**P5-14-AC14B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Claim PASS without evidence, required assertion or matching build.
- Then: Reject or mark evidence incomplete; no pass inflation.

**Status:** NOT RUN.

### P5-14-US15 — Verify local and hosted build parity

**Priority:** P0 · **Journey:** J02

**As a** Release engineer, **I want to** verify local and hosted build parity, **so that** release applies to deployed environment actually tested.

**P5-14-AC15A — Positive**

- Given: An authenticated, appropriately scoped Release engineer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Compare trusted SHA/migration/environment and execute scoped hosted sandbox smoke.
- Then: Matched validated only with actual evidence; local-only distinguished.

**Status:** NOT RUN.

**P5-14-AC15B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Hosted build mismatch or no hosted evidence.
- Then: Held/unverified; no claim latest hosted release passed.

**Status:** NOT RUN.

### P5-14-US16 — Prepare a scoped release manifest

**Priority:** P0 · **Journey:** J02

**As a** Release Maker, **I want to** prepare a scoped release manifest, **so that** decision binds relevant policies, tests and operations.

**P5-14-AC16A — Positive**

- Given: An authenticated, appropriately scoped Release Maker, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Assemble input versions, readiness, reconciliations, inherited and new criteria plus defects.
- Then: Immutable submitted digest, product/branch scope and status.

**Status:** NOT RUN.

**P5-14-AC16B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Omit a mandatory criterion, real evidence or dependency ref.
- Then: Draft held; no eligible approval.

**Status:** NOT RUN.

### P5-14-US17 — Decide sandbox handoff without production release

**Priority:** P0 · **Journey:** J02

**As a** Independent approver, **I want to** decide sandbox handoff without production release, **so that** test approval never moves real money.

**P5-14-AC17A — Positive**

- Given: An authenticated, appropriately scoped Independent approver, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Review approved scope with all applicable P0 and valid evidence, approve independently.
- Then: Scoped sandbox decision only; production false and separate.

**Status:** NOT RUN.

**P5-14-AC17B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Same actor, unresolved mandatory/high defect, attempted prod enable from review.
- Then: Denied; no live authorization.

**Status:** NOT RUN.

### P5-14-US18 — Revoke or supersede stale authorization

**Priority:** P0 · **Journey:** J02

**As a** Release owner, **I want to** revoke or supersede stale authorization, **so that** approved manifest cannot survive material change unnoticed.

**P5-14-AC18A — Positive**

- Given: An authenticated, appropriately scoped Release owner, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Policy, build or critical incident invalidates approved release.
- Then: Affected evaluation held, revocation history, explicit re-review.

**Status:** NOT RUN.

**P5-14-AC18B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Use old manifest for new operation or replay approval.
- Then: Denied; no stale grant.

**Status:** NOT RUN.

### P5-14-US19 — Document applicability exclusions

**Priority:** P0 · **Journey:** J01/J02

**As a** Compliance officer, **I want to** document applicability exclusions, **so that** unsupported services are not called ready.

**P5-14-AC19A — Positive**

- Given: An authenticated, appropriately scoped Compliance officer, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Independently review savings/lending not enabled with scope, evidence and reason.
- Then: Reviewed scoped N/A distinct from Pass, partial release explicit.

**Status:** NOT RUN.

**P5-14-AC19B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Mark unresolved mandatory statutory gate or critical defect N/A to bypass.
- Then: Denied; actual blocker remains.

**Status:** NOT RUN.

### P5-14-US20 — Open and export a prioritised blocker list

**Priority:** P1 · **Journey:** J01

**As a** Product owner, **I want to** open and export a prioritised blocker list, **so that** I can coordinate accountable fixes.

**P5-14-AC20A — Positive**

- Given: An authenticated, appropriately scoped Product owner, exact operation context and reviewed synthetic fixture with relevant prerequisites, unless stated otherwise.
- When: Filter scoped active issues and view actual values, severity and owner.
- Then: Counts and records align; authorized export masked, remediation linked.

**Status:** NOT RUN.

**P5-14-AC20B — Negative / boundary / recovery**

- Given: The same scoped operation with the specified invalid, competing, stale or failure condition.
- When: Attempt manually close without verified re-evaluation or export other tenant.
- Then: Not resolved or denied; audit preserved.

**Status:** NOT RUN.
