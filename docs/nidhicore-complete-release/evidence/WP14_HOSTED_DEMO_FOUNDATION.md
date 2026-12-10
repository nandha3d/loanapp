# WP14 Evidence — Hosted Demo Foundation

**Branch:** `integration/nidhi-v4-customer-product`  
**Work Package:** WP14 (`US-SEC-001`, `US-SEC-002`, `US-SEC-003`, `US-SEC-006`, `US-AUD-001`, `US-AUD-002`, `US-PLT-001`, `US-PLT-005`, `US-PLT-006`)  
**Rule Added:** `NIDHI-32` in [`ENGINEERING_REFERENCE.md`](../../../ENGINEERING_REFERENCE.md)

## Implemented Deliverables

1. **Hosted Demo Profile & Fail-Closed Guards** (`lib/nidhi/edition.ts`, `lib/nidhi/authority.ts`, `lib/nidhi/authRecovery.ts`, `lib/nidhi/customerAdmin.ts`, `lib/nidhi/staffAdmin.ts`, `lib/nidhi/activation.ts`, `lib/accounting/nidhiLedger.ts`, `proxy.ts`, `app/api/health/route.ts`):
   - Added `getNidhiHostedProfile(env)` supporting `NIDHI_CUSTOMER_PROFILE=hosted_demo` with strict HTTPS origin validation (`NIDHI_DEMO_ORIGIN` / `NEXTAUTH_URL`), isolated database schema naming (`^/nidhi_sandbox_[a-z0-9_]+$`), explicit demo mode (`interactive` | `read_only`), and optional `NIDHI_HEALTH_TOKEN`.
   - Preserved `getNidhiEdition` loopback/localhost rules and `local_demo` profile behavior without change (`STABLE-1`).
   - Kept `productionExecutionDisabled: true` enforced at runtime across customer and core Nidhi adapters.
   - Replaced raw `NODE_ENV === 'production'` checks in hosted-sandbox-compatible paths with `isNidhiSandboxRuntimeAllowed()` and `isNidhiSandboxLedgerWriteAllowed()`, while keeping engineering workbench routes and `sandboxCode` disabled under `hosted_demo` and `local_demo`.
   - Added private healthcheck allowlist in `proxy.ts` (`NIDHI_HEALTH_PATH = '/api/health'`) permitting loopback checks without `x-forwarded-for` or matching `x-nidhi-health-token`.

2. **Read-Only `nidhi_demo_viewer` RBAC & Expiry Revocation** (`lib/nidhi/demoGuards.ts`, `lib/nidhi/authority.ts`, `lib/auth.ts`, `lib/nidhi/webPolicyActor.ts`, `lib/nidhi/customerWorkspace.ts`, `lib/nidhi/customerNavigation.ts`, `app/nidhi/app/{staff,company}/page.tsx`, all 11 `app/api/nidhi/customer/*/route.ts`):
   - Extracted pure guard module `lib/nidhi/demoGuards.ts` (`NIDHI_SAFE_READ_POST_ACTIONS`, `isNidhiDemoMutationPermitted`, `formatCsvRows`, `withNidhiDemoCsvWatermark`) for unit verification (`TEST-2`).
   - Added `nidhi_demo_viewer:<tenantId>:<userId>` and `nidhi_demo_access_expiry:<userId>` enforcement in `lib/nidhi/authority.ts`, NextAuth `authorize`/`jwt`/`session` callbacks (`lib/auth.ts`), and `getNidhiWebStaffContext` (`lib/nidhi/webPolicyActor.ts`).
   - Blocked maker/checker/teller resolution and all mutating actions across all 11 customer API route handlers via `assertNidhiCustomerMutationAllowed`, writing sanitized `nidhi_demo_mutation_denied` `AuditLog` entries and returning `403 NIDHI_DEMO_READ_ONLY`, plus denying `GET` on `/nidhi/app/staff` and `/nidhi/app/company` for non-admin/viewer users.

3. **Hosted Demo UI Banner, Print/CSV Watermarks & Localization** (`app/nidhi/app/CustomerWorkspaceFrame.tsx`, `app/nidhi/app/customer.css`, `app/nidhi/login/page.tsx`, `components/nidhi/ui/ReceiptTemplate.tsx`, `lib/nidhi/customerReports.ts`, `i18n/{en,ta,hi,te,kn,ml}.ts`):
   - Added localized `nidhi.hostedDemoBanner`, `nidhi.demoWatermark`, `nidhi.demoReadOnlyNotice`, and `roles.nidhi_demo_viewer` across all 6 languages using theme CSS tokens (`STABLE-5`, V4.2 design preservation).
   - Added visible and print-safe `DEMO / NOT FOR FINANCIAL USE` banner/watermark on customer receipts and prepended CSV export watermarks while preserving formula-injection escaping.

4. **Metadata-Only Egress Suppression** (`lib/nidhi/demoEgressSink.ts`, `lib/notify/events.ts`, `lib/nidhi/authRecovery.ts`):
   - Added `lib/nidhi/demoEgressSink.ts` so outbound notifications/emails/webhooks are suppressed in `NIDHI_CORE` and `hosted_demo` with metadata-only audit logging.

5. **Synthetic Seed, `--reset`, 7-Day Invite CLI & Container Packaging** (`scripts/seed-nidhi-hosted-demo.ts`, `scripts/invite-nidhi-hosted-demo.ts`, `Dockerfile`, `docker-compose.hosted-demo.yml`, `deploy/Caddyfile.hosted-demo`, `.dockerignore`, `.gitignore`, `package.json`):
   - Added idempotent canonical synthetic seed CLI and `--reset --confirm-tenant=<id>` (using `TRUNCATE TABLE` under `SET FOREIGN_KEY_CHECKS=0` so MySQL ledger immutability triggers remain intact across clean demo resets).
   - Added `nidhi:invite-hosted-demo` CLI generating single-use 7-day time-boxed invite URLs + 7-day access expiry (`--viewer=1` supported) without storing secrets in repository files or audit logs.
   - Added multi-stage `Dockerfile`, internal-network `docker-compose.hosted-demo.yml`, Caddy TLS proxy config (`deploy/Caddyfile.hosted-demo`), and `.dockerignore`.

6. **Automated Unit Tests** (`tests/nidhiHostedDemo.test.ts`, `package.json`):
   - Wired 5 WP14 unit tests into `npm run test:nidhi-gates` covering `DEMO-001`, `DEMO-004`, `DEMO-006`, `DEMO-007`, proxy private health check, and CSV watermark/formula escaping.

## Verification Evidence (Observed After Final Code Edit)

- `npx.cmd prisma validate`: **PASS** (exit 0)
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm.cmd run i18n:check`: **PASS** (`web:en` baseline `3520` keys complete across `ta`, `hi`, `te`, `kn`, `ml`; `1703` mobile blocks complete)
- `npm.cmd run test:calc`: **PASS** (`185/185`, failed `0`)
- `npm.cmd run test:nidhi-gates`: **PASS** (`22/22` — `17` existing Gate A/E/F/H + `5` WP14 `nidhiHostedDemo.test.ts` cases)
- `npm.cmd run test:ci`: **PASS** (all CI scripts green, including `test:accounting-scope` `6/6`, `6/6`, `6/6` and `test:nidhi-gates` `22/22`)
- `npm.cmd run test:ci:nidhi` (`tests/e2e-business/nidhiLedger.test.ts` against freshly migrated MariaDB `127.0.0.1:3307` `nidhi_sandbox_wp14_ledger`, 21 SQL migrations, 0 drift): **PASS** (`20/20`)
- `npm.cmd run test:ci:nidhi-dev2` (`tests/e2e-business/nidhiDeveloper2.test.ts` against `nidhi_sandbox_wp14_dev2`): **PASS** (`1/1`)
- `npm.cmd run test:ci:nidhi-browser` (`tests/e2e-business/nidhiBrowserApi.test.ts` against freshly recreated `nidhi_sandbox_wp14_browser`): **PASS** (`1/1`)
- Seed / `--reset` / Invite CLI verification against migrated MariaDB `127.0.0.1:3307` (`nidhi_sandbox_wp14_seed`):
  - `nidhi:seed-hosted-demo -- --reset --confirm-tenant=nidhi_hosted_demo`: `ledgerBalanced: true`, `totalDebit: "152800.00"`, `totalCredit: "152800.00"`, `journalLineCount: 14`.
  - Second idempotent run of `nidhi:seed-hosted-demo`: identical `totalDebit: "152800.00"`, `totalCredit: "152800.00"`, `journalLineCount: 14`.
  - `nidhi:invite-hosted-demo -- --username=demo_viewer --days=7 --viewer=1`: exited `0`, issued 7-day invite URL and viewer access expiry cleanly to stdout.
- Local `npm.cmd run build` check: failed in sandbox (`TurbopackInternalError` Windows junction `Access is denied`) and failed outside sandbox due to pre-existing `next/font/google` outbound HTTPS fetches (`https://fonts.googleapis.com` for `Inter`, `Outfit`, `Plus Jakarta Sans` in `app/layout.tsx`, `app/(marketing)/layout.tsx`, `components/zolofunds/ZoloFundsShell.tsx`). Production container build (`docker compose -f docker-compose.hosted-demo.yml build`) and live TLS smoke tests remain scheduled for Hostinger VPS deployment in WP24 (`STABLE-1` preserved shared font imports untouched).

## Residual Scope / Carried Forward

- `AC-PLT-001-01` verified in automated tests and seed/invite CLI (`Pass`).
- `AC-PLT-001-02` (live Hostinger VPS deployment, Docker image build, TLS certificate validation, and rollback drill) remains `Partial` until **WP24**.
- `US-SEC-001` (hosted role-assignment approval workflow), `US-SEC-002` (mandatory MFA enforcement + login throttling E2E), `US-SEC-003` (comprehensive cross-branch guessed-ID negative E2E across all endpoints + CSV filter parity in **WP21**), `US-SEC-006` (pending-task reassignment workflow + live session revocation E2E), `US-AUD-001` (explicit `correlationId` + audit explorer UI), `US-AUD-002` (periodic access-review campaign/certification report), `US-PLT-005` (automated RPO/RTO backup/restore drill), and `US-PLT-006` (telemetry/mismatch alerting) remain tracked across **WP16**, **WP21**, **WP22**, and **WP24**.

## WP25 status

The side-by-side VPS path uses the ops service, a pinned Nidhi database bootstrap, read-only by default and an authenticated health probe. Local HTTPS accepted a single-use named staff invitation and denied authenticated staff profile mutation in read-only mode. Mandatory privileged MFA, full staff mutation coverage, public TLS, rollback and owner authorization remain open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
