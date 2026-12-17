# 14. Operational readiness & release handoff

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** ACTION NEEDED in screenshot | Production NO-GO

## 1. Purpose
Consolidate company setup status without confusing a configured product with statutory compliance or production authorization. Readiness should show an actionable blocker and responsible role for every incomplete prerequisite.

## 2. Prerequisites and input documents
All prior chapter approvals, active dated schemes, actual regulatory results, financial reconciliation, branch/role readiness, template and tax reviews, test evidence and owner/CA/CS/legal release decisions.

**Current navigation:** Deposits & Maturity → Manage deposit schemes → Operational readiness; Company & Branches → Readiness Checks; Compliance Snapshot and Approvals & Exceptions.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Collect chapter evidence"] --> B["Evaluate actual readiness"]
    B --> C["Resolve role-owned gaps"]
    C --> D{"All relevant gates met?"}
    D -->|Yes| E["Authorize sandbox handoff"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Open readiness. Current eight rows: applicability, reserve, limits, shares, FD, RD, bank/ledger, withholding/closure/disclosures. Record date, branch and each result.

**Expected result:** Baseline: shares and bank active; others missing/reconciliation.

### Step 2 — Finance / Checker
Resolve applicability and actual reserve first; independently check effective statutory input, NOF and policy. Review tax/closure/documents separately.

**Expected result:** Evidence-backed results, not existence-only checks.

### Step 3 — Maker + Checker
Configure limits and active FD/RD schemes; refresh Member 360 and readiness; test wrong branch, expired products and unauthorized user.

**Expected result:** Service-specific results.

### Step 4 — Owner
Record sandbox decision separately from production; review acceptance matrix, remaining defects, external approvals and hosted build identity.

**Expected result:** Signed scope-limited handoff; production disabled.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 14-01 | Approved reserve input with insufficient funds; tax only approved. | No false full readiness. | NOT RUN — enter evidence |
| 14-02 | Active scheme with stale/mismatched limits or regulatory policy. | Product/transaction blocked appropriately. | NOT RUN — enter evidence |
| 14-03 | Compare local and hosted commit, evidence, and production execution flag. | No claim of latest hosted acceptance without actual deployment evidence. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Confirmed defects: UI renders next actions only for policy/FD/RD; Rule 14 and tax checks use record existence; statutory profile checks existence; fdReady/rdReady only check scheme + limits. Source reports production NO-GO. Centralized company setup and richer status projection remain proposed.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [lib/nidhi/deposits/policyRevisions.ts#L847-L960](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L847-L960)
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx#L369-L411](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx#L369-L411)
- [docs/nidhicore-complete-release/evidence/FINAL_GO_NO_GO.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/FINAL_GO_NO_GO.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
