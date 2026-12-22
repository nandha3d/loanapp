# 09C — Customer Disclosures & Documents | Functional PRD

**NidhiCore Finance · Phase 3 · 15 December 2026**  
**Priority:** P0 · **Baseline:** `ed08103a` · **Status:** proposed implementation; tests NOT RUN; production NO-GO.

## 1. Business objective
Manage approved, versioned customer documents and evidence, bind exact accepted terms to each account, generate accurate certificates/passbooks and preserve legally relevant historical versions and controlled access.

**Primary responsibility:** Compliance / CS Maker / independent Checker. Finance/CA/CS labels describe responsibilities and evidence, not guaranteed separate logins. Actual permission and effective authority are enforced by server.

**Existing navigation (source/handbook):** Deposits & Maturity → Scheme builder → Eligibility & docs; Open FD/RD wizard → Review & submit; Certificates.

**Proposed navigation:** Company & Branches → Company Setup → Phase 3 → Customer Disclosures & Documents. Link to the existing canonical editor and preserve authorized scope/return context. No duplicate configuration store.

## 2. Current baseline and implementation gap
OpenDepositWizard.tsx contains disclosuresAccepted state and submits the boolean; current source establishes that UI path, not exact document-version evidence or a full approved template library. Scheme setup contains fixed policy references. Separate disclosure readiness and acknowledgement identity/version binding are required.

The branch head was confirmed at `ed08103a4d3b426580383de2ca8766031a3a3755` during preparation. Selected source files were read; no local database, fresh CI or rendered workflow tests were run. Existing reports are historical evidence only.

## 3. Dependencies and client inputs
Consume Phase 1 reviewed legal entity, regulatory sources, audited financial facts and reserve evaluation; Phase 2 effective staff grants, bank/ledger/calendar and membership/share policy. Require company-approved business terms and evidence; preserve drafts when missing prerequisites but do not activate financial capabilities. In sandbox use clearly labelled synthetic evidence and fixtures only. Company-level settings apply to all relevant branches; branch grants and product restrictions may narrow but not override them.

| Field / configuration | Behavior and validation |
|---|---|
| Template type / version / language / scope | Application, terms, disclosures, receipt, certificate/passbook, acknowledgement, maturity instruction; unique scope and effective dates. |
| Approved clause/content blocks | Required rule-specific notices, company identity and product terms; legally reviewed content not arbitrary editable runtime fields. |
| Merge field mapping | Whitelisted canonical contract and member fields; mask identity; validate missing required fields; no unescaped user HTML or code. |
| Approval / translation review / signature rule | Independent reviewer, required professional evidence, approved locale or documented fallback; actual authorized signature only. |
| Acknowledgement record | Member/account/application revision, template version, rendered content digest, locale, actor/method, timestamp, evidence; distinguish member consent and staff attestation. |
| Issued document record | Contract ID, certificate/receipt number, actual issue date, template version and file digest, status, authorized access; immutable original. |
| Environment and retention | Visible demo watermark on every rendered/exported training document, access scope, retention and audit; no genuine customer identity documents in sandbox. |


## 4. Workflow and flowchart
```mermaid
flowchart TD
 A["Define reviewed document requirements"] --> B["Draft template and translations"]
 B --> C["Preview and validate variables"]
 C --> D{"Independent review?"}
 D -->|Yes| E["Bind exact disclosure & consent"]
 E --> G["Issue and archive authorized documents"]
 D -->|No| F["Return / resolve blocker"]
 F --> B
```

### Step 1
CS/Finance reviews document requirements under applicable Nidhi rules and company policy; define template categories and supported languages.

### Step 2
Maker prepares versioned template content with approved variable mappings; preview synthetic FD/RD contracts, verify required fields and disclosure accuracy.

### Step 3
Checker reviews exact revision, evidence, locale and signatory process; approves or returns; only effective approved templates may bind to new schemes.

### Step 4
During application, render exact account quote and terms; obtain appropriate member acknowledgement, persist evidence and pin document version to application/contract.

### Step 5
If product/quote changes before execution, require re-render and fresh acceptance where material; do not retroactively replace older accepted documents.

### Step 6
After actual financial event and required authority issue receipt/certificate/passbook once; enable secure retrieval and controlled reissue.

## 5. Screen-level UI/UX requirements
### P3-S15 — Document template library
Document type, FD/RD/savings applicability, language, version, approval and effective date, owner and usage; search, preview and revise.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S16 — Template editor and independent review
Approved content blocks, safe merge variables, required notices, translations and signatory requirements; preview using synthetic data, diff and approval.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S17 — Member acceptance and document evidence
Exact product terms, rate, tenure, amount, payout/closure, language, version and member acknowledgement; accessible print/preview, upload where required; no generic unchecked document substitute.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

### P3-S18 — Issued document archive
Account-level application, receipt, contract, certificate/passbook and accepted disclosures; issue status, authorized signature and verification; download/print, reissue/cancel review.

**Interaction contract:** One page heading; clear sandbox banner; show role, business date, record/version, current status and next action. Persist drafts and filter state; use contextual links, loading/empty/error/blocked states and accessible form errors. Review view is read-only with explicit independent action, notes and evidence preview. On a successful action refresh authoritative state; show result and next action, not generic Saved. Technical IDs and hashes only in audit details.

## 6. Functional and backend contract
Use canonical encrypted evidence store and existing certificate/document services. Logical additions if absent: template revision, approval, applicability mapping, rendered document artifact, acknowledgement record and reissue link. Resolve effective template by entity, product, locale, event and date; fail closed for required missing document; use sanitized rendering and whitelisted tokens. Bind acknowledgement to exact immutable render hash and quote/application revision server-side. Store original artifact under protected scope, not public URLs; authorize downloads at request time. Certificate issuance depends on active/funded contract and actual issue authorization; unique serial and idempotent retry; replacement uses explicit new event.

### Common API and storage constraints
- Reuse existing services and command endpoints after checking actual schemas; proposed read/write operations are logical contracts, not claims of existing endpoints. Read catalogue/detail, save draft with expected revision, validate, submit, review, resolve effective record, simulate and evaluate readiness. Financial execution remains in its canonical module.
- Validate at API and transaction boundary: actor scope, distinct reviewer, source version, evidence integrity, effective date, immutable payload and optimistic concurrency. Monetary state updates, authorization consumption and journal events must be atomic/idempotent; retries return original outcome or an explicit stale-state error.
- Return stable business reason codes plus localized message, observed/required values, responsible role, allowed actions and scoped next route. No technical hash entry for staff.
- Use additive migrations with dry-run crosswalk, backup/rollback plan and legacy exceptions. Never backfill unknown approvals, signatures, evidence or financial events. Preserve existing member, shares, nominee and posted ledger records.

## 7. Calculation and example
Training FD example: synthetic member, ₹50,000, 12 months, approved illustrative 8% simple interest, maturity payout. Disclosure shows calculation method, actual dates, gross estimate and applicable tax/closure conditions. If the Maker changes tenure to 24 months after acceptance, old acknowledgement cannot authorize changed terms. Every sandbox print and file retains DEMO / NOT FOR FINANCIAL USE watermark; no simulated legal signature represented as real.

## 8. Verification and handoff
Run the paired story criteria in [09C_customer_disclosures_and_documents_User_Stories.md](09C_customer_disclosures_and_documents_User_Stories.md); all results start NOT RUN. Collect actual rendered Maker/Checker evidence, API response, database assertions and journal/settlement reconciliation where applicable. Check direct API denial, stale versions, cross-tenant access and repeat execution. Record unresolved dependencies as BLOCKED. Section completion requires effective reviewed configuration, correct evaluations, no critical defects and traceable acceptance. Phase 4 can consume only applicable references; production is still disabled.

## 9. Source references
- [app/nidhi/app/deposits/DepositSetupWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositSetupWorkspace.tsx)
- [app/nidhi/app/deposits/OpenDepositWizard.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/OpenDepositWizard.tsx)
- [app/nidhi/app/deposits/DepositAccountWorkspace.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/deposits/DepositAccountWorkspace.tsx)
- Original handbook chapter in `source_baseline/`.
- See master PRD for regulatory references and legal verification gates.
