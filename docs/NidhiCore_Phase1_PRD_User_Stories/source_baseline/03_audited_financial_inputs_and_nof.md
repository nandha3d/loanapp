# 03. Audited financial inputs & NOF

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** MISSING approved profile / unverified statutory inputs in screenshot

## 1. Purpose
Calculate company-wide Net Owned Funds (NOF) from reviewed financial statements and reconcile them to the statutory inputs used for deposit capacity. Do not substitute the sandbox member’s Rs 150 allotted shares for the company’s audited equity.

## 2. Prerequisites and input documents
Audited balance sheet, paid-up equity, eligible free reserves, accumulated losses, intangible assets, outstanding deposits, statement date, CA/CS reference, evidence file, external rate source. For new entities without an audited history, obtain professional guidance and keep unsupported gates unresolved.

**Current navigation:** Compliance & Reports → Company Applicability and Statutory Inputs (NOF, Rule 14 & NPA).

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Collect audited statements"] --> B["Compute company NOF"]
    B --> C["Reconcile statutory input"]
    C --> D{"Finance review agrees?"}
    D -->|Yes| E["Approve dated snapshot"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance
Compute NOF = paid-up equity + free reserves − losses − intangibles; reconcile excluded amounts. Example ONLY: Rs 15 lakh + Rs 30 lakh − 0 − 0 = Rs 45 lakh.

**Expected result:** Signed working and source period.

### Step 2 — Maker
Enter applicability financial fields and reconcile to the calculation; propose a revision. Current form lacks separate loss and intangible inputs; raise defect if nonzero.

**Expected result:** Approved profile must represent reviewed figures.

### Step 3 — Maker
In Statutory Inputs, enter value date, effective period, equity, NOF, reserve, NPA, provision, source ref and CA reviewer; upload synthetic or real authorized evidence as appropriate.

**Expected result:** Pending statutory input.

### Step 4 — Checker
Open Review Evidence; verify source, dates and consistency; click Approve statutory input. Review snapshot.

**Expected result:** Approved input; discrepancies remain held.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 03-01 | Recalculate fixture NOF and 20x ceiling (45 lakh x 20). | Rs 9 crore ceiling; aggregate liability/headroom reconciled. | NOT RUN — enter evidence |
| 03-02 | Submit different NOF in profile vs statutory input or stale statement. | Mismatch flagged; no false green readiness. | NOT RUN — enter evidence |
| 03-03 | Attempt approval without valid financial evidence. | Rejected/held; no dummy hash or invented CA sign-off. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
NOF formula is present in policyRevisions.ts, but approved profile existence is enough for the current readiness status; latest approved statutory input lookup does not filter effective date. UI sends default values; require complete source reconciliation before production. Example numbers are illustrative only.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [lib/nidhi/deposits/policyRevisions.ts#L683-L758](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L683-L758)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx#L1056-L1208](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx#L1056-L1208)
- [components/nidhi/regulatory/CompanyApplicabilityPanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/components/nidhi/regulatory/CompanyApplicabilityPanel.tsx)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
