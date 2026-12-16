# 04. Statutory reserve verification (Rule 14)

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** NEEDS_RECONCILIATION in latest screenshot | Readiness defect confirmed

## 1. Purpose
Confirm the company has the applicable unencumbered reserve against outstanding member deposits, using the statutory reference date and eligible investments. This is distinct from current bank cash and from the NOF deposit ceiling.

## 2. Prerequisites and input documents
Approved working-day calendar, company-wide deposit ledger at reference date, eligible bank/post-office term-deposit evidence, ownership and no-encumbrance confirmation, approved statutory input and any applicable exception approval.

**Current navigation:** Compliance & Reports → Statutory Inputs (NOF, Rule 14 & NPA); then Rule 14 & Compliance Snapshot. Governance/calendar configuration if available to authorized staff.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Determine reference date"] --> B["Calculate required reserve"]
    B --> C["Match eligible investments"]
    C --> D{"Reserve sufficient?"}
    D -->|Yes| E["Record compliance result"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance
For business date 15 Dec 2026, find last approved working day in Oct 2026 (second preceding month). Do not assume 31 Oct is a working day.

**Expected result:** Reference date supported by calendar.

### Step 2 — Finance
Sum outstanding deposits company-wide at that date. Example: Rs 50 lakh × 10% = Rs 5 lakh; eligible reserve Rs 6 lakh gives Rs 1 lakh excess.

**Expected result:** Ledger total and reserve schedule.

### Step 3 — Maker
Enter reference date and eligible unencumbered reserve on the statutory input, attach evidence, and submit.

**Expected result:** Pending exact dated record.

### Step 4 — Checker
Review evidence and approve justified input; load compliance snapshot for correct as-of date. If shortfall or missing calendar, resolve or escalate; do not merely mark Active.

**Expected result:** Actual compliance outcome with reasons.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 04-01 | Compare source ledger and reference date; calculate 10% independently. | Required reserve matches snapshot. | NOT RUN — enter evidence |
| 04-02 | Use Rs 3 lakh eligible reserve against Rs 5 lakh required. | Rs 2 lakh shortfall; not compliant despite approved input. | NOT RUN — enter evidence |
| 04-03 | Use pledged investment, wrong reference date or expired input. | Excluded/held; no false pass. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Readiness currently sets ACTIVE if any approved statutoryInput exists. It does not test sufficiency, correct reference date or effective period in that projection. The compliance snapshot must be separately inspected; backend execution gates must be tested independently. Missing checklist link is confirmed.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [lib/nidhi/deposits/policyRevisions.ts#L861-L873](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L861-L873)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx#L708-L760](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx#L708-L760)
- [docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
