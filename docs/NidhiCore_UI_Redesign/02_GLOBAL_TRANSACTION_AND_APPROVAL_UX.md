# Global transaction UX, evidence and maker-checker

## Problem
Screens expose request IDs (`quote-01`, `rcpt-post-01`, `exit-req-01`), policy decision ID dropdowns, technical enum codes, synthetic remarks and prefilled SHA-256 strings. The ordinary operator must not manually stitch together transaction hashes or decision IDs. Existing backend contracts and V4.1 security remain mandatory; translate the UX, not the financial control.

## Standard transaction flow
```mermaid
flowchart LR
 A[Find record] --> B[Enter business details] --> C[Server quote and validation]
 C --> D[Attach or select actual evidence] --> E[Maker submits exact intent]
 E --> F[Independent checker review]
 F --> G{Decision}
 G -->|Return or reject| H[Reason and new revision]
 G -->|Approve| I[Authorized transaction execution]
 I --> J[Confirmed receipt and ledger reference]
 I --> K[Pending or exception]
```
Use existing canonical services and immutable policy intent. Distinguish review-only approval requests from executable policy decisions; never claim an approve status is posted funds. If an existing command requires checker to execute from transaction screen, review queue deep-links to exact approved transaction, with human-readable summary and original evidence; do not silently alter semantics. No generic approve-and-execute function for unsupported types. If needed add a typed orchestration/read-model adapter only with owner-approved contract and independent review; no second approval ledger.

## Business-facing vs internal fields
- Request identity: generate stable server/client cryptographic idempotency reference per intent, persist across retries, new intent on meaningful edits; never hardcode fixture request keys. Business document number optional only if genuine external reference.
- Policy decision: select business transaction from authorized pending queue; resolve exact matching scoped intent server-side; display reference only in details. Never select arbitrary unrelated decision. Bind approved amount, branch, member, evidence, dates, product version and command; stale quote/decision triggers re-review.
- Document SHA-256: evidence upload or choose verified document from existing secure store; server hashes actual bytes, links immutable evidence, supports authorized review; if real evidence store not present, implement reviewed contract or explicitly block dependent action. Do not let synthetic hash strings masquerade as documents. Never expose actual secrets or sensitive files in screenshots.
- Rule outcomes: default unresolved, evidence blank, existing obligation unconfirmed; objectively verifiable facts derived from server records, manual attestations explicit and traceable, independent checker review. Preserve PR32 evidence-review changes if verified. Localize N01–N13 rule names and reason; raw codes in advanced detail.
- Amount/rate/terms: no hardcoded profit, principal, rate or statutory cap as operational default. Use approved configured terms and validated explicit amounts, quote snapshot and effective date. Zero valid only where meaningful. Demo examples belong in placeholders or isolated fixture seeds, not normal form values. Avoid date default if it implies approval/backdating; server business date may be safe default with visible source.
- Selection: scoped searchable member/account/branch/bank evidence picker; show eligible options, reasons for exclusions where safe; never trust selected client IDs or expose cross-branch records.

## State handling
Draft → validation → submitted → pending review → approved/rejected/returned → execution pending → posted/failed/exception/reversed (only relevant supported states). Show immutable timeline, who/when, reasons, scope and receipt. Loading disables duplicate submission; timeout shows unknown/pending, queries definitive outcome by stable ref before retry. A quote is not posted; pending cheque is not settled. Preserve maker/checker separation, role revocation, exact replay, accounting period lock, one ledger, atomic bank evidence consumption, compensating reversals and tenant isolation. No direct DB writes to satisfy tests. Display business-friendly translated errors, technical correlation ID in details; do not expose stack traces or secrets. Require confirmation for financial execution, reversal, release, membership exit, staff suspension and role grants; clear action summary and consequences.

## Test contract
For each transaction prove through real browser forms: role-appropriate page, data entry, server quote, actual evidence, maker submission, independent checker login, review/execute, receipt/ledger assertions, error/denial. Test conflict replay, parallel click, stale terms, revoked authority, cross-branch, failed evidence, unresolved rule, and cancellation where relevant. Record exact commit and screenshots. Backend tests remain mandatory. Do not invent completed workflow for missing API; implement via existing service under V4.1 or document blocked state and acceptance gate.
