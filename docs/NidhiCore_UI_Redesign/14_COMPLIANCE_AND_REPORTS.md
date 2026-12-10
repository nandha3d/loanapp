# Compliance & reports — page implementation specification

**Evidence:** `11_compliance.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/compliance`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
The page stacks compliance snapshot, policy, evidence review, recorded decisions, statutory inputs and report catalogue. Raw error codes and report names dominate. Zero deposit cap/reserve values appear alongside missing-data flags; report catalogue already distinguishes current registers in some rows. Preserve this truthfulness.

## Target layout and behavior
Separate Overview, Policies, Evidence review, Statutory inputs and Reports. Overview explains readiness and unavailable figures in plain language, grouped blocking reasons with authorized next actions, date/scope, data completeness and linked evidence; show “Not available — signed inputs required” rather than misleading zero when missing. Do not claim compliance based on synthetic policy. Preserve exact raw code under expandable technical details. Use approved policy versions, statutory reference dates and reporting basis; no legal thresholds invented. CA/CS sign-off is actual evidence, not an “Active” badge alone.

Policies: version register, compare versions, effective dates, submit/approve with reviewed evidence. Evidence review list and detail: supporting document, maker, rules, independent verifier, status, exact intent, audit. No default PASS or auto-verification. Recorded decisions searchable by business reference, not raw hash. Statutory input form with proper report date, signed evidence, NOF/NPA and reconciled derived figures, difference review and approval. Keep company vs branch permissions explicit.

Reports catalogue: human names, group (members/deposits/lending/finance/statutory), basis, scope and date support, prerequisite status; open report detail with filters, data preview, download/print and authorized drilldown. Current-only registers use today and disable historical date with reason; true as-of reports reconstruct effective-dated balances or status. Never use current loan balances for prior dates. PR32 report fixes must be preserved and independently verified. Provide all supported 11 catalogue codes plus compliance; no claim every statutory report is certified. Mask sensitive data, CSV safety, bounded query, signed download if async.

```
[Compliance & reports] [As of · scope]
[Readiness summary] [Missing evidence and action queue]
[Overview | Policies | Evidence | Statutory inputs | Reports]
[Human-readable status and report list]
```
Use existing compliance API, customerReports and canonical historical queries, not a second calculation engine.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Test approved vs missing evidence, rule outcomes, independent review, historical loan balance/NPA before and after repayment, current-only report date rejection, unauthorized company-wide export, report CSV safety and correct dates. Verify all report names and reasons localized. Production stays blocked without external approvals.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
