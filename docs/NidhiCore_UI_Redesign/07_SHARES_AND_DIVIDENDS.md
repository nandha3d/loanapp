# Shares & dividends — page implementation specification

**Evidence:** `04_shares.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/shares`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
One long screen combines share applications, terms, certificates, transfer and dividend declaration. Forms contain fixture request refs, prefilled remarks/profit/rate/cap/face value and hash. Checker sees unavailable maker form and empty terms card. Two “Value date” fields are indistinguishable.

## Target layout and behavior
Split into tabs Overview / Applications / Holdings & certificates / Transfers / Dividends / Terms (admin/authorized). A summary of paid-up share capital, pending subscription and dividend obligations only from ledger. Applications register links to detail: member, approved share terms, amount, funding status, allotted count, certificate. Primary request shares for maker; checker review/fund/allot from exact request. Generate certificate number and print/reprint using existing contract. Use evidence picker, no policy ID or manual hash. Holdings tab shows current share holdings and certificate history; transfer wizard from eligible member holding, target eligible member, share quantity, terms and review. Redemption or exit only if approved policy and implemented service; otherwise explicit blocked case.

Dividends should be a multi-step declaration: select approved financial year/record date/payment date (distinct labels) → authoritative distributable profit, approved face value and policy rate/cap with source → preview eligible member entitlements and totals → attach actual signed resolution → submit/check → approved payout batch linked to finance → payment/return/reconcile. Do not prefill arbitrary financial figures or hardcode statutory thresholds. Share terms are versioned: list, detail, proposed/approved/effective dates, approval. Avoid generic “No shares, transfers or dividends” for every table; use relevant empty states.

```
[Shares & dividends] [New subscription]
[Share capital] [Pending applications] [Dividend payable]
[Applications | Holdings | Transfers | Dividends | Terms]
[Scoped records + actions]
```
Preserve `CustomerSharesClient.tsx` and shares API bindings for terms, subscription, allotment, certificate, transfer and dividends. Audit missing payout/exit bindings against WP06 and PR32; reuse finance batch workflow.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Real UI subscription → verified payment → allotment → certificate print; transfer with eligible holding, insufficient share rejection; dividend preview/review/batch and return with ledger reconciliation. Test conflicting replay and duplicate certificate, unauthorized export, effective-date rule changes. Verify different date labels and no fixture defaults.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
