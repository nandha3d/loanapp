# 03 — Business-first UI and unified approval design

## Navigation and common screen

Retain sidebar modules, theme and branch selector. Place a contextual **New member / New FD / New loan / Record payment** action at the top of each module. Advanced policy forms stay in Compliance & Reports under a clearly labelled administration area, not the default task path. No separate daily policy-creation step.

```
New fixed deposit                       Draft
Member [search by name / member no.]    Scheme [approved schemes]
Amount [10000.00]                        Tenure [12 months]
Quote: maturity date, rate, interest, payout, calculation version
Compliance checks: 3 passed | 1 needs document | 0 failed
  Member active          Passed      [View member]
  Product approved       Passed      [View terms]
  Deposit capacity       Review      [View explanation]
  Supporting declaration Needs file  [Attach]
[Save draft] [Submit for approval]
```

Example layout only. Actual checks and fields depend on approved rules and product. Never use example pass badges as data.

## Common reusable components (proposed names)

- `BusinessWorkflowHeader`: reference, branch, member, stage, actor and next action.
- `ComplianceCheckPanel`: plain-language check title, status, observed vs required fact, source/as-of date, remedial link and advanced rule code.
- `EvidenceUploader`: approved file type/size, upload/scan state, document label; server returns digest. Support references to existing approved evidence without re-upload where valid.
- `ApprovalSummary`: immutable review revision, before/after changes, quote and posting preview, human attestations, expiry and expected next stage.
- `WorkflowTimeline`: actual event sequence, maker, checker, assignee, timestamps, reason; unknown historical attribution shown explicitly.
- `LinkedRecordDrawer`: safe routes by authorized server-resolved references; show human references first; technical details collapsed.

## Status and actions

| Dimension | States | Meaning |
|---|---|---|
| Check | Passed / Failed / Needs review / Missing evidence / Not applicable / Stale | Derived or attested fact; only eligible rule definition permits N/A |
| Request | Draft / Submitted / In review / Returned / Rejected / Authorized / Expired / Cancelled | Approval lifecycle, not ledger status |
| Execution | Not started / Awaiting settlement / Executing / Posted / Failed / Reversed | Domain-specific financial stage |
| Document | Uploading / Quarantined / Scan passed / Rejected / Verified | Scan does not establish truth or legal validity |

Show only permitted actions; a denied API still returns safe structured error. On return, maker creates a new revision; old facts and approvals stay read-only. No resubmission without reviewing changed fields. On approval display exactly what is authorized, e.g. “FD opening approved; funding pending”. For an approved posting action, execute through canonical service only by the authorized role and with exact settlement evidence.

## Unified Approvals & Exceptions

Queue columns: request type, business reference, member, branch, amount/currency where relevant, stage, risk/failed checks, submitted by, assigned reviewer, age, expiry, next action. Tabs: My tasks, awaiting review, returned to me, authorized awaiting execution, completed, exceptions. Search, sort, page server-side; filter branch/date/type/status, all company access only when explicitly authorized. Keep prior maker and checker history when handing over tasks. Do not make assignee equal original requester. Approval/rejection detail must include current data freshness, differences, evidence files and reasons. Require independent reviewer attestation for human checks; do not allow bulk approval to skip review.

## Accessibility and UI acceptance

Keyboard focus on drawer open and restore on close, escape close, screen-reader labels, accessible error summary, visible loading, no duplicate content, no horizontal page overflow at 320/390/1024/1440/1920px. Human-readable business dates in Asia/Kolkata display while preserving canonical stored UTC instants and server business date. Six locales; no technical IDs as primary labels. No links to invalid placeholders; safe external links only. Read-only demo shows actual allowed controls disabled with explanation, not invisible errors.
