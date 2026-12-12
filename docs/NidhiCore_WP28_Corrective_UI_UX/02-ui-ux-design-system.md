# UI/UX design system and navigation

Preserve NidhiCore branding, existing themes and components; this is a proposed interaction redesign, not a pixel-exact replacement. Use existing CSS tokens, accessible contrast (WCAG AA target), avoid introducing a competing UI library. Suggested reference palette for Default theme only: sidebar #191D23, primary #842B85, page #F4F5F8, surface #FFFFFF, text #172536, muted #59697A, border #DDE2EA. Use semantic success/warning/danger colors with text and icon, never color alone. 8px spacing scale, 16–24px card padding, 40–44px minimum touch targets, 14–16px body, 24–28px page headings, 18–20px section headings. Verify other themes and six locales.

## Sidebar / role landing

| Group | Navigation | Visibility |
|---|---|---|
| Daily operations | Dashboard, Members & KYC, Shares & Dividends, Deposits & Maturity, Secured Lending, Collections & Receipts, Teller & Day-End | Scoped role capabilities; viewer read-only |
| Tasks | My Tasks & Approvals (existing `/nidhi/app/approvals`), Exceptions (filtered tab) | Actual request permissions, count of actionable work |
| Finance | Accounting & Tally, Bank Reconciliation (existing finance view), Reports | Accountant / authorized reporting |
| Administration | Company & Branches, Staff & Authority, Product & Scheme Settings (existing product views), Compliance Administration, Governance & Audit | Explicit permission; never grant by menu alone |

Keep current routes and query context; add aliases/deep links only when needed. Existing saved URLs must continue to function. Do not make a parallel app. Group/rename labels through i18n; use route permission metadata to filter links, then enforce server authorization. Branch/date badge always visible. Viewer cannot post, and must see explanations. Company-wide scope requires explicit authority.

## Layout contract

Desktop: sidebar 240–272px expanded / 64px collapsed; app shell header with company, branch, business date, role and demo indicator; content max readable width with responsive grid. Page title and primary CTA in one header; avoid duplicate headings. Standard register with search, status/date/type filters, count, readable references, row action menu and pagination. Horizontal scroll only inside data table if unavoidable. Tabs wrap or become mobile select with accessible current label. Form: main area 2 columns on desktop, 1 column on small screen; summary panel 320–360px desktop, stacked mobile. Review drawer 520–720px width or full-screen on mobile. One scroll owner in drawer, no repeated DOM sections or hidden duplicate content; preserve scroll position and focus on close. Use skeletons, empty states and no raw exception strings.

## Shared components (extend existing)

| Component | Contract |
|---|---|
| `BusinessWorkflowHeader` | Domain reference, member/branch, four distinct state badges, next action and back link. |
| `BusinessRecordPicker` | Search visible names/codes, server-scoped results, hidden internal ID; no manual ID entry. |
| `WorkflowStepRail` | Domain stage sequence; accessible active/completed/blocked states, preserve draft when navigating. |
| `ComplianceCheckPanel` | Human-readable title, observed vs expected, source timestamp, status, fix link; advanced technical codes collapsed. No check on incomplete draft represented as pass. |
| `EvidenceUploader` | Purpose, actual file, upload/scan/verification state, file digest server-only; safely preview/download authorized bytes. |
| `ApprovalSummary` | Immutable revision, maker, changed fields, quote/evidence, outcome, expiry; actual human attestations and remarks. |
| `WorkflowTimeline` | One ordered event list; historical requester/reviewer vs current assignee; legacy unknown explicit. |
| `LinkedRecordDrawer` | Human reference, origin, linked records, advanced details, safe links; no PII in URLs. |
| `StatusBadge` | Check, request, execution and document status separate; labels localized. |
| `NextActionBar` | Primary action only if role/state permits; reason for disabled action; idempotent pending state; never a fake completion. |

## Field and copy rules

Use label + help + validation; required fields depend on product and stage. Business reference generated server-side, staff enter only meaningful external references (bank receipt, legal document no., certificate reference) if necessary. Do not expose technical ID, SHA-256, rule code, internal sourceRef, sequence, or command as mandatory UI input. Do not replace a raw ID field with a required raw ID select. Show advanced audit metadata in expandable read-only section to authorized roles. Technical API failure maps to human error code/message and safe correlation ref. Explain remediation: e.g. “Deposit capacity cannot be verified. Ask compliance team to review the current statutory inputs.” A failed submission retains safe draft and offers retry; stale quotes show refresh and require new review. Currency INR, business date display in local convention, canonical date/time stored correctly; decimals from server.

## Status terminology

| Dimension | Preferred text |
|---|---|
| Check | Passed / Failed / Needs review / Evidence required / Not applicable (only when supported) / Stale |
| Request | Draft / Awaiting review / Returned / Rejected / Authorized / Expired / Cancelled |
| Execution | Not started / Funding pending / Processing / Posted / Failed / Reversed (domain-specific) |
| Evidence | Uploading / Quarantined / Scan passed / Verified / Rejected / Unavailable |

Never use Approved to mean money received; never use scan passed to mean identity verified. Use “Review required” not a misleading zero when facts unavailable. Native select or accessible combobox, field focus errors, screen-reader announcements, keyboard drawer trapping/restore, Escape closes, no overflow at 320,390,1024,1440,1920 px. Six-language labels and error parity (EN/TA/HI/TE/KN/ML); no raw English technical commands as fallback.
