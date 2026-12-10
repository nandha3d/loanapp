# NidhiCore login — page implementation specification

**Evidence:** `01_login.webp` (supplied screenshot). **Existing entry:** `/nidhi/login`. All requirements in 01–03 apply. The screenshot is a local synthetic role-specific capture; verify latest source and PR32 before editing.

## Current observation
A centered white card on a dark purple gradient is visually simple, but the large blank background, generic sign-in layout, prefilled demo username and always-visible optional authenticator field make it feel like a technical login. The password is masked; no actual credentials can be inferred.

## Target layout and behavior
Use a shared AuthLayout and AuthForm with product brand, verified company identity where available, concise staff sign-in heading and demo notice. A restrained solid/theme-based background and centered max-width 420px form; optional brand panel on wide desktop only if useful. Do not add stock images or marketing claims. One primary action. Links for recovery/invite are secondary. On small screens use full-width form with safe gutters.

Layout:
```
[Brand + company identity]    [Language]
[Staff sign in]
Username / email (only supported identifiers)
Password [show/hide]
[Sign in]
Forgot password?  |  Accept invitation
[Environment notice / support]
```
Use shared password input with caps-lock guidance if available; support password manager/autocomplete. For MFA use a step or conditional prompt only if existing server auth safely supports it; retain current optional code otherwise with clear help. Avoid account enumeration. Include expired/invalid invite, suspended user, incorrect login, rate limiting, password reset and authenticator recovery states. No default user/password values, no returned reset codes except strictly isolated test harness. Preserve Auth.js, edition/domain and session revocation contracts. Login success lands at authorized `/nidhi/app`, not engineering workspace. See 18 for recovery screens.

## Shared implementation requirements
Use shared PageHeader, DataTable, FilterBar, EntityPicker, StatusBadge, DetailLayout, FormField, Wizard, ReviewPanel, EvidencePicker and EmptyState as relevant. Do not copy component CSS into this page. All user-visible copy localized to six languages, including errors and enum statuses. Preserve every existing supported command, role gate, financial reference and sandbox restriction. Audit route-to-API and action-to-service mapping before changes; list missing endpoints explicitly and reuse canonical domain service. New routes/tabs need server scope checks and compatibility navigation. Loading, empty, denied, error, success, pending and stale intent states required. Avoid fixture defaults or raw internal IDs.

## Acceptance tests
Verify correct/wrong password, active/suspended tenant, required/wrong/replayed OTP, password manager, reset/invitation and revoked sessions, safe return URL and cross-edition denial. Test real form interaction, not only credential API. At 320/390px all controls reachable without horizontal scroll. No screenshot with real secrets.

## Delivery evidence
Capture before/after screenshots at same role, dataset and viewport; maker/checker/teller where applicable, populated and empty states. Record exact SHA, changed files, UI-to-API traceability, actual Playwright form interactions, negative tests, financial assertions where applicable, localization/accessibility and remaining blockers. Do not mark a feature complete merely because the route renders.
