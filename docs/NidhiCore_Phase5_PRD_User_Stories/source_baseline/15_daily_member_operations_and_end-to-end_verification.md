# 15. Daily member operations & end-to-end verification

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** PARTIAL LOCAL JOURNEY OBSERVED | FD/RD and other operations need UAT

## 1. Purpose
Run a real synthetic member journey from onboarding through shares, deposits, lending, collections and accounting. Keep the company-level setup independent from individual contracts.

## 2. Prerequisites and input documents
Configured branch, independent accounts, approved policies/products, genuine synthetic documents, member eligibility, payment evidence, open period, test case and expected financial balances.

**Current navigation:** Members & KYC → Member 360; Shares & Dividends; Deposits & Maturity; Secured Lending; Collections & Receipts; Teller & Day-End; Accounting & Tally; Compliance & Reports.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Register + review member"] --> B["Buy shares + nomination"]
    B --> C["Open eligible products"]
    C --> D{"Settlement OK?"}
    D -->|Yes| E["Reconcile day + reports"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker + Checker
Add member; capture personal/address/identity, screen duplicates, submit, independently review KYC and membership/nomination. Use existing Training Member A if continuing.

**Expected result:** Active member and verified nominee, or explicit blocker.

### Step 2 — Maker + Checker
Purchase shares, settle, approve allotment and issue certificate. Existing screenshot shows 15 shares / Rs 150 / CERT-1; preserve.

**Expected result:** Member 360 reflects holdings.

### Step 3 — Maker + Checker
After product setup, open FD/RD (10/11); test savings (12), collateral/loan (13) and collections using exact member/account. Confirm approval before each applicable execution.

**Expected result:** Separate accounts, receipts and schedules.

### Step 4 — Finance / Teller
Reconcile cash/bank, close day with no unresolved exceptions, inspect trial balance, member statements, statutory reports and audit.

**Expected result:** Balanced ledger; recorded actual outcomes.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 15-01 | Repeat member purchase 10 more shares as separate transaction, if test approved. | 25 total shares/Rs 250 for fixture; independent certificates and no duplicate events. | NOT RUN — enter evidence |
| 15-02 | Test FD funding, RD first/next instalment, loan receipt and closure. | Contract and settlement states match ledger; no cross-member reuse. | NOT RUN — enter evidence |
| 15-03 | Run role, branch, replay, rejection, recovery and report reconciliation checks. | Fail closed; evidence captured; only witnessed passes recorded. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Manual screenshots demonstrate membership, KYC, 15-share allotment, certificate and verified nominee, not local ledger verification. Latest readiness has zero active products. DEP and prior WP reports describe historical tests; this review did not run UI, DB, CI or deploy. Do not reset existing data or use real documents in sandbox.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/members/MemberWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/members/MemberWorkspace.tsx)
- [docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md)
- [docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
