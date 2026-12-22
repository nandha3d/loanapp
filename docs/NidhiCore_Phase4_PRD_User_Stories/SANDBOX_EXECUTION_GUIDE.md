# NidhiCore Financial Sandbox & Scenario Studio — Setup and Execution Guide

- **Branch:** `feature/nidhi-phase4-products`
- **Execution Mode Default:** `SANDBOX` (`productionFinancialExecution = false` / **NO-GO**)
- **Canonical Engine Rule:** Sandbox executes the exact same calculation, eligibility, Maker–Checker, tax, accrual, settlement, and GL posting services as production (`lib/nidhi/deposits/*`, `lib/nidhi/lending.ts`, `lib/nidhi/collections.ts`, `lib/accounting/*`). Only external integration adapters, business clock controls, and synthetic data sources differ.

---

## 1. Environment & Database Safety

1. **Preserve `nidhi_sandbox_local`:** Never point automated CI suites at `nidhi_sandbox_local` or user databases.
2. **Disposable Test Databases:** Automated suites run through `scripts/test-nidhi-migrated-ledger.ts`, which creates a fresh loopback MySQL database matching `^nidhi_sandbox_[a-z0-9_]+$`, replays baseline + all 36 Nidhi migrations (including `20261217003000_nidhi_financial_sandbox_engine`), verifies zero schema drift via `prisma migrate diff`, and drops the disposable database after execution.
3. **Required Sandbox Variables:**
   - `DEPLOYMENT_EDITION=NIDHI_CORE`
   - `NIDHI_ENVIRONMENT=sandbox`
   - `NIDHI_PRODUCTION_FINANCIAL_EXECUTION=false` (or unset)
   - `NIDHI_SANDBOX_WEBHOOK_SECRET` (defaults to sandbox HMAC signing secret `nidhi_sandbox_hmac_secret_v1`; signature verification remains enabled).
4. **Startup Credential Guard:** `resolveFinancialExecutionContext()` in `lib/nidhi/execution/router.ts` throws `NIDHI_SANDBOX_PROD_CREDENTIAL_BLOCKED` if any live Nidhi credential (`NIDHI_LIVE_PAYMENT_GATEWAY_KEY`, `NIDHI_LIVE_BANK_ADAPTER_SECRET`, `NIDHI_LIVE_WEBHOOK_SIGNING_SECRET`, `NIDHI_PROD_DATABASE_URL`, or production DB URL markers) is present while in sandbox mode.

---

## 2. Executing Suites Safely

```powershell
# Unit + Contract Safety Proofs (13 Mandatory §19 Safety Tests, Clock Calendar, Calculators, Gates)
npm.cmd run test:nidhi-gates

# Pure Decimal Calculations (185+ vectors)
npm.cmd run test:calc

# 6-Locale Translation Parity (en, ta, hi, te, kn, ml)
npm.cmd run i18n:check

# Migrated DB Sandbox Framework Suite (23 Remaining Acceptance Criteria + 18-step Disposal)
node C:\Users\vigne\.gemini\antigravity\brain\52d467fb-64df-42e7-83d7-80fab0d9a98d\scratch\run-phase4-db-tests.mjs nidhi_sandbox_fw_ci test:ci:nidhi-sandbox

# Playwright Scenario Studio UI & HTTP Route Verification
node C:\Users\vigne\.gemini\antigravity\brain\52d467fb-64df-42e7-83d7-80fab0d9a98d\scratch\run-phase4-db-tests.mjs nidhi_sandbox_fw_ui test:ci:nidhi-sandbox-browser
```

---

## 3. Financial Scenario Studio (`/nidhi/app/sandbox`)

- **Navigation:** Visible under Management (`sbxNavTitle`) **only** when `adminCompany` or `viewGovernance` capability is held AND `productionFinancialExecution === false`.
- **Controlled Business Clock (`lib/nidhi/execution/businessClock.ts`):**
  - Supports forward progression (`+1 Day`, `+1 Week`, `+1 Month`, `Month End`, `FY End 31 Mar`, `NEXT_WEEKEND`, or forward `CUSTOM` date).
  - Handles leap year (`2028-02-29`), non-leap February (`2026-02-28`), and India FY closing (`03-31`).
  - Strictly rejects backward time travel (`NIDHI_CLOCK_BACKWARD_FORBIDDEN`) and leaves historical financial contracts intact.
- **10 Scenario Domains (`lib/nidhi/execution/scenarioRunner.ts`):** Failure Recovery (`P4-00-AC07B`), Payment Settlement (`SBX_SC08`), Fixed Deposits (`P4-10-AC12B`), Recurring Deposits (`P4-11-AC10A/11A/12A`), Savings, Secured Lending (`18-step Overdue Disposal`), Collateral Custody, Accounting Reconciliation (`SBX_SC06`), Security Authorization (`SBX_SC07`), and Concurrency (`SBX_SC09`).
- **Audit-Safe Reset:** Resetting scenarios marks previous `nidhi_scenario_runs` rows `ARCHIVED` without violating MySQL `BEFORE DELETE` immutability triggers on `nidhi_execution_intents`, `nidhi_payment_webhook_events`, or `nidhi_scenario_step_logs`.
