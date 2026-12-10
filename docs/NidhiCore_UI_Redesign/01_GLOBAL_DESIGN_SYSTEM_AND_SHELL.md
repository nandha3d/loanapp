# Global UI — design system, layout and reusable components

## Audit and architectural rule
Current screenshots show consistent purple accents and dark sidebar, but many pages use equal-weight white cards, long two-column forms, empty panels and table/action clutter. Keep the existing LoanApp brand/theme system. Do not build a parallel Nidhi-only design system. Inspect `app/globals.css`, theme presets, `WorkspaceShell`, `WorkspaceFrames`, `Sidebar`, `Topbar`, existing button/form/table classes, icon library and mobile behavior. Promote reusable `workspace-*` styles from `app/nidhi/app/customer.css` into shared component styles only when semantically reusable. Namespace Nidhi business-specific compositions; no global selector that accidentally changes legacy microlending. Maintain existing theme presets and preferences. Refactor in small, tested commits.

## Design tokens and visual hierarchy
Use existing semantic tokens or extend the shared theme centrally after auditing actual token names. Define semantic aliases for canvas, surface, elevated surface, text, secondary text, border, primary, hover, focus, danger, warning, success, info and disabled. No raw hex colors inside page components, no page-specific CSS gradients or invented theme. Proposed sizing baseline (map to existing tokens): 4px spacing unit; 8/12/16/24/32 spacing; 14px body and controls (16px input on mobile), 12px supporting text, 24–28px page title, 18–20px section titles, 24–28px metric numbers. Use the existing font stack, tabular figures, consistent line heights; no unusually tiny tables. Use one subtle elevation on overlays only; default tables/sections use border and spacing rather than shadows on every box. Aim for restrained enterprise visual density, not oversized rounded marketing cards. Support dark/light theme variants and high contrast.

## Shared shell
Desktop: approximately 240–264px expanded sidebar (64–72px collapsed), 56–64px topbar, flexible content with min-width:0, 24–32px gutters at large desktop, 16px tablet, 12–16px mobile. These are proposed dimensions, not hard requirements where existing shell tokens differ. Use 12-column flexible layout: metrics 3 or 4 across only when readable; data grids full-width; master/detail 8:4 when appropriate. Forms capped to readable width inside transaction pages/drawers, not stretching empty half-page. Main content may expand for registers. Sidebar fills viewport with independently scrollable nav, footer anchored, active route and group expanded, keyboard focus visible. Ensure Company and Profile discoverable at 768px height; no clipped active selection behind collapse footer. Verify screenshot sidebar truncation in actual browser; full-page captures can make fixed sidebar appear shorter than long content. Use shared mobile drawer, focus trap/restore, Escape, accessible names, no duplicated bottom nav unless existing UX calls for it.

Topbar: breadcrumb + active company/branch switcher (only authorized branches), business date indicator, user/role avatar/menu, language/theme inside preferences dropdown where appropriate, sign out in profile menu. Avoid consuming primary header space with two permanently expanded settings labels. Status banner for local demo/synthetic data must remain visible; never hide test environment or enable live funds. When branch changes, reset stale selection, close unsaved transaction after confirmation, re-fetch capabilities, filters and data. URL state must not grant permissions.

## Global component contract
Names proposed; reuse equivalent shared components before creating. Implement one of each:

| Component | Contract |
|---|---|
| PageHeader | title, brief purpose, breadcrumbs, scope, one primary action, secondary actions; adapts to mobile |
| SectionNav / Tabs | stable routes or URL-backed tabs, active state, counts where real, preserve filters, keyboard support |
| MetricCard / MetricStrip | label, value, units, as-of, comparison only when data exists, optional drilldown, unavailable != zero |
| DataTable | typed columns, server pagination/sort/search/filter, row identity, loading/empty/error, responsive wrapper, accessible headers, right-aligned amounts, stable row actions |
| FilterBar | search, clear, date/branch/status, applied filter count, mobile filter drawer, shareable query state |
| RecordHeader / DetailLayout | human reference, status, core summary, contextual actions, tabs, event history, evidence and ledger links |
| StatusBadge | translated semantic state mapping; never rely on color alone; differentiate pending approval, paid, reversed, failed, review-only |
| FormField / MoneyField / DateField | label, help, required, errors, accessible input, decimal string, locale display, business date validated server-side |
| EntityPicker | search scoped members/accounts/products/evidence; show names and business references, loading, no raw UUID entry |
| ActionMenu | row-specific authorized actions; destructive confirmation; show unavailable reason where user needs it |
| Modal / Drawer / Wizard | focus management, unsaved changes, step progress, server validation, confirmation, responsive; full page for complex flows |
| TransactionSummary | server-derived quote/amount breakdown, approved terms, effective date, risk/eligibility, evidence, fees/rounding, immutable intent |
| EvidencePicker / DocumentViewer | actual authorized evidence or document upload/selection, progress, masked preview; hash generated on server; no fixture placeholders |
| ReviewPanel / Timeline | maker, checker, exact submitted summary, rule outcomes, reason, policy version, expiry, immutable audit |
| EmptyState / InlineNotice / ErrorState | useful context, primary action only if permitted, retry, distinguish empty/filter/unavailable/forbidden |
| ConfirmDialog / Toast | user-readable action and effect, busy/dedup, durable receipt/status; toast not sole evidence of financial completion |
| ReportToolbar / ReceiptTemplate | date and scope, format, authorized download, generation status, print branding, reference and audit |

Component APIs must be typed, accessible, theme-driven and usable by legacy LoanApp where appropriate. Use story/demo fixture pages or existing component testing infrastructure restricted to development; not production routes. No new UI library unless owner approves evidence of gap. Never import sandbox command UI into customer pages directly. Avoid nested forms, invalid HTML and duplicate button labels. Use stable semantics for tests rather than nth-child.

## UX conventions
List first, then task. One primary action per context. A register is not a form warehouse: show 1–4 meaningful KPIs, toolbar, table and status; complex creation in dedicated route/wizard; quick actions in contextual drawer. Hide irrelevant controls; give read-only users useful records, not repeated empty maker-authority cards. Show record counts, pagination and sort. Empty examples: “No approved deposit products” → authorized product setup link, otherwise explain who can configure; “No receipts yet” → record first collection if entitled. Never insert fake populated records in real UI; use clearly marked seeded demo only. Localize business labels and errors in en/ta/hi/te/kn/ml, including raw enums, policy rule names, button states and screen reader labels. Use INR formatting and DD MMM YYYY display, ISO/date-only API contract, exact decimal math in server. Translate labels not identifiers, use copyable reference in advanced details. Do not make FY or value date ambiguously duplicate.

## Accessibility and responsive acceptance
Test 1920, 1440, 1280, 1024, 768, 390 and 320 CSS px; keyboard only, 200% zoom, long Tamil/Hindi strings, dark/light/theme switches. No document-level horizontal overflow, tables may scroll within labeled region; critical columns prioritized and record detail available on mobile. No clipping footer/nav or forms under sticky controls. Use visible focus, WCAG AA contrast targets, 44px touch targets where feasible, clear labels and live error messages. Tab/route navigation retains context. Screenshot same data/role/viewport before/after. Verify all existing legacy UI routes and theme preferences unchanged unless explicitly authorized shared improvement. Build global component inventory and source mapping before page changes.
