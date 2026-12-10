# Profile & security — page implementation specification

**Evidence:** `14_profile.webp` (supplied screenshot). **Existing entry:** `/nidhi/app/profile`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
Identity fields, password form, grants and MFA form are all visible. Header gives current role and scope but no clear session/security status. Long grants table and password/MFA forms are presented with equal weight.

## Target layout and behavior
Profile overview with user identity, role, authorized branch, current financial grant, MFA status and session security. Tabs Personal details, Security, Financial authority, Preferences (or sections when short). Read-only identity fields from server; request admin correction if necessary. Password change in focused form/drawer using shared PasswordInput, current/new/confirm, policy requirements sourced from actual auth, success and revocation behavior. MFA card: status Enabled/Not enabled, enable flow current password → QR/secret only during setup → verify code → confirmation; backup/recovery only if implemented and approved; disabling/re-enrollment requires appropriate verification. Do not expose secret in persistent page or logs. Session management: current session and authorized revoke-other/all sessions with explicit outcome, no false device inventory if backend lacks it. Separate Sign out from revoke-all. Financial grants list branch, role, expiry and status, read-only for self. Preferences language/theme persisted safely.

```
[Profile & security]
[Identity summary · branch · role] [MFA status]
[Personal | Security | Authority | Preferences]
[Focused actions: Change password, Enable MFA, Revoke sessions]
```
Retain existing `CustomerProfileClient`, `CustomerAuthenticator`, auth recovery and JWT revocation. Verify login after MFA with separate browser context. Company/role changes never writable from self-profile.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Actual UI change password (wrong current rejected), verify old session revoked, MFA enroll/verify and login, wrong/replayed code denial, revoke sessions, grant read-only scope, locale/theme persistence. Ensure no real secrets in screenshots and confirmation on sign-out/revoke.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
