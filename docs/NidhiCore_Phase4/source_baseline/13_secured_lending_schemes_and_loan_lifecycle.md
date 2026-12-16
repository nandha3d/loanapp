# 13. Secured lending schemes & loan lifecycle

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** SOURCE CONFIRMED | Current member lacks eligible collateral in prior screenshot

## 1. Purpose
Configure secured lending terms by eligible collateral type, then originate and service a loan with current valuation, member exposure and policy checks. Never equate loan initiation with sanction or disbursement.

## 2. Prerequisites and input documents
Approved lending policy, collateral categories, LTV, tenure and pricing/spread limits, exposure tier, valuation and custody process, branch authority, payout and repayment rules.

**Current navigation:** Secured Lending → Lending Terms / Loan Schemes; Sanction Loan (pipeline), Collateral Custody, active loan portfolio; Member 360 → Initiate loan application.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Approve lending terms"] --> B["Publish loan scheme"]
    B --> C["Appraise collateral + quote"]
    C --> D{"Sanction and funding OK?"}
    D -->|Yes| E["Service loan + release"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Propose lending terms (collateral class, LTV, maximum tenure, rate spread, member exposure cap). Checker approves justified terms.

**Expected result:** Effective lending terms.

### Step 2 — Maker + Checker
In Loan Schemes, propose code/version, security type, annual rate, LTV, tenure range, dates; independently approve.

**Expected result:** Approved scheme; validate policy fit.

### Step 3 — Maker
Initiate application, register/attach eligible collateral, valuation and custody evidence, request quote. Check member exposure and pricing.

**Expected result:** Application ready for sanction only if all prerequisites met.

### Step 4 — Checker / executor
Review sanction and funding separately, exact settlement evidence; post collections, reconcile principal/interest, then approved closure and collateral release.

**Expected result:** Active loan; custody history and ledger preserved.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 13-01 | Use ineligible collateral, stale valuation, excess LTV/exposure or pricing. | Sanction/funding rejected. | NOT RUN — enter evidence |
| 13-02 | Try wrong bank line, same actor approval, duplicate disbursement. | No unauthorized or repeated posting. | NOT RUN — enter evidence |
| 13-03 | Verify repayment/closure; try release while outstanding. | Collateral retained until authorized release conditions satisfied. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Loan scheme moved to lending in latest source; UI hardcodes REDUCING_BALANCE and a zero-filled evidence hash. Treat as sandbox limitation, not genuine evidence. WP19 reports 4/4 migrated tests; rendered custody, revaluation, foreclosure and disposal evidence remain areas to verify.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/lending/CustomerLendingClient.tsx#L1117-L1315](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/lending/CustomerLendingClient.tsx#L1117-L1315)
- [docs/nidhicore-complete-release/evidence/WP19_LON_COL.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP19_LON_COL.md)
- [docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
