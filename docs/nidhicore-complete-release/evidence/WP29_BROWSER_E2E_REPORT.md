# WP29 Browser E2E Verification Report (`S29-01` – `S29-07`)

- **Suite Executed:** `npm.cmd run test:ci:nidhi-wp29-browser` (`tests/e2e-business/nidhiWp29Browser.test.ts`)
- **Result:** **1/1 PASSED (`34.6s`)** against fresh migrated MySQL 8.0 (`nidhi_sandbox_wp29_browser_e2e`) in headless Chromium (`1440×900`)
- **UI Errors / HTTP 500s / Broken Links:** `consoleErrors = []`, `http500s = []`, `example.invalid` active DOM links = `0`
- **WP28 Business-First Continuity:** `npm.cmd run test:ci:nidhi-wp28` (`1/1 PASS`, `84.6s`) and `npm.cmd run test:ci:nidhi-browser` (`1/1 PASS`, `362.6s`) verified ordinary employees submit deposits and loans with zero manual `decisionId`/`evidenceHash`/`ruleIds` entry.

## Screens Verified & Captured Screenshots

| Screen ID | Title | Verified Assertions | Screenshot |
|---|---|---|---|
| `S29-01` + `S29-02` | Regulatory Source Library & Archived Document Viewer | Renders catalogued instruments (`SRC-2014` etc.), completeness counters, `SIMULATION_REVIEWED` badges, pending external review notice, and portal-rendered official document modal without active `example.invalid` URLs | [s29-01-02-library-viewer.png](screenshots/wp29/s29-01-02-library-viewer.png) |
| `S29-03` | Company Applicability Profile | Displays resolved incorporation cohort (`COHORT_2014_2019`), Gazette declaration, commencement status, audited capital/NOF basis, and maker/checker approval state | [s29-03-applicability.png](screenshots/wp29/s29-03-applicability.png) |
| `S29-04` | Policy Version Comparison & Statutory Hierarchy | Runs `comparePolicies`, distinguishes statutory rules (`FD Tenure Window`, `RD Tenure Window`, LTV/rate bounds) from bounded company policy parameters | [s29-04-policy-compare.png](screenshots/wp29/s29-04-policy-compare.png) |
| `S29-05` | Calculation & Compliance Overview | Shows explicit `"Not calculated — missing audited statutory inputs"` (`wp29NotCalculatedMissingInputs`) rather than zero-rupee placeholders when audited inputs are absent | [s29-05-overview.png](screenshots/wp29/s29-05-overview.png) |
| `S29-06` | Transaction Clause Inspection Drawer & Legacy Guard | Inspects `WP29-MEM-001` snapshot rendering leaf clause (`WP29-CLAUSE-C-01`), and verifies pre-WP29 decision (`LEGACY-SUBJ-001`) shows `UNKNOWN_HISTORICAL` (`wp29UnknownHistoricalLabel`) instead of fabricated `PASS` | [s29-06-clause-drawer.png](screenshots/wp29/s29-06-clause-drawer.png) |
| `S29-07` | Non-Destructive Historical Provenance Annotations | Displays append-only `NidhiProvenanceAnnotation` rows (`WP29-E2E-APPR`) documenting legacy synthetic repairs while preserving historical hashes untouched | [s29-07-provenance.png](screenshots/wp29/s29-07-provenance.png) |
