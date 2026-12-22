# 12. Savings schemes & account lifecycle

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** PARTIAL | Savings quick drawer exists; scheme configuration not confirmed

## 1. Purpose
Support member-only savings if enabled and legally permissible. Separate available balance from uncleared funds and apply configured interest, withdrawal and freeze rules.

## 2. Prerequisites and input documents
Approved savings eligibility, applicable balance/rate limits, qualifying shares, product terms, no cheque facility, cash/withdrawal authority, interest basis, bank/teller and ledger settings.

**Current navigation:** Deposits & Maturity → Open Savings Account (quick drawer), or Member 360 → Open Savings Account. A full Savings Scheme Builder is proposed, not verified.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Review savings policy"] --> B["Verify member eligibility"]
    B --> C["Open savings account"]
    C --> D{"Payment valid?"}
    D -->|Yes| E["Post and reconcile balance"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance / Maker
Review applicable approved savings policy, rate/balance limits and product enablement. If scheme editor unavailable, escalate configuration gap.

**Expected result:** Reviewed parameters; do not invent policy.

### Step 2 — Maker
Open Savings Account; choose exact member and unique account number in current drawer. Confirm KYC and share eligibility.

**Expected result:** Account record if authorized.

### Step 3 — Authorized staff
Use permitted receipt path; current drawer exposes postSavingsDeposit with CASH. Review teller controls and actual settlement.

**Expected result:** Posted receipt and balance.

### Step 4 — Authorized reviewer
Use supported withdrawal/interest/freeze/closure paths after validating authority and funds; verify member statement and zero balance/holds before closure.

**Expected result:** Correct available/uncleared balances and audit.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 12-01 | Test unapproved member or insufficient shares. | Opening refused. | NOT RUN — enter evidence |
| 12-02 | Try withdrawal above available funds, frozen account, cheque facility. | Denied; no ledger change. | NOT RUN — enter evidence |
| 12-03 | Post receipt and credit interest twice; inspect statement. | Idempotent, correct member balance; no cross-member disclosure. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
WP23 reports savings service functions and 3/3 migrated tests, but follow-up identifies staff savings workflows still open. Current quick drawer directly invokes openSavingsAccount and cash deposit; a customizable scheme catalogue and complete independent servicing UX are not established.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/CustomerDepositsClient.tsx#L418-L466](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/CustomerDepositsClient.tsx#L418-L466)
- [lib/nidhi/deposits/savingsAccount.ts](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/savingsAccount.ts)
- [docs/nidhicore-complete-release/evidence/WP23_SAV_PORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP23_SAV_PORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
