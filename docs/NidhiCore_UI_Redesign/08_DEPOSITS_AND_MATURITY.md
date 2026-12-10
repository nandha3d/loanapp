# FD, RD and maturity — page implementation specification

**Evidence:** `05_deposits.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/deposits`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
A very long page includes empty products, no approved deposit product notice, deposit register, correction panel, maturity search, contribution and settlement tables. The current demo is not configured with approved products; this blocks useful demonstration. Checker-only screenshot cannot establish absence of maker actions.

## Target layout and behavior
Use deposits overview with separate FD and RD registers, product management, maturity queue, interest/accrual, corrections and unclaimed cases. Tabs or audited nested routes. KPI strip: active deposit accounts, principal/liability, maturities due, pending servicing; distinguish gross liability from deposited principal. Authorized New deposit opens product/member wizard; if no approved product, link to product setup or explain administrator dependency. Do not leave empty quote card. Product setup: draft approved rate, tenure, interest frequency, payout mode, eligibility, limits, premature/renewal rules, effective version and maker/checker publish. Reuse PR32 `CustomerDepositProducts` and `CustomerAccrualCorrections` if merged and verified.

Deposit wizard: member and type → approved product version and terms → server quote (gross/net, maturity date, schedule) → evidence/submit → checker approval/funding. FD/RD detail: status, approved contract, actual posted principal, accrued/paid interest, maturity, liens, nominees, receipts and ledger history, RD due schedule. Account contextual actions: RD receipt/reversal, correction quote and execution, maturity quote, renewal, early closure and unclaimed claim. Each is guided with authoritative quote, lien/obligation blockers, supporting documents and independent review. Never hardcode rates or settlement values. Interest payout links to finance and verified bank outcome. Keep contributions and accrual revisions traceable. Forecast tab has from/as-of and maturity-through date, status and account filters, drilldown, export where authorized; clearly distinguish projected from posted values.

```
[Deposits] [Open deposit]
[FD liability] [RD liability] [Due in 30 days] [Review]
[FD | RD | Maturity | Products | Accruals | Claims]
[Register with product, member, balance, maturity, status]
```
Use existing deposit API for quote/apply/approve/fund/post RD/reversal/corrections/settlement/renewal; verify missing UI commands and PR32 corrections before new development. Product approval and statutory limits remain server-approved; no fake product config in real customer environment.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Create approved synthetic product through actual UI; fund FD, post periodic interest, settle or renew; RD contributions and reversal, correction and maturity; reject lien closure and duplicate funding, stale product, invalid evidence, unauthorized scope. Reconcile deposit/interest and payout journal; verify empty setup guidance. Test past-date report/forecast distinction.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
