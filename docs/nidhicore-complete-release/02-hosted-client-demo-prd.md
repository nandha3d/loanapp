# PRD — Hosted client demo (sandbox only)

Version 1.0 | Draft | 10 December 2026 | Owner: product lead | Scope: V4.2 extension, not a new financial product.

## Objective

A prospective Nidhi director or staff member can open a branded HTTPS link and use a unique expiring invitation to inspect realistic synthetic business data in the existing `/nidhi/app` UI. They do not see engineering workbenches, platform registry, real tenants or production controls. No live money, documents, notifications or bank actions are possible.

## Release stages

D0: read-only external preview first. D1: isolated interactive simulation after additional acceptance. D2: formal customer UAT under separate scope. Production is not part of this PRD. No public signup, real member KYC, member self-service, real payments or live statutory filing.

## Proposed architecture and rules

Keep existing local `local_demo` behavior and loopback constraints. Add an explicit new server-owned hosted profile (proposed `hosted_demo`) via reviewed changes to edition, route/auth, deployment and provisioning contracts. Preserve `NIDHI_ENVIRONMENT=sandbox` and `productionExecutionDisabled: true`. Permit production-optimized build/runtime only under approved hosted-sandbox configuration; `NODE_ENV=production` is a build/runtime property, NOT permission to execute real financial activity. Require exact HTTPS canonical origin/host allowlist, trusted proxy configuration, dedicated non-production DB identity/network and credentials, synthetic tenant binding and deny-by-default feature switch. Never accept an arbitrary hostname or tenant from a request. No disabling existing local guard checks to make hosting work.

Each prospect gets its own deployment/database or strongly isolated tenant with independently tested segregation; recommended first release uses one isolated database per prospect. Prefer separate cloud project/network from production. No connection to any live bank, payment, KYC, email/SMS/WhatsApp or Tally endpoint. Only approved access-invitation delivery is permitted through a dedicated identity service; transaction notifications must use a sink. No real keys or personal/member data in demo fixtures. Use a production-optimized server behind HTTPS and a private ingress/auth boundary; no publicly exposed dev server, database, Mailpit or platform registry.

## Functional requirements and user stories

### DEMO-001 — Hosted profile (D0)
As a platform operator, I want a separately authorised hosted sandbox runtime so that clients can access the existing staff application without enabling live transactions.
- AC01: valid approved HTTPS origin, environment, synthetic tenant and dedicated DB config allow hosted `/nidhi/login` and `/nidhi/app` using a production build.
- AC02: mismatched host, unapproved origin, invalid DB identity, missing flags, unknown profile or production DB config fails closed; local and ZoloFund paths retain existing behavior.
- AC03: server verifies every financial capability remains sandbox-only; a changed client payload, cookie, environment hint or route cannot turn on live execution.

### DEMO-002 — Prospect provisioning (D0)
As a platform operator, I want an approved prospect workspace so each customer's demo is isolated.
- AC01: hosted request starts draft; approval records domain/TLS, tenant, region, DB identity, resource ownership, expiry and operator; no automatic enable on draft.
- AC02: provision via reviewed idempotent job; unique target binding, separate migration verification, no existing unrelated tenant or live data; failed partial job resumes safely or rolls back.
- AC03: seed manifest and tenant checks pass; repeated provisioning creates no duplicate records. Store secret references, never passwords or full connection strings in registry.

### DEMO-003 — Secure invitation (D0)
As a prospect, I want a personal login so I can explore the demo without a shared administrator account.
- AC01: one-time invite bound to prospect, tenant and role; expiry and single use enforced; password set and MFA as policy requires; no token in logs or response except intended delivery.
- AC02: distinct named viewer accounts, least privilege; test expiry, reuse, lockout, revocation, sign-out and session invalidation.
- AC03: existing synthetic Mailpit flow remains local; hosted invitation uses approved identity-only channel (or operator sends short-lived link securely), never publicly expose Mailpit or relax local synthetic email validator.

### DEMO-004 — Client-facing workspace (D0)
As a Nidhi director, I want a clear demo dashboard and navigation so I can understand the product without technical distractions.
- AC01: land on `/nidhi/app`; branded header includes persistent “Client Demo • Synthetic data • No real transactions”; accessible desktop/mobile and supported locales.
- AC02: viewer can read authorized sample modules; developer/legacy engineering routes, staff/role changes, approval execution, configuration writes, reset and provisioning are denied server-side.
- AC03: unavailable workflows show honest “Not included in this preview” or are hidden; no dead-end action buttons or fake success; reports and printable exports clearly marked DEMO / NOT FOR FINANCIAL USE.

### DEMO-005 — Synthetic dataset (D0)
As a sales demonstrator, I want plausible and reconciled sample data so the customer sees a meaningful business workflow.
- AC01: deterministic fictional company, offices, staff, member/share/deposit/loan records and journal evidence; no actual IDs, PAN/Aadhaar, account numbers, emails or third-party customer data. Use valid synthetic format or documented test evidence, never real documents.
- AC02: generate only through approved sandbox services or verified fixture migration preserving accounting invariants; ledger debits/credits, deposits, shares, loans and cash reconcile; record seed version and as-of date.
- AC03: seed/reset operator-only, isolated to one demo, never exposed to viewer; verify tenant/database identity before reset; backup/snapshot and audit; no destructive action on production systems.

### DEMO-006 — Viewer authorization (D0)
As a security owner, I want prospect access limited to read-only capabilities so clients cannot alter financial or platform state.
- AC01: introduce/map a dedicated least-privilege demo viewer role; don't reuse `superadmin` or platform Developer. Verify direct API/Server Action denial even if UI is bypassed.
- AC02: other tenant/branch and guessed record IDs denied; exports respect scope and watermark. Prevent access to raw KYC, staff credentials, internal secrets and engineering diagnostics.
- AC03: all mutation attempts fail without side effects (including query endpoints implemented as POST, distinguish safe quote/read from real mutation by capability); record security audit without sensitive data.

### DEMO-007 — Simulated transactions (D1, optional)
As a client evaluating daily operations, I want to try selected financial workflows using fictional data so I can assess usability safely.
- AC01: opt-in per demo, separate scoped maker/checker/teller accounts; no self approval or live providers. Allowlist only verified sandbox commands and limit sample amounts/rates.
- AC02: run named browser journeys for membership, share allotment, FD/RD, loan and collection, receipt, teller close; each financial event independently reconciles with ledger, duplicate replay produces one effect; unsupported stages disabled.
- AC03: strict egress denial and mock provider confirmations; all records tagged synthetic via workspace context; no real bank export usable as payment instruction, real KYC or statutory submission.
- AC04: reset only by operator with explicit confirmation, tenant validation and audit; one client's changes cannot affect another.

### DEMO-008 — Operations and revocation (D0)
As the demo operator, I want visibility and a kill switch so I can support or revoke a prospect safely.
- AC01: record access grant, expiry, revocation and environment release identity. Proposed access window seven days, configurable by approved operator; expiry invalidates active sessions.
- AC02: private health checks, error/rate monitoring, audit logs without PII/tokens, backups and restoration verified. Alert and suspend on isolation or live-integration failure.
- AC03: rollback to approved artifact/config or disable ingress and revoke sessions; preserve incident evidence; no fallback to unsafe dev server.

## Proposed client view

Existing shell routes: Dashboard, Members, Shares, Deposits, Lending, Collections, Teller, Accounting, Approvals, Compliance, Staff, Company, Profile. For read-only preview, expose authorized read views of relevant business areas; hide staff/authority administration, profile security changes other than own account as appropriate, approval actions, destructive controls, live integration actions and unsupported workflows. Provide read-only branch selection if approved. This is a prospect-facing view of the staff product, not the optional member mobile portal.

## Success and sign-off

All D0 tests must pass on exact artifact and actual HTTPS host before sending access. D1 requires separate signed approval and tests. Owner signs supported module list and expiry; developer reviews deployment and isolation; QA signs browser, authorization and financial non-execution evidence. Zero unresolved critical/high release-blocking defects. No customer promises for deferred PRD stories.
