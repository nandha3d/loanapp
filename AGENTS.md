<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Read `ENGINEERING_REFERENCE.md` before changing anything

`ENGINEERING_REFERENCE.md` at the repo root is the **normative** architecture and business-logic
reference for this project. It is binding, not advisory.

- Read **§16.0 "Change discipline"** first. It is the standing rule for this repo: shipped
  behaviour is frozen, new capability is additive and defaults to today's behaviour, the four
  scoping axes never widen, nothing is hardcoded, every string ships in all six locales,
  every calculation is done on the server and the clients only render API values (STABLE-8), and
  `npm run test:calc` is green before and after. Existing logic changes **only** for a
  demonstrated defect — never to tidy or modernise.
- Read §0–§5 (precedence, stack, structure, request lifecycle, the four scoping axes) before any change.
- Read §10 in full before any change that touches money, schedules, penalties, float or accounting.
- Its rules are numbered (`SCOPE-3`, `MONEY-10`, `X-6`, …). Cite the id when rejecting or justifying a change.
- §17 "Forbidden patterns" lists what has already shipped a bug here. Do not reintroduce them.
- If a change makes a rule false, update `ENGINEERING_REFERENCE.md` in the same commit (rule DOC-1).
- Where any other document (`docs/**`, `.planning/**`, older specs) disagrees with it, it wins.

# Strict UI/UX Design Rule (No Default AI Styling, Template-First & Zero Inline Styles)

- **BANNED "AI default" UI patterns — NEVER use any of these**:
  - **NEVER use thick left-side accent borders / left-side shade bars on rounded cards or callout boxes** (e.g., `border-left: 3px/4px/5px solid ...`, crescent left-edge stripes on cards/banners/alerts).
  - **NEVER clip popovers, dropdowns, or `(i)` help tooltips inside scrollable/overflow containers** (`overflow: hidden` / `overflow-x: auto`). Always render floating tooltips and popovers using `createPortal(..., document.body)` with `position: fixed` anchored via `getBoundingClientRect()` and viewport edge clamping.
  - **NEVER ship generic stacked white boxes**, monotonous grey borders, unstyled vertical `form-control` walls, raw developer JSON textareas for end-users, or cookie-cutter boilerplate cards.
- **MANDATORY Zero-Hardcoding & Zero-Inline-Styling Rules (`UI-3`, `UI-4`, `STABLE-4`)**:
  - **NEVER hardcode values anywhere**: Never hardcode hex/rgb/rgba colors, pixel/rem layout literals in TSX, non-localized user-facing strings (`STABLE-5`, all 6 locales `en,ta,hi,te,kn,ml`), route literals (`X-9`), or client-side calculations (`STABLE-8`).
  - **NEVER hardcode fake metadata or fallback operational defaults**: Never fabricate HTTP statuses (`200`), MIME types (`'application/pdf'`), languages (`'en'`), page counts, empty/null-wiped review fields, calendar dates/days (`'2027-03-31'`, `-30`), default owner/tenant names (`'NidhiCore Sandbox'`), reviewer IDs (`'FINANCE-REVIEWER'`), or reference strings (`'RULE14-RESERVE-SCHEDULE'`) in UI components or server adapters. Always forward real DB/API fields, compute derived dates via pure `lib/` helpers (e.g., `deriveLastWeekdayOfMonth`, `deriveDefaultFiscalPeriodEnd`), show `null`/unavailable when absent, and block submission with a clear localized notice when required real inputs are missing.
  - **NEVER use inline styling (`style={{ ... }}`)** in UI pages or components. The sole permitted exception is binding dynamic CSS custom properties (`--primary`, `--primary-dark`, `--primary-light`, `--primary-tint`, `--primary-border`, `--primary-glow`, `--accent`) at the single theme-root wrapper (`CustomerWorkspaceFrame` / `ModuleThemeSync`). Every layout, spacing, font-size, alignment, border, shadow, wave, and tone rule MUST live in global semantic CSS classes (`app/globals.css`, `app/nidhi/app/customer.css`) consuming CSS variables.
  - **ALWAYS** style components using the active tenant/module CSS custom properties (`var(--primary)`, `var(--primary-dark)`, `var(--primary-light)`, `var(--primary-tint)`, `var(--primary-border)`, `var(--primary-glow)`, `var(--surface)`, `var(--bg)`, `var(--text)`, `var(--text-secondary)`, `var(--border)`, `var(--success)`, `var(--success-bg)`, `var(--warning)`, `var(--warning-bg)`, `var(--danger)`, `var(--danger-bg)`, `var(--info)`, `var(--info-bg)`).
- **MANDATORY Multi-Variant Global Template System (`UI-5`, `UI-6`)**:
  - **NEVER write bespoke one-off markup in pages**: Whenever a UI element (hero/header, KPI card, panel card, queue list, timeline, status badge, action pill, illustration, table) is needed, create or call a named global template from `components/nidhi/ui/`.
  - **NEVER create only a single template per primitive**: Every UI primitive MUST provide **multiple template variants (`variant`)**, **adjustable size presets (`size`: `'sm' | 'md' | 'lg'`)**, and **semantic tones (`tone`: `'primary' | 'info' | 'success' | 'warning' | 'danger' | 'neutral'`)** so each page picks the most suitable template & size (`PageHeader`, `MetricStrip`, `PanelCard`, `QueueList`, `TimelineList`, `StatusBadge`, `ActionLink`/`ActionButton`, `DashboardIllustration`).
  - **Similar pages MUST share the same global design system**: Dashboard, module workbenches, and detail/report pages compose the shared templates so spacing, depth, typography, and theme adaptation stay uniform across the entire application.
- **MANDATORY Modal-First Create & Edit Standard (`UI-7`)**:
  - **Every table/catalogue in setup wizards and operational workbenches MUST use centered `<ModalDialog>` popups for Create/Add and per-row Edit/Revise actions** — never stack always-open forms above/below tables and never nest multi-step sub-wizards inside a parent wizard modal.
  - **Every table row where mutation or revision is permitted MUST expose a visible action button** (`Edit` for `DRAFT`/`RETURNED`, `Revise` / `New Revision` for `APPROVED`/`ACTIVE`, `Approve`/`Return` for eligible Checkers).
  - **ALWAYS resolve human-readable names** (e.g., branch name & code, staff username) instead of rendering raw database IDs/CUIDs in tables or authority lists.
  - **Nested `<ModalDialog>` support**: Closing the top dialog via `Escape` must only dismiss that dialog without closing its parent wizard.
- **Visual hierarchy & polish are mandatory**: use intentional depth (layered shadows, subtle ambient glows, soft wave accents, uniform crisp borders, tinted header surfaces, spacious accessible fonts, minimal clicks, and plain-language `(i)` guidance for non-technical users).

# Persistent Project Session Memory (`SESSION_MEMORY.md`)

- **MANDATORY on every session start & prompt**: Read `SESSION_MEMORY.md` at the repo root alongside `ENGINEERING_REFERENCE.md` before making changes so architectural choices, auth setup, UI/theme bans, and user preferences are never forgotten.
- **MANDATORY after completing every user request**: Summarize the request, key decisions, modified files, and any pending manual steps concisely at the bottom of `SESSION_MEMORY.md` under `## Session History` so future AI sessions always have up-to-date context.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
