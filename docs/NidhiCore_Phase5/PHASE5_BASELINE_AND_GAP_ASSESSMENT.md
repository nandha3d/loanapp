# Phase 5 Baseline & Gap Assessment

- **Baseline Branch:** `feature/nidhi-phase4-products`
- **Baseline Commit SHA:** `9e8dcb3f` (building on `97714c0e` Sandbox Router/Adapters/Webhook & `644ee9b0` ScenarioRunner/Safety/23 Carryovers)
- **Target Phase 5 Branch:** `feature/nidhi-phase5-operational-readiness`
- **Business Date:** `2026-12-17`
- **Protected Sandbox DB:** `nidhi_sandbox_local` (preserved untouched)
- **Applied Baseline Migrations:**
  - `20261216180000_nidhi_phase4_products_lifecycle`
  - `20261217003000_nidhi_financial_sandbox_engine`
- **Production Execution Flag:** `productionFinancialExecution = false` (`NOT_AUTHORIZED` / **NO-GO**)

---

## 1. Phase 4 Baseline & 23 Carryover Verification Status

The baseline commit `9e8dcb3f` on `feature/nidhi-phase4-products` recorded `140 / 140 PASS` (`0 NOT RUN`, `0 FAIL`), including the 23 criteria previously marked `NOT RUN` in `docs/NidhiCore_Phase5/Phase4_Carryover_Register.csv`:
- **Implemented & Tested in Baseline (`644ee9b0` / `97714c0e` / `9e8dcb3f`):**
  - `P4-00-AC07B`: Virtual Payment Gateway timeout -> `PENDING_RECONCILIATION` -> blocked second send -> single recovery via signed HMAC webhook + duplicate suppression + MySQL immutability trigger (`nidhiSandboxFrameworkDb.test.ts`).
  - `P4-10-AC12B`: FD duplicate settlement rejection, changed destination `REVIEW_REQUIRED` (`lib/nidhi/deposits/settlement.ts`), unavailable renewal hold preserving payable liability.
  - `P4-11-AC06B..AC15B`: RD cross-kind requote, wrong-account webhook 403, tampered due/amount rejection, `SandboxBusinessClock` late/partial/missed due trace, linked contribution reversal + replay block, actual cash-flow maturity vs imported chart override block, passbook issue/foreign-branch guard, ledger vs GL & prior-date unavailable guard.
  - `P4-13-AC04B..AC17B`: Ineligible collateral/foreign member block, concurrent collateral pledge lock, post-quote tampering invalidation, self-sanction/competing exposure block, duplicate/wrong-loan repayment block, late/partial repayment & reversal trace, custody release block under active encumbrance, automatic disposal block + multi-step disposal waterfall (`SB-14`), GL/custody reconciliation & foreign collateral exclusion.
- **Reported PASS Parity Audit (`P4-11-AC04A` Method Distinction):**
  - `00_Phase5_Master_PRD.md` §2 flags `P4-11-AC04A`: original PRD conditional equal-month vector (`12/24/36m x INR 1,000`, `12,585 / 26,500 / 42,105` with source minus engine `+15 / +140 / +635`) vs actual/365 runtime output (`RD-V2 = 12,516`).
  - Resolution: Both calculators exist canonically (`computeRdEqualMonthComparison` in `lib/nidhi/phase4Calculators.ts` yields exact `+15.00 / +140.00 / +635.00`, while actual/365 yields `12,516.00`), are non-interchangeable, and must be reported explicitly without conflating assumptions.

---

## 2. Phase 5 Screen & Capability Inventory (`P5-S01`–`P5-S24`)

| Screen ID | Target Route / File | Status Before Phase 5 | Action in Phase 5 |
|---|---|---|---|
| `P5-S01` | `/nidhi/app/company/setup?phase=5` (`Phase5CompanySetupClient.tsx`) | `MISSING` | Build 13-gate Chapter 14 readiness matrix (scoped by company/branch/date/operation; separates new-business hold from historic servicing) |
| `P5-S02` | `/nidhi/app/company/setup?phase=5&tab=evidence` | `PARTIAL/NEEDS FIX` | Build Phase 1-4 version manifest, SHA-256 digest & UAT artifact register + RD comparator parity trace |
| `P5-S03` | `/nidhi/app/company/setup?phase=5&tab=blockers` | `MISSING` | Add `NidhiOperationalBlocker` queue with owning role/route & server re-evaluation gate |
| `P5-S04` | `/nidhi/app/company/setup?phase=5&tab=release` | `PARTIAL/NEEDS FIX` | Add `NidhiReleaseManifest` Maker/Checker release workflow, hosted parity, revocation & separate Production NO-GO gate |
| `P5-S05` | `/nidhi/app/company/setup?phase=5&tab=uat` | `MISSING` | Add `NidhiUatEvidenceRecord` append-only UAT run/retest tracker & P4 carryover matrix |
| `P5-S06` | `/nidhi/app/sandbox` (`ScenarioStudioClient.tsx`) | `EXISTING VERIFIED` (10 scenarios) | Extend `scenarioRunner.ts` & UI to expose complete `SB-01..SB-15` contract catalogue + network spy assertion |
| `P5-S07` | `/nidhi/app/sandbox` (`ScenarioStudioClient.tsx`) | `EXISTING VERIFIED` | Show full payment intent / webhook / bank reconciliation lifecycle & late-post-close callback booking vs value date |
| `P5-S08`..`P5-S23` | `/nidhi/app/{,members,approvals,shares,deposits,lending,collections,teller,accounting,compliance}` | `EXISTING NEEDS EVIDENCE` | Reuse canonical Phase 1-4 routes/services; add `executeNidhiBusinessDayCloseInTx` unknown-payment day-end hold (`SB-12`, `P5-15-AC34B`); execute `J04..J11` & Rs. 124,100 cumulative ledger verification |
| `P5-S24` | `/nidhi/app/company/setup?phase=5&tab=support` | `MISSING` | Add masked support/audit triage panel with correlation IDs, webhook/outbox anomalies & recovery links |

---

## 3. Schema, Security & Financial Integrity Gaps Closed in Phase 5

1. **Persistent Blocker, Release & UAT Governance (`P5-B`):** Added `NidhiOperationalBlocker`, `NidhiReleaseManifest`, and `NidhiUatEvidenceRecord` (`20261217090000_nidhi_phase5_readiness_release`) with MySQL triggers blocking client/DB `production_authorized=1` toggles, preventing digest tampering after `APPROVED_SCOPED`, and blocking UAT record deletion.
2. **SB-01–SB-15 Contract Completeness (`P5-C`):** Added explicit handlers & assertions for all 15 sandbox scenarios (`SB-01` through `SB-15`), day-end close guard on `PENDING_RECONCILIATION` intents in `lib/nidhi/teller.ts`, and late post-close callback booking-date separation in `lib/nidhi/execution/webhookEngine.ts`.
3. **End-to-End Verification (`P5-F`):** Executed full `J01–J12` migrated DB lifecycle + Rs. 124,100 cumulative synthetic day ledger check + 4-viewport browser tests + Phase 4 140-criterion regression.
