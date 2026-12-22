# Deliverable 9 — Playwright Test Execution Report

**Date:** 22 December 2026  
**Execution Status for This Remediation Turn:** **`NOT RUN`** (no fresh automated CI Playwright browser suite run was executed after the authority-matrix tightening edits).  
**Separate Manual/Agent Chrome Walkthrough:** A live 7-role Chrome walkthrough (`nidhi_maker`, `nidhi_ca`, `nidhi_cs`, `nidhi_legal`, `nidhi_checker`, `nidhi_superadmin`, `nidhi_teller`) was executed against `http://localhost:3000` (`nidhi_sandbox_local`) — see [13_Browser_Role_Verification_Log.md](file:///v:/pers/Freelance/loanapp/docs/nidhicore_policy/evidence_closure/13_Browser_Role_Verification_Log.md). That walkthrough does **not** replace automated CI Playwright suite PASS evidence.  
**Integrity Rule:** Historical screenshots, manual walkthrough logs, and prior baseline Playwright reports are **NOT** substituted as new automated Playwright suite PASS evidence.

## 1. Registered Browser Suites (Ready to Execute Against Dedicated Sandbox)

| Suite Script | Target Scope | Remediation Run Status | Reason / Prerequisite |
|---|---|---|---|
| `npm run test:ci:nidhi-wp29-browser` | Regulatory Library, Applicability, Policy Compare, Snapshot Drawer | **NOT RUN** | Requires fresh migrated `nidhi_sandbox_*` DB + running local Next.js server (`http://127.0.0.1:3000`) |
| `npm run test:ci:nidhi-phase1-browser` | Phase 1 Company Setup (`P1-S01`–`P1-S14`), `P1-S04`, `P1-S05` | **NOT RUN** | Same |
| `npm run test:ci:nidhi-phase2-browser` | Phase 2 Operational Infrastructure (`P2-S01`–`P2-S18`) | **NOT RUN** | Same |
| `npm run test:ci:nidhi-phase3-browser` | Phase 3 Financial Policies (`P3-S01`–`P3-S18`) | **NOT RUN** | Same |
| `npm run test:ci:nidhi-phase4-browser` | Phase 4 Product Schemes & Account Lifecycle | **NOT RUN** | Same |
| `npm run test:ci:nidhi-phase4-delta63-browser` | Phase 4 Delta 63 RD/Loan carryover browser flows | **NOT RUN** | Same |
| `npm run test:ci:nidhi-phase5-browser` | Phase 5 Readiness, Evidence & Release Manifest | **NOT RUN** | Same |
| `npm run test:ci:nidhi-sandbox-browser` | Scenario Studio (`SB-01`–`SB-15`) | **NOT RUN** | Same |

## 2. Historical Baseline Visual Evidence (Separate — Not New Verification)
Prior Playwright CLI mockups & screenshots remain preserved under `docs/setup-examples/legal-entity/screenshots/` (`phase1`..`phase5`, `teller/`). Those reflect pre-remediation UI captures and must **not** be cited as PASS for P1-R01/P1-R02 remediation criteria (`P1-R01-AC09`, `P1-R02-AC07`).

## 3. Exact Commands to Execute Next
```powershell
# Start isolated sandbox server pointing to a freshly migrated nidhi_sandbox_* DB
$env:NIDHI_LEDGER_TEST_DATABASE_URL="mysql://root@127.0.0.1:3307/nidhi_sandbox_browser_ci"
$env:NIDHI_SKIP_PRISMA_GENERATE="1"
npm.cmd run test:ci:nidhi-wp29-browser
npm.cmd run test:ci:nidhi-phase1-browser
npm.cmd run test:ci:nidhi-phase5-browser
```
