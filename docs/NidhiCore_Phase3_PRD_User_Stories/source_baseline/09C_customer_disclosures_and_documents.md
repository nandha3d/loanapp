# 09C. Customer disclosures & documents

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** PARTIAL | Scheme disclosure inputs exist; independent readiness missing

## 1. Purpose
Provide correct, versioned deposit disclosures, application and certificate/passbook documents. The member should understand terms before acceptance and staff should be able to retrieve the exact agreed version.

## 2. Prerequisites and input documents
Approved application/terms, rate and payout method, closure and maturity conditions, nomination, risks and statutory notices, company identity, certificate template, authorized signature process, language and acknowledgement evidence.

**Current navigation:** Deposits & Maturity → Scheme builder → Eligibility & docs / Docs & Disclosures; Open FD/RD wizard → Review & submit; Certificates.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Prepare approved templates"] --> B["Link scheme disclosure"]
    B --> C["Capture acknowledgement"]
    C --> D{"Document valid?"}
    D -->|Yes| E["Archive accepted version"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Finance / CS
Prepare approved disclosure content and review required notices. Distinguish statutory content from company terms and training watermark.

**Expected result:** Versioned reviewable document set.

### Step 2 — Maker
In Scheme builder, link/configure available disclosure and document terms; preview before submitting product. Where no template manager exists, record gap rather than fabricate reference.

**Expected result:** Scheme version references exact disclosure.

### Step 3 — Checker
Review document terms and approval before publication.

**Expected result:** Approved version tied to scheme.

### Step 4 — Maker
At opening, show terms to member, record acknowledgement and nomination/payout choices; verify issued certificate/passbook after actual activation.

**Expected result:** Accepted terms archived, not editable retroactively.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 09C-01 | Attempt submit without disclosuresAccepted or missing required evidence. | Rejected/held at relevant gate. | NOT RUN — enter evidence |
| 09C-02 | Publish updated template and inspect old account. | Old accepted version unchanged. | NOT RUN — enter evidence |
| 09C-03 | Print sandbox certificate and inspect cross-member access. | Demo watermark; correct contract; unauthorized reads denied. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
Scheme builder and OpenDepositWizard contain document/disclosure inputs and acknowledgement. A full centrally managed approved template library is not established by inspected source. Combined readiness evaluates only withholding, not disclosures. No production signature or legal approval verified.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/OpenDepositWizard.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/OpenDepositWizard.tsx)
- [app/nidhi/app/deposits/DepositAccountWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositAccountWorkspace.tsx)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
