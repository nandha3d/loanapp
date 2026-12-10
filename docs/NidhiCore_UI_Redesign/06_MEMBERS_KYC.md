# Members & KYC — page implementation specification

**Evidence:** `03_members.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/members`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Checker sees a large maker-authority notice, a one-row register, separate nominee form and member exit form with manually entered revision, request reference, policy ID and prefilled document hash. The member detail button exists but screenshot does not show its content.

## Target layout and behavior
List-first member directory with count/status summary, primary New member (maker), filters KYC/membership/branch, search name/member number/phone, pagination. Row action View profile; contextual review for checker, edit and service request for entitled staff. Remove repeated maker-only cards from checker home. Use member profile route/drawer (e.g. `/members/[id]` after route audit) with header: member number, name, KYC status, membership status, branch, join date. Tabs Overview, KYC & documents, Nominees, Shares, Deposits, Loans, Activity. Mask PII and show scoped documents only.

New member wizard: identity/contact and existing customer match → eligibility and KYC evidence → nominee/joint-holder details when permitted → review & submit. Checker sees submitted application evidence and review summary, approves/rejects using existing service; no raw decision ID. Nominee revisions appear in contextual detail with existing and proposed details, effective date and independent verification. Member exit initiated from member detail, select approved reason/type, show share/deposit/loan obligations and blocks, attach signed evidence and submit; approved checker executes only if eligible. Do not make a generic exit form visible on the directory for everyone. Generate reference/hash server-side; no fake document. Preserve existing customer/member identity, audit, duplicate prevention and policy conditions.

```
[Members & KYC] [New member]
[Active] [Pending KYC] [Pending membership]
[Search + KYC + status] [Export if authorized]
[Member no | Name | KYC | Membership | Portfolio | Actions]
```
Use actual `CustomerMembersClient.tsx`, customer members API, current member detail and nominee services; add read-model/query/pagination only if missing. Cross-link to share and account detail with permission.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Browser maker creates an application, attaches synthetic evidence, checker verifies and approves, member detail loads, nominee amendment verified, exit blocked with outstanding obligation, eligible synthetic exit succeeds. Validate duplicate member, unauthorized member detail/document download, and maker self-approval denial. Test populated, empty and long names.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
