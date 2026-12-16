# 08 — Company Deposit Policy & Limits | Functional PRD

**NidhiCore Finance · Phase 3 · 15 December 2026**  
**Priority:** P0 · **Baseline:** `ed08103a` · **Status:** proposed implementation; tests NOT RUN; production NO-GO.

## 1. Business objective
Control the company-wide liability ceiling, permitted FD/RD/savings product envelope and current capacity before publication and acceptance. Separate a company limit from a product rate, member eligibility and a financial execution decision.

**Primary responsibility:** Finance Maker / independent Checker. Finance/CA/CS labels describe responsibilities and evidence, not guaranteed separate logins. Actual permission and effective authority are enforced by server.

**Existing navigation (source/handbook):** Deposits & Maturity → Manage deposit schemes → Company deposit policy → Independent review.

**Proposed navigation:** Company & Branches → Company Setup → Phase 3 → Company Deposit Policy & Limits. Link to the existing canonical editor and preserve authorized scope/return context. No duplicate configuration store.

## 2. Current baseline and implementation gap
Versioned policy drafts, review and synchronization to effective limits exist in policyRevisions.ts. Readiness at lines 964–965 combines active product and active limits only; historical handbook records legacy-limit fallback and missing policy linkage. Rule 14 row checks approved input existence. These are projection gaps, not evidence that every execution guard is absent.

The branch head was confirmed at `ed08103a4d3b426580383de2ca8766031a3a3755` during preparation. Selected source files were read; no local database, fresh CI or rendered workflow tests were run. Existing reports are historical evidence only.

## 3. Dependencies and client inputs
Consume Phase 1 reviewed legal entity, regulatory sources, audited financial facts and reserve evaluation; Phase 2 effective staff grants, bank/ledger/calendar and membership/share policy. Require company-approved business terms and evidence; preserve drafts when missing prerequisites but do not activate financial capabilities. In sandbox use clearly labelled synthetic evidence and fixtures only. Company-level settings apply to all relevant branches; branch grants and product restrictions may narrow but not override them.

| Field / configuration | Behavior and validation |
|---|---|
| Entity / effective dates / policy revision | Derived entity; stable unique code; inclusive/exclusive convention documented; no overlapping effective versions. |
| Statutory rule bundle / audited NOF / rate source | Read-only verified references from Phase 1; missing/stale/unresolved prevents publication or acceptance as applicable. |
| FD/RD min and max term; optional savings policy | Integer months with product-specific limits; special mortgage-linked RD treated as separate reviewed regime, not general relaxation. |
| Maximum annual rate and approved bands | Decimal % p.a.; normalize 8 or 8% explicitly; never confuse percentage points and basis points; stricter internal rate than applicable external ceiling permitted. |
| Company liability cap / optional branch sublimits | INR decimal, positive; no exceeding statutory ceiling; branch cap not additional company capacity; distinguish warnings and hard limits. |
| Counted exposure and reservations | Canonical liability components, valuation date and reservation policy from reviewed rule; no manually editable balance. |
| Change reason / evidence / approval | Required on submission; exact revision digest, independent reviewer and effective timestamp; approved payload immutable. |


## 4. Workflow and flowchart
```mermaid
flowchart TD
 A["Load statutory constraints"] --> B["Draft company limits"]
 B --> C["Calculate capacity & impact"]
 C --> D{"Independent review?"}
 D -->|Yes| E["Activate dated revision"]
 E --> G["Phase 4 schemes & execution checks"]
 D -->|No| F["Return / resolve blocker"]
 F --> B
```

### Step 1
Load Phase 1 legal status, regulatory rules, audited NOF and reserve evaluation. Show which fact is not yet available.

### Step 2
Propose internal limits, effective dates and optional branch allocations; save draft without enabling any product.

### Step 3
Run server diagnostics for source validity, tenure/rate limits, projected capacity and effect on existing schemes; resolve all hard errors.

### Step 4
Submit immutable revision for independent review; Checker examines actual data and returns/rejects or approves.

### Step 5
Resolve effective version at business date; sync canonical limits without rewriting old contracts. Reevaluate all affected products and eligibility.

### Step 6
At each opening/funding/renewal command recompute exposure and applicable controls inside transaction; reserve/release capacity idempotently.

## 5. Screen-level UI/UX requirements
### P3-S03 — Deposit policy overview
Current, future and historical versions; date/branch filters; statutory vs internal limit; approved NOF and deposit exposure; compare and propose actions.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S04 — Policy limits wizard
Step 1 source and scope, step 2 tenure/rate/amount limits, step 3 capacity and branch allocation, step 4 simulation and review. Save resumable draft; show INR and % p.a. units.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S05 — Capacity and diagnostics
Company liability, pending reservations, projected liability, statutory and company caps, headroom, reserve result and as-of date; inspect fact sources; no edit of computed totals.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S06 — Independent limits review
Immutable proposal diff, regulatory version and evidence, calculations, impacted products and effective dates; approve, return, reject with notes; no self-review.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

## 6. Functional and backend contract
Use existing NidhiDepositPolicyRevision and effective limit synchronization; inspect schema before migration. Proposed read model returns revisionId, statutoryCeiling, companyCeiling, countedLiability, pendingExposure, availableHeadroom, asOf, ruleDecision, evidenceRefs and permittedActions. Resolve policy by entity, product applicability and value date; lock company exposure/reservations during acceptance. A branch transfer must not increase company headroom. Never overwrite current limits through a scheme builder. Keep contract terms pinned while checking current legal acceptance restrictions at new business actions.

### Common API and storage constraints
- Reuse existing services and command endpoints after checking actual schemas; proposed read/write operations are logical contracts, not claims of existing endpoints. Read catalogue/detail, save draft with expected revision, validate, submit, review, resolve effective record, simulate and evaluate readiness. Financial execution remains in its canonical module.
- Validate at API and transaction boundary: actor scope, distinct reviewer, source version, evidence integrity, effective date, immutable payload and optimistic concurrency. Monetary state updates, authorization consumption and journal events must be atomic/idempotent; retries return original outcome or an explicit stale-state error.
- Return stable business reason codes plus localized message, observed/required values, responsible role, allowed actions and scoped next route. No technical hash entry for staff.
- Use additive migrations with dry-run crosswalk, backup/rollback plan and legacy exceptions. Never backfill unknown approvals, signatures, evidence or financial events. Preserve existing member, shares, nominee and posted ledger records.

## 7. Calculation and example
Synthetic example only: approved NOF ₹45,00,000 × ordinary multiplier 20 = ₹9,00,00,000. Company cap ₹8,00,00,000; counted liability ₹4,50,00,000; pending reservations ₹50,00,000 if included by internal policy → operational headroom ₹3,00,00,000. If pending exposure already counted, do not count it twice. An accepted ₹1,00,000 consumes headroom once. Reserve readiness remains a separate check. Workbook rates 10.25% FD / RD 9–11% and 36-month plan cannot fit the earlier sandbox 8% and 24-month caps; review rather than silently expand.

## 8. Verification and handoff
Run the paired story criteria in [08_company_deposit_policy_and_limits_User_Stories.md](08_company_deposit_policy_and_limits_User_Stories.md); all results start NOT RUN. Collect actual rendered Maker/Checker evidence, API response, database assertions and journal/settlement reconciliation where applicable. Check direct API denial, stale versions, cross-tenant access and repeat execution. Record unresolved dependencies as BLOCKED. Section completion requires effective reviewed configuration, correct evaluations, no critical defects and traceable acceptance. Phase 4 can consume only applicable references; production is still disabled.

## 9. Source references
- [lib/nidhi/deposits/policyRevisions.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts)
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [lib/nidhi/deposits/terms.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/terms.ts)
- Original handbook chapter in `source_baseline/`.
- See master PRD for regulatory references and legal verification gates.
