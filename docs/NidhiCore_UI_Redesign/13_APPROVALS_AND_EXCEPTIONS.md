# Approvals & exceptions — page implementation specification

**Evidence:** `10_approvals.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/approvals`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Current screen has five count cards and one empty table. It explicitly says “Review only. Use the transaction screen to authorize or post financial changes.” This is honest and must not be replaced with a misleading generic execute button.

## Target layout and behavior
Create a unified work queue with tabs My submissions, Pending review, Completed, Exceptions. Counts are scoped and drillable. Rows: business reference, workflow type, member/account, amount, branch, maker, submitted age, priority and status; no opaque entity ID as primary label. Filter type/status/date/branch, search and pagination. Pending review opens a side panel/detail: exact immutable transaction summary, proposed vs existing values, evidence preview, rule outcomes and policy version, maker timeline, reason and expiry, any current blockers. Allow only supported reviewer actions. For review-only approvals, explain scope, record outcome, deep link to transaction screen with exact intent to execute; display distinct labels “Review approved — not posted” and “Posted”. Use existing PR32 scope/concurrency fixes; do not present generic approve as financial authority. Where generic approvals are unsupported, disable with explanation and supported next action.

Exceptions: separate queue by severity/status/age/owner and domain source, detailed reason, authorized recovery action, evidence and audit. No silently clearing exception because user viewed it. Cash variance, unclaimed maturity, held day, failed payout, reconciliation, collateral recovery and stale verification must link to correct workflow. Maker sees returned/rejected reasons and can revise through new intent; never alter original. Add keyboard-accessible review panels and confirmation. Concurrency: pending-to-reviewed compare-and-set or lock, independent checker, immutable payload intent, role revalidation in transaction, exact event linkage; preserve release guards.

```
[Approvals & exceptions] [My work]
[Pending review] [Returned] [Critical exceptions]
[My submissions | Pending | Completed | Exceptions]
[Work item | Member/account | Amount | Owner | Age | Status]
```
Use existing `CustomerApprovalsClient.tsx`, governance route and approval services. Separate review record from executable financial command in UX and data.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Maker submits actual transaction → checker opens queue and reviews evidence → supported approval/reject → deep link executes exact transaction where authorized. Test concurrent checkers, self-approval, stale/tampered payload, role revoked, review-only cannot execute, branch isolation, exception not falsely closed. Use populated test queue.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
