# 01. Company registration & legal information

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** SOURCE CONFIRMED | Local company profile not independently verified

## 1. Purpose
Create a single legal entity record before financial origination. Incorporation is not permission to conduct Nidhi business; this step identifies the entity, while 02 establishes applicable authorization.

## 2. Prerequisites and input documents
Certificate of incorporation, CIN/registration number, MoA/AoA, registered office, contact details, financial year, directors and applicable declaration/commencement evidence. For a new company, distinguish unapproved/planned from operating.

**Current navigation:** Company & Branches → Company Profile; Governance for operating status. Requires authorized management access (not necessarily the ordinary Maker sidebar).

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Capture legal identity"] --> B["Save company profile"]
    B --> C["Review legal evidence"]
    C --> D{"Identity consistent?"}
    D -->|Yes| E["Retain verified revision"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Authorized admin
Open company profile; enter registered legal name, registration number, address, timezone, support email/phone and fiscal year start. Save.

**Expected result:** Profile reloads with the same data.

### Step 2 — Maker / CS
Compare incorporation and declaration evidence; propose an operating-status change in Governance only if justified.

**Expected result:** Pending request records the reason and effective date.

### Step 3 — Independent Checker
Review exact legal entity and evidence; approve permitted operating status, or return.

**Expected result:** Decision history remains separate from profile editing.

### Step 4 — Owner
Confirm the tenant and head office in the workspace header; continue to Company Applicability.

**Expected result:** Company identity and selected tenant match.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 01-01 | Reload company profile and compare CIN, legal name and address to source. | Exact match; evidence and revision recorded. | NOT RUN — enter evidence |
| 01-02 | Try duplicate registration or unauthorized cross-tenant edit. | Rejected; other company unchanged. | NOT RUN — enter evidence |
| 01-03 | Attempt origination with unapproved/suspended operating status. | New business blocked; authorized servicing preserved. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Profile UI exposes basic fields; legal evidence and professional verification are not established by Save. WP16 reports legal revisions and branch governance tests; no current local approval was inspected. A separate company setup wizard is proposed, not confirmed.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/company/CustomerCompanyClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerCompanyClient.tsx)
- [app/nidhi/app/company/CustomerOrgGovernanceTab.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerOrgGovernanceTab.tsx)
- [docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
