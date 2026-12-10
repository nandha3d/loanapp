# Staff & authority — page implementation specification

**Evidence:** `13_staff.png` (supplied screenshot). **Existing entry:** `/nidhi/app/staff`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Create/invite and grant forms sit above a wide staff directory with multiple inline dropdowns and actions, followed by grants and audit log. This makes account management and sensitive authority changes cluttered; synthetic email guidance is visible and appropriate for this environment.

## Target layout and behavior
List-first staff directory with search/filter by role, branch, status, invitation state and financial authority; primary Invite staff (admin). Columns name/username, app role, scope, financial role, status and Actions menu. Move role/branch edit, invitation resend, suspend/reactivate, revoke sessions into contextual detail/dialog with explicit consequences. Avoid “Toggle status”; show action label Suspend or Reactivate. Staff detail: identity, branch assignments, role/capability, grants/expiry, invitation state, audit and session controls if authorized. Financial authority tab lists maker/checker/teller grants, scope, effective/expiry, reason and status; grant/delegate wizard selects authorized staff and scope, checks separation, reason/evidence, confirmation and approval if required. Revoke clearly with consequence; no self-grant, dual role or arbitrary escalation. Last-admin protection.

Invite flow: name, supported login identifier, contact/email, role and branch, review, send one-time invitation; real delivery status vs test Mailpit. Do not expose reset/invite code to ordinary customer UI. Explain synthetic address restriction in local demo. Use shared permission matrix and translated role labels, distinguish “Field agent” compatibility role from financial teller authority. Audit tab filter actor/date/action/target, no secrets. Do not make developer a checker.

```
[Staff & authority] [Invite staff]
[Active staff] [Pending invites] [Expiring grants]
[Directory | Financial authority | Audit]
[Name | Role | Branch | Authority | Status | Actions]
```
Preserve staff API and DB-scoped authority, session revocation, existing invite/activation security. Profile link accessible via topbar even when sidebar scrolls.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Real browser invite through synthetic mail, accept and login, update role/branch, grant/delegate then revoke, immediately deny old authority/session; self-grant/dual maker-checker/last-admin removal blocked. Concurrent invite/reset and cross-branch denial. Verify action menu and confirmation labels, mobile directory usability.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
