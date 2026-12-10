# Company & branches — page implementation specification

**Evidence:** `12_company.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/company`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Legal profile and branch form appear side-by-side followed by long technical readiness checklist. Synthetic production warning is correct. Sidebar bottom shows active item partially obscured. No evidence of full organization configuration or branch detail.

## Target layout and behavior
Use admin page with tabs Company profile, Branches, Operating settings, Readiness & activation, Audit. Header company name/status and local demo banner. Profile read view with edit drawer and validation, verified legal identity and registration identifiers; no unapproved registration claims. Branch register: name/code, status, address where supported, staff, business date/period; primary Add branch only permitted admin, open branch detail, manage scoped staff and readiness. Creation only allowed in existing synthetic profile; show explicit local context. Operating settings timezone, fiscal year, approved products/policies links, numbering and printing defaults where implemented; policy/financial changes versioned and independently reviewed. Do not hardcode regulatory values.

Readiness summary group checks: organization and roles, accounting/policies, external CA/CS/legal, bank/Tally, data migration/security and release. Each status translated Pass / Needs review / Blocked, source evidence, responsible owner and next step. Keep raw status in details. Production execution switch remains disabled; commercial subscription cannot activate real funds. No live deployment controls introduced. Audit log with actor/action/date/entity and filters scoped admin only.

```
[Company & branches] [Edit profile / Add branch]
[Company status] [Active branches] [Readiness]
[Profile | Branches | Settings | Readiness | Audit]
[Relevant detail and contextual action]
```
Preserve `CustomerCompanyClient.tsx`, company API and activation/readiness contracts. Link separate developer provisioning only for actual authorized developer role, never financial impersonation.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Admin updates synthetic company, creates branch, assigns staff via staff workflow and switches scope; duplicate code rejected, nonadmin cannot edit, production flags remain false, legal/banking blocks visible. Verify fiscal timezone changes cannot corrupt historical transactions. Test sidebar scrolling and direct URL guards.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
