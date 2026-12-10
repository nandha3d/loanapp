# Secured lending — page implementation specification

**Evidence:** `06_lending.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/lending`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Quotation and sanction appear as parallel generic forms with preset principal/rate/tenure, raw FD_LIEN enum and policy decision ID. Approved terms table is visible but there is no prominent application queue or collateral-specific management in the screenshot.

## Target layout and behavior
List-first loan workspace with application pipeline, active portfolio, collateral and settlement queues. Primary New loan application (maker). Tabs Applications / Active loans / Disbursements / Collateral / Settlement & recovery / Terms. Metrics: outstanding principal, active loans, pending disbursement, overdue amount (verified). Quote and sanction must be a single connected workflow, not unrelated duplicate forms. Wizard: select eligible member → collateral type (Fixed deposit lien, Gold, Property) → eligible FD or authorized collateral details/valuation evidence → approved terms and requested amount/tenure → server quote, LTV/exposure, repayment schedule → evidence and submit. Checker receives exact quote and evidence, sanctions/reserves collateral, then authorized disbursement with verified cash/bank proof. No fixture amounts or manual policy IDs. Contextual status actions on detail only.

Loan detail: member, loan number, status, principal, interest, balance and due date; repayment schedule with paid/due allocations, collateral tab with custody/valuation/lien, disbursement and receipts, audit. Repayment link preselects loan in collections. Settlement quote verifies all obligations, approval and release; release case after reversal if already released. Gold/property detail and custody/valuation controls only if service permits; add missing authorized interface, not fake physical custody or legal verification. Terms version page with approved limits and evidence; translate collateral enums. Show disbursement pending vs completed and print sanction/closure documents if supported.

```
[Secured lending] [New application]
[Loan outstanding] [Active] [Pending funding] [Overdue]
[Applications | Portfolio | Collateral | Settlement | Terms]
[Loan no | Member | Collateral | Outstanding | Status | Actions]
```
Reuse `CustomerLendingClient.tsx`, customer lending API and canonical loan services. Keep exact sanction replay, separate maker/checker, collateral reservation, verified final repayment and release. No direct unsecured legacy origination.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Real UI journeys for FD-backed, gold and property; eligibility/valuation, quote, approval, sanction, funding, partial/final repayment, closure and release. Test stale LTV, duplicate pledge, wrong branch, unpaid obligation, exact/conflicting replay and post-release cheque return recovery. Reconcile journal and installment balances.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
