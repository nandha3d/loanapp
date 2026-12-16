# 07. Membership & share policy

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** ACTIVE in screenshot; manual 15-share transaction observed

## 1. Purpose
Configure admission and product-specific qualifying shares before daily onboarding. Admission requirement, actual allotted holdings and FD/RD/savings eligibility are separate concepts.

## 2. Prerequisites and input documents
Board-approved share terms, face value, minimum admission and service shares, member age/eligibility, authorized capital, effective dates, nomination/identity evidence requirements.

**Current navigation:** Shares & Dividends → Share Terms; Capital & Claims for authorized capital; Members & KYC → onboarding / Member 360.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Define admission terms"] --> B["Propose share revision"]
    B --> C["Review statutory bounds"]
    C --> D{"Independent approval OK?"}
    D -->|Yes| E["Publish terms + reassess"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Inspect Share Terms; propose only if needed. Enter face value, admission/FD/RD/savings minimums, age, payment condition, effective date and change reason.

**Expected result:** Versioned pending share terms.

### Step 2 — Checker
Review terms against applicable statutory and company policy, authorized capital and existing members; approve or return.

**Expected result:** Current effective approved revision.

### Step 3 — Maker
Open member onboarding; verify the UI reads the approved terms, captures KYC/nominee and distinguishes required admission shares from later purchases.

**Expected result:** Correct policy pinned to case.

### Step 4 — Maker + Checker
Test additional share purchase and settlement separately. Training Member A already shows 15 shares at Rs 10, Rs 150 and active CERT-1; do not duplicate.

**Expected result:** Holdings and product eligibility reconcile.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 07-01 | Compare member holdings 15 with configured FD 10 / RD 10. | Share requirement passed for both; other gates still apply. | NOT RUN — enter evidence |
| 07-02 | Test below-minimum holdings, duplicate allotment and wrong member payment. | Blocked; capital and certificate numbering unchanged. | NOT RUN — enter evidence |
| 07-03 | Publish new share terms; inspect old cases and nominee revisions. | Historical terms retained; effective eligibility recalculated. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
User screenshots show membership active, nominee verified (one separate pending status also displayed), 15 shares and certificate. No local ledger verification. Earlier WP17 5/5 reported; integrated correction report notes legacy Rule 7 fixture alignment and omitted browser run at that stage. Do not assume zero admission shares is legally sufficient for all cohorts.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/shares/CustomerSharesClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/shares/CustomerSharesClient.tsx)
- [app/nidhi/app/shares/CustomerSharesGovernancePanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/shares/CustomerSharesGovernancePanel.tsx)
- [docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/INTEGRATED_LIFECYCLE_CORRECTIONS_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
