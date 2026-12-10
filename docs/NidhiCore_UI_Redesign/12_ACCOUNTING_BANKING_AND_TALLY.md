# Accounting & banking — page implementation specification

**Evidence:** `09_accounting.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/accounting`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Trial balance fills a long screen, followed by small journal and period panels, synthetic bank statement message, bank split/withholding sections and payout/export forms. The displayed trial balance is balanced at zero; not proof of accounting acceptance. Several areas look like headings rather than task workspaces.

## Target layout and behavior
Finance overview with balance/reconciliation health, current period, cash/bank and outstanding payouts, all actual ledger-derived. Tabs or nested routes: Chart of accounts, Journal entries, General ledger, Trial balance, Financial statements (only approved reports), Accounting periods, Bank accounts/statements/reconciliation, Payouts & withholding, Tally. Avoid rendering every account table on default overview. Chart accounts hierarchy/search/detail, mapping status and approved settings; journal register filter date/account/event/status, journal detail debit/credit lines, source, approval, reversal reference. Ledger detail running balance with opening and as-of reconciliation; trial balance date/scope, totals and differences, drill into account, print/export. Period close/reopen with explicit review and server guard, no editable posted records. No manual journal unless approved existing service and independent authorization.

Bank workspace: authorized account selector, import actual synthetic CSV in local demo with field mapping/preview, validation error rows, duplicate check, imported statement register, unmatched lines, match and split settlement via existing evidence and canonical service, returns and exceptions. Actual external adapters gated; don't treat import as bank confirmation. Payout wizard: select eligible obligations, preview gross/withholding/net, batch submit/approve, export, verified outcome, return or safe retry. Withholding version and periodic payout preview are dedicated configuration/actions; real CA rules pending. Tally mapping and manifest history, download, checksum in detail, reconcile totals; no claim of live import. Reuse PR32 `CustomerBankStatements`, `CustomerLedgerControls`, report and finance fixes; preserve all financial controls.

```
[Accounting] [Role-specific primary action]
[Reconciliation health] [Open period] [Cash/bank] [Payouts pending]
[Accounts | Journals | Ledger | Trial balance | Bank | Payouts | Tally]
[Relevant scoped table/detail only]
```
Use money display with debit/credit and exact totals, meaningful date labels (As of, From, To). Do not expose SHA/hash in primary list except expandable export details. Current/snapshot reports clearly labelled. Do not add another GL.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Browser verify posted journal drilldown from deposit/loan, as-of trial balance correct after reversal, period close/reopen, statement import duplicate/error and split match/return, payout approval/export/confirm/return/retry, Tally file and totals. Verify scoped finance/report permissions, no unauthorized manual journal, financial reconciliation zero unexplained difference. External banking/Tally acceptance remains separate.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
