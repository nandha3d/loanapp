# 09B. Premature closure & maturity policies

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** SOURCE CONFIRMED | Separate readiness not implemented

## 1. Purpose
Define ordinary premature repayment, exceptional claims, payout/renewal and reconciliation of earlier interest under the applicable deposit rules. Every account retains its accepted terms.

## 2. Prerequisites and input documents
Approved elapsed-tenure rule, lock-in, no-interest period, rate reduction, eligible special claim evidence, previously paid interest, business calendar and maturity/renewal instructions. Client workbook values need validation.

**Current navigation:** Deposits & Maturity → Manage deposit schemes → Scheme builder → Closure & maturity; Maturity & Closure for account servicing.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Define closure terms"] --> B["Validate legal bounds"]
    B --> C["Preview settlement"]
    C --> D{"Checker approves scheme?"}
    D -->|Yes| E["Bind terms to contract"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker / Finance
Set ordinary lock-in, no-interest period and rate reduction within applicable Rule 13(6) bounds; configure allowed maturity instructions.

**Expected result:** Validated closure draft.

### Step 2 — Maker
Preview closure at representative dates and include prior interest payouts. Compare workbook elapsed-period rates; quarantine terms that conflict with legal rules.

**Expected result:** Calculation trace and exceptions.

### Step 3 — Checker
Review closure terms in the scheme version and publish only with the applicable approved limits.

**Expected result:** Immutable approved closure terms.

### Step 4 — Authorized staff
For actual closure, quote exact account, reason and date; route independent approval and matched payout; for special claim use separate claim workflow.

**Expected result:** Correct settlement and closure audit.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 09B-01 | Try ordinary premature closure before 3 months. | Blocked by ordinary lock-in guard. | NOT RUN — enter evidence |
| 09B-02 | Test 3–6 month and later boundary; reconcile prior interest. | Applicable no-interest/reduction rules and payout calculation match reviewed policy. | NOT RUN — enter evidence |
| 09B-03 | Test eligible deceased claim separately; replay settlement. | Evidence and independent approval required; exactly one payout. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
DEP acceptance report J4 records accrual dry-run, lock-in rejection and deceased claim quote, not every legal scenario. Current combined readiness does not check closure policy separately. Workbook 2.55/5.10/7.65/8.25% entries are not approved legal terms.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/DepositMaturityClosurePanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositMaturityClosurePanel.tsx)
- [docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
