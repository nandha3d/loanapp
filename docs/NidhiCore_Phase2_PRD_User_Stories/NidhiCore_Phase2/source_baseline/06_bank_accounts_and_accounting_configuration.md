# 06. Bank accounts & accounting configuration

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** ACTIVE in screenshot: Bank 2, COA 17/17, period open

## 1. Purpose
Prepare canonical financial posting, bank reconciliation and teller operations. The trial balance must remain balanced; approved payment evidence must be used once and linked to the exact transaction.

## 2. Prerequisites and input documents
Company/branch bank details, approved account registration, opening balances, chart of accounts mapping, open period, teller/vault authority, cash limits, synthetic statement fixtures for sandbox.

**Current navigation:** Accounting & Tally → Bank & Tally / Combined bank debit (synthetic statements), Chart of Accounts, Vouchers & Close, Trial Balance; Teller & Day-End.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Register bank account"] --> B["Verify ledger mappings"]
    B --> C["Open period + teller"]
    C --> D{"Settlement checks OK?"}
    D -->|Yes| E["Reconcile and enable"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance / Maker
Register house bank account in bank governance; provide account details and evidence; submit. Checker independently approves.

**Expected result:** Active account in correct scope, masked account number.

### Step 2 — Finance
Inspect Chart of Accounts and opening balances; confirm canonical mappings for share capital, bank, FD/RD liability, interest and loans.

**Expected result:** Expected account coverage and balanced trial balance.

### Step 3 — Maker + Checker
Review accounting period; if change is needed, request period change in Vouchers & Close and approve independently. Open authorized teller session where cash is used.

**Expected result:** Open period; available permitted cash/settlement path.

### Step 4 — Maker + Checker
Stage/import synthetic bank evidence, review statement balances and confirm evidence import. Match exact reference, amount and direction before posting.

**Expected result:** Confirmed unconsumed line; reconciliation evidence.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 06-01 | Compare debit and credit for Rs 50,000 FD receipt after authorized posting. | Bank debit 50,000; FD liability credit 50,000 (or canonical equivalent). | NOT RUN — enter evidence |
| 06-02 | Try duplicate receipt, wrong amount, wrong branch, closed period. | No duplicate or unauthorized journal posting. | NOT RUN — enter evidence |
| 06-03 | Close teller with unresolved transfer or reconciliation difference. | Blocked until resolved; journal and bank balances reconcile. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Screenshot shows basic bank, COA and period readiness, not full teller readiness. Current row ignores active teller session and has a role-label gap when COA alone is missing. WP20 reports migrated tests; later evidence still requires direct vault and reconciliation verification.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/accounting/CustomerAccountingClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerAccountingClient.tsx)
- [app/nidhi/app/accounting/CustomerLedgerControls.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/accounting/CustomerLedgerControls.tsx)
- [docs/nidhicore-complete-release/evidence/WP20_PAY_TEL_BNK.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP20_PAY_TEL_BNK.md)
