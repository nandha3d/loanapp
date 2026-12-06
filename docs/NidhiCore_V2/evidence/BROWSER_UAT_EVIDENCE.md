# NidhiCore V3 — Browser UAT Evidence

**Test Suite:** `tests/e2e-business/nidhiBrowserApi.test.ts`  
**Browser:** Microsoft Edge (Playwright headless Chromium channel `msedge`)  
**Viewport:** `1280 × 800` (desktop); responsive `320 px` / `390 px` verified in prior Gate A/D visual checks (`docs/NidhiCore_V2/evidence/nidhi-workspace-320.png`)  
**Execution Date:** 2026-12-06

---

## 1. Verified Authenticated Web Journeys

| Route | Actor | Verification | Page Errors |
|---|---|---|---|
| `/nidhi/login` | Maker (`e2e_maker`), Checker (`e2e_checker`) | Credentials Auth.js login succeeds and redirects to `/nidhi` | 0 |
| `/nidhi/loans` | Maker (`e2e_maker`) | Renders Secured Lending workbench (`<h1>` verified), connects to `/api/nidhi/loans` | 0 |
| `/nidhi/collections` | Maker (`e2e_maker`) | Renders Unified Collections workbench (`<h1>` verified), connects to `/api/nidhi/collections` | 0 |
| `/nidhi/teller` | Maker (`e2e_maker`) | Renders Teller & Cheque Day-End workbench (`<h1>` verified), connects to `/api/nidhi/teller` | 0 |
| `/nidhi/operations` | Maker (`e2e_maker`) | Renders Compliance & Operations workbench (`<h1>` verified), connects to `/api/nidhi/operations` | 0 |

---

## 2. UI, Design System & Localization Audit

- **Theme Variables & Zero Hardcoded Hex Colors:** Scanned `app/nidhi/**/*.tsx` and `app/nidhi/**/*.css` for literal hex colors (`#[0-9a-fA-F]{3,8}`); **0 occurrences** found. Styles reuse `app/nidhi/workspace.css` (`nidhi-workspace`, `nidhi-hero`, `card`, `nidhi-table`) and global CSS theme custom properties.
- **Six-Language Localization (`npm.cmd run i18n:check`):**
  - Web: `en` baseline `3007` keys; `ta` (`3007`), `hi` (`3007`), `te` (`3150`), `kn` (`3150`), `ml` (`3150`) — **complete (0 missing keys)**.
  - Mobile: `1703` key blocks across `en, ta, hi, te, kn, ml` — **complete**.
- **Flutter Regression Compatibility:** No Flutter changes were introduced during PR #17–#20 corrections; existing mobile parity and localization checks remain intact.
