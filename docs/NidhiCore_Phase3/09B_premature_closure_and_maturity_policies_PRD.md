# 09B — Premature Closure & Maturity Policies | Functional PRD

**NidhiCore Finance · Phase 3 · 15 December 2026**  
**Priority:** P0 · **Baseline:** `ed08103a` · **Status:** proposed implementation; tests NOT RUN; production NO-GO.

## 1. Business objective
Configure law-bounded repayment, maturity, renewal and exception policies; produce a traceable account-level quotation and authorization without changing accepted terms or paying twice.

**Primary responsibility:** Finance Maker / Compliance Checker. Finance/CA/CS labels describe responsibilities and evidence, not guaranteed separate logins. Actual permission and effective authority are enforced by server.

**Existing navigation (source/handbook):** Deposits & Maturity → Manage deposit schemes → Scheme builder → Closure & maturity; Maturity & Closure for servicing.

**Proposed navigation:** Company & Branches → Company Setup → Phase 3 → Premature Closure & Maturity Policies. Link to the existing canonical editor and preserve authorized scope/return context. No duplicate configuration store.

## 2. Current baseline and implementation gap
DepositSetupWorkspace.tsx binds cls-rule-13-6 and embedded closure settings. The commit message reports Rule 13(6) bounds enforced and earlier DEP report documents lock-in rejection and claim quote. Independent template/policy readiness and full boundary execution still need verification. The client workbook chart is not a verified lawful policy.

The branch head was confirmed at `ed08103a4d3b426580383de2ca8766031a3a3755` during preparation. Selected source files were read; no local database, fresh CI or rendered workflow tests were run. Existing reports are historical evidence only.

## 3. Dependencies and client inputs
Consume Phase 1 reviewed legal entity, regulatory sources, audited financial facts and reserve evaluation; Phase 2 effective staff grants, bank/ledger/calendar and membership/share policy. Require company-approved business terms and evidence; preserve drafts when missing prerequisites but do not activate financial capabilities. In sandbox use clearly labelled synthetic evidence and fixtures only. Company-level settings apply to all relevant branches; branch grants and product restrictions may narrow but not override them.

| Field / configuration | Behavior and validation |
|---|---|
| Policy code / category / dates / source | FD and RD scope, effective dates, reviewed Rule 13(6) clause and applicability; no blanket override. |
| Ordinary lock-in and no-interest boundaries | Use reviewed calendar-month convention and precise inclusive/exclusive boundary behavior; no days/30 substitution. |
| Elapsed-period rate schedule / reduction | Approved rate applicable to actual run period and rule-based reduction in percentage points; do not simply subtract from contract rate. |
| Prior interest / tax reconciliation | Canonical posted gross amounts, prior payouts/deductions and approved recovery method; tax corrections routed separately. |
| RD actual receipts / schedule | Actual dated instalments and allocation, default handling under contract; no interest on unpaid instalments. |
| Claim and lien handling | Separate death/eligible claimant path; documentary evidence and entitlement, encumbrance clearance, independent approval. |
| Maturity / renewal instructions | Payout or new contract, notice/calendar and explicit authority; unclaimed handling per approved policy. |
| Settlement / amount / rounding | Read-only quote and calculation trace; idempotent payout and financial close, ledger reference. |


## 4. Workflow and flowchart
```mermaid
flowchart TD
 A["Load applicable closure law"] --> B["Draft closure & maturity policy"]
 B --> C["Simulate boundaries and claims"]
 C --> D{"Independent review?"}
 D -->|Yes| E["Bind approved terms to scheme"]
 E --> G["Quote and execute authorized account action"]
 D -->|No| F["Return / resolve blocker"]
 F --> B
```

### Step 1
Load approved statutory closure constraints and company limits; choose FD or RD and relevant contract applicability.

### Step 2
Define ordinary closure rules and approved elapsed-period rate basis, maturity and renewal handling; compare against client workbook chart.

### Step 3
Configure distinct exceptional claimant workflow, lien conditions and evidence; no generic waiver.

### Step 4
Simulate exact boundaries, monthly payout recovery and RD missed contribution examples; reconcile tax and prior postings.

### Step 5
Submit policy revision; independent Checker approves; schemes bind approved version. Existing contracts retain accepted terms subject to applicable law.

### Step 6
For servicing use exact account and date, refreshed server quote, authority and settlement; close once or create separately authorized renewal contract.

## 5. Screen-level UI/UX requirements
### P3-S11 — Closure & maturity catalogue
Policies by FD/RD, effective date, regulatory source, applicability and linked schemes; compare versions and preview.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S12 — Closure rule editor
Ordinary lock-in, no-interest window, elapsed-term rate lookup and reduction, date/calendar basis, exceptional claim and lien holds; show statutory bounds read-only.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S13 — Settlement simulator & approval
Representative exact-date scenarios, prior gross interest, tax, contribution history, net adjustments and reason codes; compare current/proposed revision; independent review.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S14 — Account closure/renewal handoff
Select exact account, quote, reason and date; evidence/claimant, lien status, payout route, approval and execution status; link existing servicing workspace.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

## 6. Functional and backend contract
Retain existing canonical deposit terms, maturity/closure and accounting engines. A policy revision references the approved source, date conventions, ordinary rule and exception rule; scheme pins version and contract snapshot. Quote references account/version, event/receipt snapshot, requested date, ordinary/claim reason, rate lookup, paid interest, withholding trace and lien status; expire on relevant change. Execution rechecks facts and authority under lock, consumes payout evidence once and preserves original contract, settlement and reversal history. Renewal is a new linked contract; never overwrite old maturity date or silently roll principal.

### Common API and storage constraints
- Reuse existing services and command endpoints after checking actual schemas; proposed read/write operations are logical contracts, not claims of existing endpoints. Read catalogue/detail, save draft with expected revision, validate, submit, review, resolve effective record, simulate and evaluate readiness. Financial execution remains in its canonical module.
- Validate at API and transaction boundary: actor scope, distinct reviewer, source version, evidence integrity, effective date, immutable payload and optimistic concurrency. Monetary state updates, authorization consumption and journal events must be atomic/idempotent; retries return original outcome or an explicit stale-state error.
- Return stable business reason codes plus localized message, observed/required values, responsible role, allowed actions and scoped next route. No technical hash entry for staff.
- Use additive migrations with dry-run crosswalk, backup/rollback plan and legacy exceptions. Never backfill unknown approvals, signatures, evidence or financial events. Preserve existing member, shares, nominee and posted ledger records.

## 7. Calculation and example
Workbook elapsed-period values 2.55%, 5.10%, 7.65%, 8.25% were previously recorded for 1–3, 3–6, 6–9 and 9–12 month intervals; their meaning is unresolved. Do not publish them as ordinary premature repayment rates. Illustrative ordinary policy baseline: first three months restricted; no interest through six months under applicable rule; later rate reduction based on relevant elapsed period (normally two percentage points). Confirm exact boundary interpretation, death claim conditions and treatment of already paid interest before activation.

## 8. Verification and handoff
Run the paired story criteria in [09B_premature_closure_and_maturity_policies_User_Stories.md](09B_premature_closure_and_maturity_policies_User_Stories.md); all results start NOT RUN. Collect actual rendered Maker/Checker evidence, API response, database assertions and journal/settlement reconciliation where applicable. Check direct API denial, stale versions, cross-tenant access and repeat execution. Record unresolved dependencies as BLOCKED. Section completion requires effective reviewed configuration, correct evaluations, no critical defects and traceable acceptance. Phase 4 can consume only applicable references; production is still disabled.

## 9. Source references
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/DepositMaturityClosurePanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositMaturityClosurePanel.tsx)
- [lib/nidhi/deposits/terms.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/terms.ts)
- [lib/nidhi/deposits/policyRevisions.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts)
- Original handbook chapter in `source_baseline/`.
- See master PRD for regulatory references and legal verification gates.
