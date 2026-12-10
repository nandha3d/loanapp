# Collections & receipts — page implementation specification

**Evidence:** `07_collections.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/collections`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Two side-by-side quote/post forms require manual request IDs, repeat amount/date/account and show a separate policy decision selector. This duplicates entry and risks mismatched quote vs posting. No active targets in demo; receipts list is empty.

## Target layout and behavior
Primary New collection, receipt register as landing, tabs Receipts / Pending confirmation / Reversals. Use a single guided payment flow: select member → eligible obligations (loan, RD and other approved targets) → allocate one or multiple items within policy → server preview with outstanding, principal/interest/charges and exact total → payment method and verified evidence → submit for independent authorization as required → posted receipt or pending status. The posting form consumes exact quote/intent, no repeated independent amount entry. For cash show teller/session availability; digital choose matched bank line with amount/reference/status; cheque goes to pending instrument workflow, never marked paid before clearance. Hide unsupported channels with reason. Generate request identity and item refs; no manually entered technical IDs. Real external UPI/bank reference is conditional, not a required internal placeholder.

Receipt detail: human receipt no, member, branch, date, mode, allocations, amount, state, linked original/reversal and journal reference, print/download/reprint. Reversal initiated on posted receipt, reason/evidence and exact original allocation, approved compensating posting, updated balances and audit. No estimated reversal. Multi-item allowed only if canonical service supports; preserve atomic rollback and no cross-member mixing. Search/pagination by receipt/member/date/payment/status. Display pending unknown payment separately from failed and reversed.

```
[Collections & receipts] [New collection]
[Today's posted amount] [Pending confirmation] [Reversals]
[Receipts | Pending | Reversals]
[Receipt | Member | Date | Mode | Amount | Status | Actions]
```
Retain `quoteCollection`, `postCashCollection`, `confirmDigitalCollection`, `reverseCollection`, `getReceipt` in customer API, use shared wizard and exact policy intent. No new ledger.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Actual browser entry for cash and digital, RD receipt, mixed allocations if supported, pending cheque, receipt print, reversal. Verify same reference replay, changed amount conflict, concurrent bank evidence claim, branch lock, timeout recovery, original allocation and journal totals. Empty account state links to permitted account setup.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
