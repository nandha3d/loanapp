# 01 — Dedicated NidhiCore edition and branch isolation

**Depends on:** 00. **Output:** isolated product shell with safe retained microlending foundation; production money disabled.

## Observed branch facts

The `nidhi-care` tree contains 3,376 paths. Despite the reported separation, legacy chit, auto, gold and other routes/models remain in the tree. `lib/appConfig.ts` still defines all six AppTypes; `lib/moduleGate.ts` delegates to active branch modules; `lib/moduleCapabilities.ts` still exposes legacy module-specific settings. This does not establish that legacy routes are reachable: verify at runtime. `prisma/schema.prisma` uses MySQL and still has ChitGroup, Vehicle, GoldLoanCollateral, etc. No dedicated Nidhi domain models found. `SESSION_MEMORY.md` records a separate existing Play read-only staff build, which must not be silently repurposed.

## Steps

1. Fetch latest branch and record actual HEAD commit (`git rev-parse HEAD`), tree SHA, working status. Read normative files. Run baseline test suite on a clean sandbox. Inventory every web route, server action, `/api/v1`, public endpoint, webhook, cron, report, mobile route, deep link, service worker, navigation entry, module grant and seed referencing `AppType`/`ModuleKey`. Inspect `types/modules`, `lib/appConfig.ts`, `lib/moduleGate.ts`, `lib/moduleCapabilities.ts`, `lib/branch.ts`, `lib/access.ts`, `lib/auth.ts`, `proxy.ts`, mobile router, feature registry and Play policy generator. Produce `docs/nidhicore/evidence/route_inventory.csv` with owner, capability, allowed/denied, guard, test.
2. Implement server-owned deployment profile (proposed `lib/nidhi/edition.ts`) with explicit `NIDHI_CORE` and environment binding. Read deployment identity from trusted configuration; reject missing/mismatched configuration on Nidhi boot. Do not expose it as a freely editable tenant setting. Keep `microlending` as internal compatibility appType. In dedicated deployment allowed workspace is exactly that partition; member, deposits, loans, shares, collections etc. are capability keys, not extra appTypes. Define explicit allowlist with off-by-default new financial write flags; unknown capability is denied.
3. Enforce edition at module resolution, API context, direct server actions, service layer, cron, webhooks, imports, export and mobile auth capability response. A branch admin must not enable a prohibited appType. Deny old chit/auto/product finance and independent legacy gold/property workspace entry points, even when stale sessions, forged headers, direct URLs or seeded permissions request them. Gold/property domain services remain reusable through new approved Nidhi flows. Block unsecured legacy creation/funding at service level, not just navigation. Disable legacy product-specific billing/affiliate/borrower self-service/NACH paths unless explicitly reviewed. Never silently fall back to default microlending for an invalid edition or scope.
4. Rebrand visible workspace, product metadata, login, notifications, exports, receipts, favicon and mobile app label to NidhiCore Finance using central config. Legal company name on contracts and deposit receipts comes from verified client profile. Preserve provider/auth design where safe; create isolated Firebase project/clients/credentials for dedicated deployment, no accidental live ZoloFund sign-in. Do not mutate the existing Play release policy or reuse its demo tenant/accounts.
5. Keep all unrelated schema/migrations and code initially; classify dormant vs shared vs removable. Remove unreachable code only through a separate reviewed cleanup with dependency and migration safety evidence. Do not drop historical tables or rewrite applied migrations. If the branch contains real old module records, quarantine access; migrate only signed target records later.
6. Add branch bootstrap for exactly the client legal entity and three approved branches, role assignments, first admin invitation, company profile and synthetic demo seed. Validate branch permission, active branch and staff role for every financial operation. Company-wide read dashboards require explicit permission and aggregate only accessible branches; company-wide compliance jobs run as dedicated service principal, never as arbitrary admin.

## Acceptance tests

- Allowed login, scoped customer listing and retained loan read workflows continue; no regression in calc suite.
- Direct requests for each retired module return documented 403/404, no side effects, no metadata leakage; test stale token, direct web action, mobile deep link, cron and API.
- Invalid edition, stale module claim, cross-tenant or cross-branch IDs fail closed. All Branches cannot widen scope; no cross-company customer or ledger read.
- Nidhi menu and capability response match; screenshot desktop, 320px mobile web and Flutter. No ZoloFund public borrowing app branding or claim of banking services.
- Existing deployed original product remains unchanged; no branch merge or shared credentials.

## Gate

Route inventory complete and deny tests pass. Real-money flags remain false. Record appType compatibility decision and edition gates in engineering reference; retain evidence of baseline and after-change tests.
