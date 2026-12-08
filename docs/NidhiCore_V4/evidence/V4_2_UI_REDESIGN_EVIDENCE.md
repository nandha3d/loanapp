# NidhiCore Finance V4.2 — Customer UI/UX Redesign Evidence

**Date:** 8 December 2026  
**Base Integration:** `integration/nidhi-v4-customer-product` (`ce178a05`)  
**PR #32 Corrective Branch:** `fix/nidhi-v4-final-customer-readiness` (`283dded7`) — CI `play-checks` (`48050207884`) & `verify / play-checks` (`48050207966`) passed.  
**Acceptance Branch:** `feature/nidhi-ui-acceptance` (built sequentially through Waves 1 → 5).

## Branch Sequence & Commits
1. **Wave 0 (`fix/nidhi-v4-final-customer-readiness` — `283dded7`)**: Fixed PR #32 CI failures (bound teller day-close/variance/reopen to `teller` evidence, added `disabled={!ready}` hydration guard on `depositDecisionKind` and teller decision selects, added `127.0.0.1` dev origins).
2. **Wave 1 (`feature/nidhi-ui-global-foundation` — `5b00fcb1`)**: Enhanced `WorkspaceShell`, `CustomerWorkspaceFrame`, `app/nidhi/app/customer.css`, and added 13 reusable UI primitives under `components/nidhi/ui/` (`PageHeader`, `MetricStrip`, `StatusBadge`, `EmptyState`, `InlineNotice`, `SectionTabs`, `FilterBar`, `DataTable`, `Drawer`, `ConfirmDialog`, `EntityPicker`, `EvidencePicker`, `TransactionWizard`, `TransactionSummary`, `DetailLayout`, `TimelineList`, `ReceiptTemplate`) + 6-locale UI dictionary keys (`3,516` web baseline keys).
3. **Wave 2A (`feature/nidhi-ui-auth-dashboard-admin` — `906fc6ef`)**: Upgraded `/nidhi/login` & `/nidhi/reset-password` with shared `PasswordInput`, upgraded `lib/nidhi/customerDashboard.ts` & `/nidhi/app` with server-computed INR financial metrics (deposit liability, loan outstanding, teller cash, pending approvals, activity feed), and redesigned `/nidhi/app/company`, `/nidhi/app/staff`, `/nidhi/app/profile` into tabbed list-first workspaces with drawers & confirmation dialogs.
4. **Wave 2B (`feature/nidhi-ui-members-shares` — `5d90c246`)**: Redesigned `/nidhi/app/members` and `/nidhi/app/shares` into list-first tabbed workspaces with member detail drawer, certificate print layout (`ReceiptTemplate`), and removed synthetic form defaults.
5. **Wave 3A (`feature/nidhi-ui-deposits-finance` — `045d881e`)**: Redesigned `/nidhi/app/deposits` and `/nidhi/app/accounting` into tabbed workspaces preserving PR #32 `CustomerDepositProducts`, `CustomerAccrualCorrections`, `CustomerBankStatements`, and `CustomerLedgerControls`.
6. **Wave 3B (`feature/nidhi-ui-lending-collections-teller` — `4478901c`)**: Redesigned `/nidhi/app/lending`, `/nidhi/app/collections`, and `/nidhi/app/teller` into tabbed workspaces with quote/collection drawers and printable receipt template.
7. **Wave 4 (`feature/nidhi-ui-governance-reports` — `2ba49fb3`)**: Redesigned `/nidhi/app/approvals` and `/nidhi/app/compliance` into tabbed workspaces with metric strips, filter bars, and status badges.
8. **Wave 5 (`feature/nidhi-ui-acceptance`)**: Fixed single-`<h1>` accessibility (`PageHeader` `as="h2"` inside module clients), added hydration guards to `SectionTabs` and `CustomerStaffClient` drawer triggers, updated `nidhiBrowserApi.test.ts` tab/drawer selectors, and ran full verification.

## Verification Summary
- `npx tsc --noEmit`: passed (0 errors).
- `npm run i18n:check`: passed (`3,516` `en` web keys complete across `en, ta, hi, te, kn, ml`).
- `npm run test:ci`: passed (`185/185` calc tests, `6/6` Nidhi journal, `17/17` Nidhi gates, security, money-core, routing-core).
- `npm run test:e2e-nidhi-browser` (against freshly migrated loopback MySQL `nidhi_sandbox_browser_e2e`, all 21 Nidhi SQL migrations): passed (`1/1`), verifying all 13 customer routes across `1920/1440/1280/1024/820/768/390/320`px with zero horizontal overflow, all 6 locales, and 55 captured screenshots.

## Remaining Gates (Preserved)
- No branch merged without owner authorization.
- Production financial execution remains strictly disabled (`productionExecutionDisabled: true`); local synthetic demo and engineering `/nidhi` sandbox remain separate.
