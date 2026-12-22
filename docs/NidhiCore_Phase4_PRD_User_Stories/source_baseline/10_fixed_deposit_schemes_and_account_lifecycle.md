# 10. Fixed Deposit schemes & account lifecycle

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** MISSING active FD in screenshot | DEP implementation reported

## 1. Purpose
Create an approved, reusable FD scheme, then open and service multiple independent FD contracts per eligible member without re-entering scheme terms or bypassing settlement.

## 2. Prerequisites and input documents
Active deposit limits, applicable policy, product code/version, dates, amount/tenure ranges, interest bands/calculation, payout frequency, calendar, closure and disclosure terms, eligible member, verified nominee where required.

**Current navigation:** Deposits & Maturity → Manage deposit schemes → Scheme builder (FD) → Independent review → Scheme catalogue; Member 360 → Open Fixed Deposit.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Build FD scheme"] --> B["Approve and publish"]
    B --> C["Quote member deposit"]
    C --> D{"Review + funding valid?"}
    D -->|Yes| E["Activate FD + certificate"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Maker
Choose FD; complete Basics, Amounts & tenures, Rates & calculation, Payments & calendar, Closure & maturity, Eligibility & docs, Preview & submit. Use non-overlapping rate bands.

**Expected result:** Draft validated and submitted.

### Step 2 — Checker
Review exact version and publish under Independent review. Confirm active in branch/date.

**Expected result:** FD available to eligible members.

### Step 3 — Maker
Open FD from Member 360; confirm member, scheme, amount, term, server quote, nominee, payout destination, maturity instruction and disclosure acceptance. Submit.

**Expected result:** Application awaiting independent review.

### Step 4 — Checker / executor
Approve opening, confirm exact staged synthetic payment, post receipt and activate. Verify account 360, certificate, interest schedule and journals; service maturity/renewal separately.

**Expected result:** Active funded FD; one receipt.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 10-01 | Fixture Rs 50,000, 12 months, approved 8% simple equal-month maturity. | Rs 4,000 gross interest / Rs 54,000 total, if selected method supports it. | NOT RUN — enter evidence |
| 10-02 | Try missing product, wrong branch, expired quote, changed amount and invalid band. | Blocked or requoted; no account posting. | NOT RUN — enter evidence |
| 10-03 | Approve/fund twice, then change product rate. | One receipt/certificate; old contractual terms unchanged. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
DEP report describes FD wizard, bank staging and active certificate screenshots. Current local screenshot has zero active FD. OpenDepositWizard can fall back to another kind if requested kind has no product; draft quote reuse condition does not explicitly compare amount (server validation must be tested). Workbook 10.25% monthly-income label is not confirmed.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/OpenDepositWizard.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/OpenDepositWizard.tsx)
- [docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/DEP_FD_RD_ACCEPTANCE_EVIDENCE.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
