# 09A — Withholding Tax Policy | Functional PRD

**NidhiCore Finance · Phase 3 · 15 December 2026**  
**Priority:** P0 · **Baseline:** `ed08103a` · **Status:** proposed implementation; tests NOT RUN; production NO-GO.

## 1. Business objective
Configure tax treatment for interest credits/payments, calculate the correct incremental deduction using applicable taxpayer classification and aggregate facts, reconcile tax liability and preserve reporting regimes over time.

**Primary responsibility:** Finance Maker / CA / independent Checker. Finance/CA/CS labels describe responsibilities and evidence, not guaranteed separate logins. Actual permission and effective authority are enforced by server.

**Existing navigation (source/handbook):** Accounting & Tally → Interest Payouts → Withholding Policy; Deposits & Maturity → Interest & Payouts.

**Proposed navigation:** Company & Branches → Company Setup → Phase 3 → Withholding Tax Policy. Link to the existing canonical editor and preserve authorized scope/return context. No duplicate configuration store.

## 2. Current baseline and implementation gap
CustomerAccountingClient.tsx exposes proposeWithholdingPolicy and approveWithholdingPolicy; DepositSetupWorkspace.tsx hardcodes tax-policy-v1 and SYNTHETIC_NO_WITHHOLDING; terms.ts currently restricts taxTreatment to that literal. Combined readiness checks withholdingCount > 0. Replace placeholder links and separate evaluated tax readiness; do not claim live TDS capability from existence of the form.

The branch head was confirmed at `ed08103a4d3b426580383de2ca8766031a3a3755` during preparation. Selected source files were read; no local database, fresh CI or rendered workflow tests were run. Existing reports are historical evidence only.

## 3. Dependencies and client inputs
Consume Phase 1 reviewed legal entity, regulatory sources, audited financial facts and reserve evaluation; Phase 2 effective staff grants, bank/ledger/calendar and membership/share policy. Require company-approved business terms and evidence; preserve drafts when missing prerequisites but do not activate financial capabilities. In sandbox use clearly labelled synthetic evidence and fixtures only. Company-level settings apply to all relevant branches; branch grants and product restrictions may narrow but not override them.

| Field / configuration | Behavior and validation |
|---|---|
| Regime / legislation / clause / tax year | Verified source bundle and exact applicable table item; old/new reporting mapping; no free-text-only approval. |
| Effective dates / trigger | Resolve applicable rule by earliest applicable credit or payment event, not UI date or payout alone. |
| Payee residency / classification / PAN status | Supported combinations only, protected fields; missing facts unresolved or explicit law-reviewed alternative. |
| Threshold / threshold mode / aggregation | INR decimal; company-wide payee scope and period, rule-defined taxable base, full-base versus incremental treatment; not per account default. |
| Rate / alternate rate / rounding | Decimal rate, reviewed priority and applicable surcharge/cess if required; unsupported cases held. |
| Declarations / lower or nil deduction evidence | Document type, scope, validity, amount limits and status; no auto-exemption from uploaded file. |
| Ledger / remittance / reporting | Canonical tax payable mapping, due date/calendar, challan evidence, version-specific filing/certificate fields; no live portal submissions. |
| Evidence / notes | CA-reviewed rule decision, independent approval; synthetic no-withholding explicitly scoped to training. |


## 4. Workflow and flowchart
```mermaid
flowchart TD
 A["Obtain CA-reviewed tax rules"] --> B["Draft classification & threshold matrix"]
 B --> C["Simulate credits and payments"]
 C --> D{"Independent review?"}
 D -->|Yes| E["Activate effective tax rule"]
 E --> G["Deduct/reconcile and report"]
 D -->|No| F["Return / resolve blocker"]
 F --> B
```

### Step 1
Finance obtains the applicable legal/tax decision; distinguish 1961 Act historical events from 2025 Act applicable events from 1 April 2026, with reviewed table item.

### Step 2
Maker creates policy revision and applicability matrix, threshold logic, rate and exception evidence rules; validate missing and overlapping cases.

### Step 3
Simulate a payee with several accounts and branches, threshold crossing, missing PAN and credit before payment; compare expected deduction against CA-approved vectors.

### Step 4
Checker reviews exact policy and evidence, approves or returns; future policy becomes effective only on relevant date.

### Step 5
Scheme binds reviewed tax treatment/reference; at credit/payment calculate event-specific current tax law and persist decision/aggregation trace.

### Step 6
Post incremental tax and net payment only once; reconcile payable and remittance evidence, support reviewed correction, export appropriate tax-year reporting data.

## 5. Screen-level UI/UX requirements
### P3-S07 — Tax policy catalogue
Filter tax year, applicability, state and regime; actual legislation/table item, policy version, coverage and evidence; new/revise and comparison.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S08 — Tax rules & declarations editor
Classification matrix, threshold basis, rates, PAN/exemption evidence, trigger, effective dates and remittance/reporting mapping; conditional fields and ambiguity diagnostics.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S09 — Tax simulator and independent review
Multi-account examples, credit/payment chronology, prior deduction and tax year transition; show calculation trace and review exact revision.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S10 — Tax control and reconciliation
Gross, tax, net, payable, remitted and outstanding; member-level aggregation drilldown; missing facts and correction task; restricted export.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

## 6. Functional and backend contract
Reuse existing withholding policy and finance commands; extend schema only after inventory. Introduce a canonical resolver/evaluator (logical design) with payee identity, tax year, event date, legal regime, gross interest event ID, previous counted gross/deducted amounts, evidence, exemption scope, applicable rate and incremental tax. Lock aggregation per company/payee/tax year. A later payment of previously credited interest must reference the same taxable event; no second deduction. Preserve tax-year mapping on corrections/remittances; use authorized adjustments, never mutate journals. Distinguish contractual gross interest terms from tax law at triggering event; a frozen deposit contract does not freeze tax legislation.

### Common API and storage constraints
- Reuse existing services and command endpoints after checking actual schemas; proposed read/write operations are logical contracts, not claims of existing endpoints. Read catalogue/detail, save draft with expected revision, validate, submit, review, resolve effective record, simulate and evaluate readiness. Financial execution remains in its canonical module.
- Validate at API and transaction boundary: actor scope, distinct reviewer, source version, evidence integrity, effective date, immutable payload and optimistic concurrency. Monetary state updates, authorization consumption and journal events must be atomic/idempotent; retries return original outcome or an explicit stale-state error.
- Return stable business reason codes plus localized message, observed/required values, responsible role, allowed actions and scoped next route. No technical hash entry for staff.
- Use additive migrations with dry-run crosswalk, backup/rollback plan and legacy exceptions. Never backfill unknown approvals, signatures, evidence or financial events. Preserve existing member, shares, nominee and posted ledger records.

## 7. Calculation and example
Training-only test vector: a reviewed synthetic policy uses 10% of gross, no threshold in this vector. Gross ₹10,000 → withholding ₹1,000 → net ₹9,000. Illustrative journal: Dr interest payable ₹10,000 / Cr bank ₹9,000 / Cr withholding payable ₹1,000 (if tax not already booked at credit); remittance Dr withholding payable / Cr bank with actual evidence. If ₹1,000 tax was already booked on credit, payout must not book it again. Actual rates, thresholds, residency, declaration forms and filing deadlines must be professionally approved, not copied from this example.

## 8. Verification and handoff
Run the paired story criteria in [09A_withholding_tax_policy_User_Stories.md](09A_withholding_tax_policy_User_Stories.md); all results start NOT RUN. Collect actual rendered Maker/Checker evidence, API response, database assertions and journal/settlement reconciliation where applicable. Check direct API denial, stale versions, cross-tenant access and repeat execution. Record unresolved dependencies as BLOCKED. Section completion requires effective reviewed configuration, correct evaluations, no critical defects and traceable acceptance. Phase 4 can consume only applicable references; production is still disabled.

## 9. Source references
- [app/nidhi/app/accounting/CustomerAccountingClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerAccountingClient.tsx)
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [lib/nidhi/deposits/terms.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/terms.ts)
- [lib/nidhi/deposits/policyRevisions.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts)
- Original handbook chapter in `source_baseline/`.
- See master PRD for regulatory references and legal verification gates.
