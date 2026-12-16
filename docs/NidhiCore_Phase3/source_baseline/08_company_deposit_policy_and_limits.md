# 08. Company deposit policy & limits

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** MISSING in latest readiness screenshot

## 1. Purpose
Define company-wide ceilings for all FD and RD schemes before publication. Company terms can be stricter than the applicable statutory limits, never override them.

## 2. Prerequisites and input documents
Approved applicability/NOF, active regulatory version, verified external interest ceiling, approved internal liability limit, tenure bounds, effective dates and review notes.

**Current navigation:** Deposits & Maturity → Manage deposit schemes → Company deposit policy → Independent review.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Load statutory constraints"] --> B["Save policy draft"]
    B --> C["Submit policy revision"]
    C --> D{"Checker approves bounds?"}
    D -->|Yes| E["Activate dated limits"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Open Company deposit policy; inspect active statutory ceiling and NOF. Enter effective dates, FD/RD minimum tenure, maximum tenure, rate ceiling and company liability cap.

**Expected result:** Draft linked to policy version.

### Step 2 — Maker
Save Draft; review diagnostics, then Submit for review. Illustrative sandbox only: FD minimum 6, RD 12, maximum 36 months, max 8% if approved ceiling permits. Liability cap from reviewed NOF, not guessed.

**Expected result:** Pending revision.

### Step 3 — Checker
Open Independent review, inspect exact terms and current financial capacity; approve or return.

**Expected result:** Approved currently effective or scheduled future revision.

### Step 4 — Maker
Refresh readiness and scheme builder. Confirm new schemes use this revision; existing contracts retain agreed terms.

**Expected result:** Active limits available for valid product drafts.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 08-01 | Compare internal liability cap with 20x audited NOF and current liability. | Internal cap within applicable ceiling; capacity checked at execution. | NOT RUN — enter evidence |
| 08-02 | Try exceeding external rate ceiling or statutory tenure, invalid dates. | Draft/submit/publication rejected appropriately. | NOT RUN — enter evidence |
| 08-03 | Try self-approval, future-only version, superseded policy. | No premature availability or historic contract mutation. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
DEP report states J1 policy and schemes exercised in dual browser sessions. Current readiness also accepts legacy approved limits, and its active-scheme classification omits policy linkage. Screenshot shows not configured; no local approval performed in this review.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx#L419-L492](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx#L419-L492)
- [lib/nidhi/deposits/policyRevisions.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts)
- [docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
