# NidhiCore Production Execution Activation & Safety Guide

- **Current Status:** `productionFinancialExecution = false` (`NOT_AUTHORIZED` / **NO-GO**)
- **No UI Activation Toggle:** Execution mode cannot be enabled through client state, member portals, or Scenario Studio. Production activation requires controlled server deployment configuration.

---

## 1. Mandatory Server-Side Prerequisites (`evaluateProductionReadinessReport`)

`resolveFinancialExecutionContext()` and `evaluateProductionReadinessReport()` in `lib/nidhi/execution/router.ts` fail closed unless **every** prerequisite below is satisfied:

1. `NIDHI_PRODUCTION_FINANCIAL_EXECUTION=true` configured at server runtime.
2. `NIDHI_ENVIRONMENT=production`.
3. `NIDHI_RELEASE_APPROVED=true` AND non-empty `NIDHI_RELEASE_AUTHORIZATION_TOKEN`.
4. Isolated live provider secrets configured:
   - `NIDHI_LIVE_PAYMENT_GATEWAY_KEY`
   - `NIDHI_LIVE_BANK_ADAPTER_SECRET`
   - `NIDHI_LIVE_WEBHOOK_SIGNING_SECRET` (must differ from `NIDHI_SANDBOX_WEBHOOK_SECRET` — collision throws `NIDHI_PROD_SANDBOX_SECRET_COLLISION`).
5. Phase 4 FD/RD/Savings/Lending readiness checks clean (`originationReady`, Phase 1–3 statutory/tax/closure/CoA prerequisites approved).
6. All mandatory Phase 4 P0 acceptance criteria passed with zero open critical defects.
7. Operational bank/GL reconciliation verified and emergency stop inactive (`NIDHI_EMERGENCY_FINANCIAL_STOP != 'true'`).

---

## 2. Fail-Closed Adapter & Transition Guarantees

- **Zero Fallback to Sandbox:** `createProductionAdapterBundle()` never delegates to `createSandboxAdapterBundle()`. Any unprovisioned live capability throws `NIDHI_PROD_ADAPTER_UNAVAILABLE:<CAPABILITY>`.
- **Scenario Studio & Clock Disabled in Production:**
  - `/nidhi/app/sandbox` renders access denied; `/api/nidhi/customer/sandbox` GET/POST return HTTP `403` (`NIDHI_SANDBOX_ONLY_BLOCKED_IN_PRODUCTION`).
  - `ProductionBusinessClock.advanceBusinessDate()` always throws `NIDHI_CLOCK_MANIPULATION_BLOCKED_IN_PROD`.
- **Immutable Transaction Mode & Replay Protection:**
  - MySQL trigger `nidhi_exec_intent_immutable_core` prevents mutating `execution_mode`, `idempotency_key`, `amount`, or `provider_intent_ref`.
  - Sandbox webhooks (`x-nidhi-execution-mode: SANDBOX`) or sandbox payment intents submitted to a production runtime are rejected with HTTP `403` (`NIDHI_SANDBOX_CALLBACK_REJECTED_IN_PROD` / `NIDHI_SANDBOX_TX_REPLAY_IN_PROD_BLOCKED`).
  - In-flight pending transactions continue resolving against their original immutable `executionMode`.

---

## 3. Emergency Stop Procedure

Set `NIDHI_EMERGENCY_FINANCIAL_STOP=true` in the server deployment environment and restart/reload workers:
- **Blocked:** All new financial intent origination fails closed immediately (`NIDHI_EMERGENCY_STOP_ACTIVE`).
- **Preserved:** In-flight reconciliation callbacks (`allowInFlightReconciliation: true`) continue resolving pending intents so settlement state stays consistent with GL.

---

## 4. Remaining External Dependencies Before Live Cutover

1. Live payment gateway adapter integration (authenticated merchant SDK/REST transport wired behind `PaymentGatewayAdapter` with production webhook IP/signature rotation).
2. Live corporate bank host-to-host / statement fetch adapter wired behind `BankSettlementAdapter`.
3. External custodial KMS / hardware vault attestation client wired behind `ExternalCustodyAdapter` and timestamped evidence archive behind `ExternalEvidenceAdapter`.
4. Production SMS/Email provider binding behind `NotificationAdapter` (replacing `demoEgressSink.ts`).
5. Independent Phase 5 operational UAT and external CA/statutory sign-off.
