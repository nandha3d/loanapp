# NidhiCore Phase 5 — Role Journeys (`J01`–`J12`) & Operations Guide

- **Branch / Commit SHA**: `feature/nidhi-phase5-operational-readiness` @ `02cc8569`
- **Primary Routes**:
  - Readiness, Evidence, Release Gate & Support Triage: `/nidhi/app/company/setup?phase=5` (`P5-S01..S05`, `P5-S24`)
  - Financial Scenario Studio: `/nidhi/app/sandbox` (`SB-01..SB-15`)
  - Core Operating Workspaces: `/nidhi/app/members`, `/nidhi/app/deposits`, `/nidhi/app/lending`, `/nidhi/app/collections`, `/nidhi/app/teller`, `/nidhi/app/reports`

## 1. End-to-End Journey Verification (`J01`–`J12`)

| Journey | Scope | Status | Verified Summary |
|---|---|---|---|
| `J01` | Runbook journey J01 | **PASS** | 13-gate readiness, manual close blocker guard, mandatory N/A guard, and servicing vs origination separation verified |
| `J02` | Runbook journey J02 | **PASS** | Release manifest parity, no-prod-toggle triggers, UAT append-only & revocation verified |
| `J03` | Runbook journey J03 | **PASS** | All 15 SB-01..SB-15 contract scenarios PASS with 0 live network calls |
| `J04` | Runbook journey J04 | **PASS** | Preserved 15 shares/INR 150 baseline, allotted +10 shares/INR 100 -> 25/INR 250 with distinct certificate |
| `J05` | Runbook journey J05 | **PASS** | FD Rs. 50,000 quoted, consented, approved, and funded cleanly |
| `J06` | Runbook journey J06 | **PASS** | RD Rs.1,000x12 quoted with two Rs.1,000 receipts posted & equal-month +15 variance checked separately |
| `J07` | Runbook journey J07 | **PASS** | Savings Rs.5,000 opening, Rs.500 hold (4,500 avail), Rs.2,000 bank withdrawal -> Rs.3,000 closing verified |
| `J08` | Runbook journey J08 | **PASS** | Gold loan Rs.60,000 disbursed + Rs.5,000 principal repaid (Rs.55,000 bal) + interest-first 600/5,600 & 550 checks |
| `J09` | Runbook journey J09 | **PASS** | SB-14 overdue disposal governance & shortfall/surplus path verified |
| `J10` | Runbook journey J10 | **PASS** | Teller open/close cash equation & UNKNOWN_PAYMENT_PENDING_RECONCILIATION hold verified |
| `J11` | Runbook journey J11 | **PASS** | Atomic day close, delayed post-close callback bookingDate!=valueDate & scoped CSV reports verified |
| `J12` | Runbook journey J12 | **PASS** | Immutability triggers, self-approval blocks, 0 live network calls & report audit verified |

## 2. Responsive Browser, Keyboard & Negative API Evidence (`test:ci:nidhi-phase5-browser`)

- **Viewports**: `1440px`, `1024px` (`0px` overflow), `768px` (`0px` overflow), `360px` (`0px` overflow).
- **Keyboard Focus**: `Tab` navigation verified focused interactive button element.
- **Direct Read-Only Viewer API Security Check**: Authenticated POST to `/api/nidhi/customer/phase5` returned **HTTP 403**.
- **Runtime Errors**: `server5xxCount = 0`, `consoleErrorCount = 0`.
- **UI Screenshots Captured**:
  - `docs/NidhiCore_Phase5/evidence/screenshots/phase5-readiness-1440.png`
  - `docs/NidhiCore_Phase5/evidence/screenshots/phase5-release-1440.png`
  - `docs/NidhiCore_Phase5/evidence/screenshots/phase5-readiness-768.png`
  - `docs/NidhiCore_Phase5/evidence/screenshots/phase5-readiness-360.png`
  - `docs/NidhiCore_Phase5/evidence/screenshots/phase5-sandbox-sb01-1440.png`

## 3. Operator Workflows (Maker / Checker / Teller / Support)

1. **Company Readiness (`P5-S01/S02`)**: Review all 13 gates; click `Re-Evaluate & Sync Blockers` rather than manual dismissal. Follow `owningRoute` per blocker.
2. **Daily Operations (`J04–J11`)**: Open authorized Teller shift -> run Member/Share -> FD/RD/Savings -> Lending -> Collections & Bank Match -> clear any `UNKNOWN` payment holds -> run `executeNidhiBusinessDayCloseInTx`.
3. **Late Post-Close Webhooks**: Never reopen a closed `NidhiDayClosingLog`; reconcile late callbacks onto next open `bookingDate` while retaining source `valueDate`.
4. **Release Manifest (`P5-S04`)**: Maker drafts & submits immutable manifest -> independent Checker grants `APPROVE_SCOPED` (sandbox only). Production toggle remains blocked.
