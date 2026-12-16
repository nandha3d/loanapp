# 02. Statutory applicability & regulatory policy

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** MISSING in latest local readiness screenshot | Source reviewed

## 1. Purpose
Determine the incorporation cohort, declaration/operating eligibility, legal rules and effective policy that govern all member transactions. Internal N01–N13 groups are software classifications, not official statutory rule numbers.

## 2. Prerequisites and input documents
Actual incorporation date, declaration/NDH-4 and Gazette evidence where applicable, legal review, official source versions and effective dates, approved financial statement inputs (03), verified external rate source.

**Current navigation:** Compliance & Reports → Regulatory Library → Company Applicability → Policy review; Policy evidence review and Policy comparison for traceability.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Inspect legal sources"] --> B["Propose applicability"]
    B --> C["Propose policy version"]
    C --> D{"Independent review OK?"}
    D -->|Yes| E["Activate effective policy"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker / CS
Inspect source library for official instrument, version, clause and effective date; verify archived document and identify applicable cohort.

**Expected result:** Broken or placeholder sources remain unresolved.

### Step 2 — Maker
Open Company Applicability; enter actual legal name, incorporation date, declaration status, Gazette ref, district/state and reconciled audited values; propose revision.

**Expected result:** Pending applicability record.

### Step 3 — Checker
Review the exact revision and evidence; use Approve Applicability Profile Revision if justified.

**Expected result:** Independent approval, not automatic legal permission.

### Step 4 — Maker + Checker
In Policy review, propose exact policy version and evidence; independent Checker inspects, approves or returns. Review comparison and effective dates.

**Expected result:** Applicable approved version linked to the company.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 02-01 | Inspect approved profile, source artifact and clause mappings. | Correct cohort, effective version, archived source and reviewer. | NOT RUN — enter evidence |
| 02-02 | Test rejected declaration, missing source, expired policy or future version. | Affected origination blocked, not all rules marked Pass. | NOT RUN — enter evidence |
| 02-03 | Attempt self-approval and inspect transaction decision trace. | Denied; real command-specific rule results and evidence recorded. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Current CompanyApplicabilityPanel sends hardcoded affirmative commencement, fit-and-proper and profit flags and synthetic status; audited loss/intangible fields are not exposed. Readiness only checks approved profile plus policy existence. WP29 report describes 92 sandbox-verified and 2 partial criteria; professional sign-off remains pending.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [components/nidhi/regulatory/CompanyApplicabilityPanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/components/nidhi/regulatory/CompanyApplicabilityPanel.tsx)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx)
- [docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
