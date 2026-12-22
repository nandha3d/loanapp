# 09A. Withholding tax policy

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** NEEDS_RECONCILIATION (combined row) | Synthetic no-withholding

## 1. Purpose
Configure effective tax withholding rules for interest payouts with applicable classification, thresholds, rates, exceptions and evidence. This is a finance control, not a universal interest rate.

## 2. Prerequisites and input documents
Current applicable tax law and effective financial year, CA-approved threshold/rate and PAN/residency handling, exemptions/declarations, ledger mapping and supporting review. No tax rates are prescribed by this guide.

**Current navigation:** Accounting & Tally → Interest Payouts → Withholding Policy. Deposits & Maturity → Interest & Payouts for policy summary.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Obtain tax assessment"] --> B["Propose dated policy"]
    B --> C["Review tax conditions"]
    C --> D{"Checker approves?"}
    D -->|Yes| E["Link and test payouts"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance / CA
Determine applicable rules for depositor types, interest aggregation, threshold and exemptions. Prepare written reviewed source.

**Expected result:** Versioned tax decision evidence.

### Step 2 — Maker
Enter policy code, legislation reference, residency type, threshold amount, rate, missing PAN rate and applies-from/until dates; submit.

**Expected result:** Pending policy.

### Step 3 — Authorized Checker
Expand exact policy, review values/evidence and approve if correct.

**Expected result:** Approved withholding policy.

### Step 4 — Finance
Link applicable policy to payout process and test net payment and tax payable. Example arithmetic only: gross 10,000 − deduction 1,000 = net 9,000.

**Expected result:** Balanced payout and tax liability, or explicit sandbox no-withholding.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 09A-01 | Test threshold boundary, missing PAN, different residency, expired policy. | Correct policy applied; unsupported cases blocked. | NOT RUN — enter evidence |
| 09A-02 | Compare gross, withholding, net payout and journal. | Gross = net + withheld; no duplicate posting. | NOT RUN — enter evidence |
| 09A-03 | Inspect readiness with only one approved tax policy. | Tax, closure and disclosures remain separately assessed. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Combined readiness checks withholdingCount > 0 only. Deposit scheme builder still sends SYNTHETIC_NO_WITHHOLDING. Do not enter arbitrary tax percentages to make the row green; full tax handling and professional review are open.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/accounting/CustomerAccountingClient.tsx#L656-L715](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerAccountingClient.tsx#L656-L715)
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [lib/nidhi/deposits/policyRevisions.ts#L936-L947](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L936-L947)
