# Teller & day-end — page implementation specification

**Evidence:** `08_teller.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/teller`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Session, denominations, close, reopen and empty cheque/cash movement registers all appear together. Status displays raw NONE; numeric fields and remarks are fixture-like. Closing and reopening controls appear even with no current session. Vault and cash handover are not shown.

## Target layout and behavior
Session-first teller workspace with business date, session status, expected drawer balance, cash in/out and pending instruments. Primary Open session only if eligible; opening balance derived/approved by existing policy, not arbitrary editable drawer total. Active session shows collection shortcut, cash movement register, vault transfer/handover and cheque tabs. Use context-sensitive actions based on session state; close/reopen never shown as ordinary simultaneous actions. Shared stepper for day-end: count denominations (currency labels, pieces and calculated amount) → compare server expected vs counted → explain variance and attach evidence → maker submit → independent checker approve/execute → locked day summary. Reopen only closed day with explicit reason and approval; show who and when. Use authorized supported denomination configuration, not assumed legal claims.

Cheque register with number, member, obligation, bank, amount, received/presented/cleared/returned state; receive/present/settle/return actions from detail, verified bank evidence picker, exact allocation and compensating reversal. Separate physical cash and non-cash movements. Vault/handover: transfer source/target, available cash, counts, acknowledgement and independent approval where required, audit. If customer API absent, extend existing teller domain contract safely; don't invent new balance table. Show operational exceptions with next step.

```
[Teller & day-end · business date] [Open session / Close session]
[Session status] [Expected cash] [Cash in/out] [Pending cheques]
[Session | Vault & handover | Cheques | Day-end history]
[Transactions / contextual actions]
```
Reuse `CustomerTellerClient.tsx` and teller commands. Verify current PR32 guard changes and pending actual customer vault/handover parity.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Browser open, cash collection and authorized transfer/handover, balanced close and variance case, locked-day denial and approved reopen. Cheque receive, present, clear and return including after later repayments; no bank evidence reuse or fake cash movement. Test teller vs checker actions, raw status translation, zero-session state.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
