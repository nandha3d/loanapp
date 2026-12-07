# NidhiCore V3 — Browser UAT Evidence

**Test Suite:** `tests/e2e-business/nidhiBrowserApi.test.ts`  
**Browser:** Microsoft Edge (Playwright headless Chromium channel `msedge`)  
**Viewport:** `1280 × 800` (desktop); responsive `320 px` / `390 px` verified in prior Gate A/D visual checks (`docs/NidhiCore_V2/evidence/nidhi-workspace-320.png`)  
**Execution Date:** 2026-12-06

---

## 1. Verified Authenticated Web Journeys

| Route | Actor | Verification | Page Errors |
|---|---|---|---|
| `/nidhi/login` | Maker (`e2e_maker`), Checker (`e2e_checker`), Invited staff | Credentials Auth.js login succeeds (`method="post"`, hydrated submit guard) and redirects to `/nidhi` | 0 |
| `/nidhi` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`, unified `NidhiNav` rendered across all Nidhi modules | 0 |
| `/nidhi/loans` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`; Maker sees `quoteLoan` + `proposeTerms` (no `sanctionLoan`); Checker sees `quoteLoan` + `approveTerms` + `sanctionLoan` + `settleLoan` | 0 |
| `/nidhi/collections` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`; renders Unified Collections workbench and connects to `/api/nidhi/collections` | 0 |
| `/nidhi/teller` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`; localized status column, 10 INR denominations + `previewDayClose` + Checker close/variance/reopen forms | 0 |
| `/nidhi/dividends` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`; renders Dividend workbench with unified navigation | 0 |
| `/nidhi/operations` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200` for both Maker & Checker (queue summary tiles rendered; statutory snapshot restricted to Superadmin Checker) | 0 |
| `/nidhi/policy` | Maker (`e2e_maker`), Checker (`e2e_checker`) | HTTP `200`; policy review & Checker approval workbench | 0 |
| `/nidhi/staff` | Checker (`e2e_checker`), Maker (`e2e_maker`) | HTTP `200` for Superadmin Checker (invite/role/status workflows); HTTP `404` for non-superadmin Maker | 0 |
| `/nidhi/activation` | Checker (`e2e_checker`), Maker (`e2e_maker`) | HTTP `200` for Superadmin Checker (production-disabled banner, readiness checklist, P1 gates, branch/COA provisioning); HTTP `404` for non-superadmin Maker | 0 |
| `/nidhi/forgot-password` & `/nidhi/reset-password` | Invited / recovering staff | HTTP `200`; full invitation acceptance & forgot-password recovery flow verified via UI form followed by live login | 0 |

---

## 2. UI, Design System & Localization Audit

- **Theme Variables & Zero Hardcoded Hex Colors:** Scanned `app/nidhi/**/*.{tsx,css}` for literal hex colors (`#[0-9a-fA-F]{3,8}`) and left-border stripes (`border-left`); **0 occurrences** found. Styles reuse `app/nidhi/workspace.css` (`nidhi-workspace`, `nidhi-hero`, `card`, `nidhi-table`, `nidhi-work-grid`, `nidhi-summary-grid`) and global CSS theme custom properties.
- **Six-Language Localization (`npm.cmd run i18n:check`):**
  - Web: `en` baseline `3065` keys; `ta` (`3065`), `hi` (`3065`), `te` (`3208`), `kn` (`3208`), `ml` (`3208`) — **complete (0 missing keys)**.
  - Mobile: `1703` key blocks across `en, ta, hi, te, kn, ml` — **complete**.
- **Flutter Regression Compatibility:** No Flutter changes were introduced during PR #17–#20 corrections; existing mobile parity and localization checks remain intact.
