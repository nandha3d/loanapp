# 13 — NidhiCore web/mobile design system and feature parity

**Depends on:** 01; apply throughout 04–12. **Output:** coherent existing-theme product, complete authorized workflow parity.

## Non-negotiable design rules

Follow AGENTS.md and engineering reference STABLE-5/7/8 and UI-2. Existing global theme, design tokens, shared UI shell, button/table/dialog/form/tooltip/notification components; no new framework or standalone AI-style design. Use `app/globals.css` custom properties, approved module palette, existing `*-hero`, `*-card` patterns and Flutter theme-aware tokens. No hardcoded colors or UI copy, no generic stacked white cards, thick left-side accent stripes, raw JSON textareas, or clipped floating elements. Reuse portal/fixed popover behavior for web tooltips. Six locales `en,ta,hi,te,kn,ml` in web `i18n/` and Flutter `mobile/lib/core/l10n/app_strings.dart`; format INR and dates correctly. All calculated amounts/metrics are server returned; never derive financial totals locally.

## Implementation sequence

1. Inventory existing desktop and Flutter components/screens. Define a shared design component mapping (button, status, input, selector, date picker, form layout, list/table, modal, confirm, pagination, empty/loading/error, money formatter, receipt preview). Prefer adapting shared templates rather than new components. Keep existing approved color scheme; only change brand/logo via central config. Theme dark/light and responsive layouts must work at 320px and 1.6 text scale.
2. Nidhi menu driven by server capabilities: Dashboard; Members & KYC; Shares; Fixed Deposits; Recurring Deposits; Secured Loans (gold/property/FD/security); Collections; Field Operations; Interest Payouts; Accounting; Compliance; Reports; Masters; Administration. Role-specific navigation from permissions, not independent hardcoded list. Field agent home shows assigned routes, authorized dues, pending sync, receipt/cash status. No visible legacy chit/auto/product workspace. Customer-facing channel not assumed in scope.
3. Member profile as main interaction: CIF/name/contact masked, membership/KYC status, shares, FD/RD/loan accounts, approved due amounts, history. Quick action opens existing shared form/modal and calls same APIs. Separate balance types and status, don't label deposit liability as outstanding loan. Product creation shows signed rules and computed preview. Compliance blocks explain localized reason and next action without exposing sensitive data. Approvals show immutable intent, maker, status, exception and changed-since-preview handling.
4. Unified collection: search member, display eligible accounts from API, select and enter payment amounts, request server quote, payment mode and confirmation, receipt status. Avoid calculating total in Flutter or web; quote updates server values. Pending/offline state conspicuous; no false receipt. Payout center shows batch summary/exception, separate approvals and reconciliation; restricted bank files on finance role only. Reports use same API filters and DTOs, masked exports; no duplicate front-end reporting formulas.
5. Maintain `docs/nidhicore/evidence/parity_matrix.csv`: feature ID, role, branch, web route, Flutter screen, shared service/API, request/response contract, tests, web result, mobile result, allowed restriction reason. Every operational action has both surfaces where authorized; intentional finance-only workstation/security restriction documented and accepted, not silently missing. Existing Play release is read-only separate profile; dedicated Nidhi private/staff mobile build uses explicit config and no bypass. Do not expose financial transactions to existing public Play viewer without fresh review.
6. Test browser desktop/tablet/mobile, keyboard navigation, accessible names/focus/contrast, dark mode, long Tamil/other translated strings, 1.6 scale, RTL not required by current locale list; Flutter emulator and real device, slow network/offline, session expiry, error/empty states. Verify no legacy routes or direct permission bypass. Screenshot each role and locale sample, compare same tenant/appType/branch data and exact displayed values to API. Check `npm run i18n:check`, `npm run test:mobile-parity-api`, `npm run test:ui-assets` and Flutter analyze/test.

## Acceptance criteria

- No new non-localized visible copy or hardcoded theme colors; reused components documented. Existing UI behavior unaffected outside edition.
- Same account/balance/status/receipt values returned on web and Flutter; no client financial arithmetic. Authorized feature matrix complete or explicitly approved restriction with reason and alternative workflow.
- No hidden module access even via direct URL or deep link. Forms handle loading/errors and approvals without duplicated submit; mobile offline sync is transparent and recoverable.

## Gate

UX review and role-based parity evidence signed by product owner, client operations and QA. Record screenshots and actual test results; no UI-only claims of full parity.
