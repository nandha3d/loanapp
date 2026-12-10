# Role-aware dashboard — page implementation specification

**Evidence:** `02_dashboard.webp` (supplied screenshot). **Existing entry:** `/nidhi/app`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Four count cards and an operational exceptions list occupy most of the top viewport. There are no visible financial amounts, business trends, actionable shortcuts, maturity calendar or identity/branch controls in the topbar. The demo has one member and no active deposits; that is not evidence of absent backend.

## Target layout and behavior
Replace the default page with a role-aware operations overview. Header: “Overview”, legal company/branch, business date and refresh/as-of. First row: scoped deposit liability, secured loan outstanding, available cash, pending approvals (or permitted equivalents). Secondary row: active members, FD/RD counts and maturity due. Use INR amounts with tooltips/accessible full value, not meaningless zero for unavailable data. For checker highlight approvals and exceptions; maker sees drafts/returned requests; teller sees session and cash/cheques; finance sees reconciliation; admin sees staff and readiness. No authority = useful permitted summary.

```
[Overview · Head Office · business date] [Role-based primary action]
[Deposit liability] [Loan outstanding] [Cash] [Pending review]
[Work queue: prioritized items + links] [Maturities & overdue]
[Portfolio trend if verified series exists] [Reconciliation / exceptions]
[Recent activity and quick actions]
```
Make metrics drill into correct filtered register, show as-of and scope. Trend charts only if server provides historical series with clear date range and authoritative balances. No chart of fabricated values. Distinguish zero records, missing approved policy, and restricted metrics. Dashboard API/read models must reconcile with existing journal, loan and deposit domain services. Keep server query cost bounded, parallelize safe reads, don't load all member data client-side. If metric unavailable, show reason not 0. Quick actions only link to verified workflows.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
For populated synthetic branch A and branch B, compare each KPI to exact server totals; verify branch switching, empty state, pending exception count, role-specific quick actions, unavailable policy and no cross-branch access. Test dashboard at all global breakpoints and populated/empty states.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
