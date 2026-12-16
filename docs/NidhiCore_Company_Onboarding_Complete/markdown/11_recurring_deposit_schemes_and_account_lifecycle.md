# 11. Recurring Deposit schemes & account lifecycle

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** MISSING active RD in screenshot | DEP implementation reported

## 1. Purpose
Configure recurring instalment products, calculate the contractual schedule and reconcile imported maturity charts rather than hardcoding workbook targets. Each RD account tracks actual contributions.

## 2. Prerequisites and input documents
Approved limits and policy, scheme version, instalment amount ranges, tenure bands, rates, calculation and rounding, due-date/calendar rules, early/late/partial handling, closure/disclosures and nominee eligibility.

**Current navigation:** Deposits & Maturity → Manage deposit schemes → Scheme builder (RD) / Chart reconciliation / Independent review; Member 360 → Open Recurring Deposit; RD Collections.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Configure RD schedule"] --> B["Reconcile maturity chart"]
    B --> C["Publish approved version"]
    C --> D{"Review + first payment OK?"}
    D -->|Yes| E["Activate RD + schedule"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Choose RD, enter scheme and all seven builder stages; specify contribution frequency and allowed collection behavior.

**Expected result:** Validated product draft.

### Step 2 — Finance
Import chart or enter comparison cases; reconcile against chosen engine. Workbook 1,000/month for 12 months shows 12,600 at 9%; illustrative simple equal-month start-of-period calculation gives 12,585.

**Expected result:** Variance recorded; no silent substitution.

### Step 3 — Checker
Review calculation, policy, exceptions and publish eligible version.

**Expected result:** Active RD in selected branch/date.

### Step 4 — Maker + Checker
Open RD from Member 360, quote monthly instalment/tenure, accept terms, submit and independently approve. Settle first contribution; verify schedule/passbook; collect later instalments against due rows.

**Expected result:** Active RD and actual paid/unpaid schedule.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 11-01 | Check Rs 1,000 x 12 = Rs 12,000 scheduled principal. | No future instalments posted as received. | NOT RUN — enter evidence |
| 11-02 | Try early, late, partial, missed instalment and duplicate receipt. | Follow approved terms; exact allocation; no duplicate posting. | NOT RUN — enter evidence |
| 11-03 | Import discrepant chart and test maturity after missed payment. | Variance quarantined; payout based on actual validated contributions. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
DEP J3 reports canonical RD allocation and schedule progression; J1 reports 39-cell chart reconciliation. Local screenshot shows no active RD. Workbook figures and formula differences are requirements inputs, not approved calculations. Complete first local RD still needs witnessed verification.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/DepositAccountWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositAccountWorkspace.tsx)
- [docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
