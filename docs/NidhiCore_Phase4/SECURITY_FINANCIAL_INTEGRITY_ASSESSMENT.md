# NidhiCore Security & Financial Integrity Assessment

- **Target Branch:** `feature/nidhi-phase4-products`
- **Assessment Date:** `2026-12-17`
- **Scope:** Financial Execution Router, 7 Adapter Contracts, Virtual Payment Gateway, Webhook Recovery Engine, Controlled BusinessClock, Scenario Studio UI, and Phase 4 Canonical Product Engines.

---

## 1. Tenanted & Financial Scoping (`lib/scope.ts`)

All 5 new Phase 4 Sandbox Framework models (`NidhiExecutionIntent`, `NidhiPaymentWebhookEvent`, `NidhiSandboxClockState`, `NidhiScenarioRun`, `NidhiScenarioStepLog`) are registered in `SCOPED_MODELS`, and both monetary/event models (`NidhiExecutionIntent`, `NidhiPaymentWebhookEvent`) are registered in `MONEY_SCOPED_MODELS`. Every read and mutation filters strictly by `{ tenantId, appType: 'microlending', branchId }`.

## 2. Database-Level Immutability Triggers (`20261217003000_nidhi_financial_sandbox_engine`)

Verified on migrated MySQL (`nidhi_sandbox_fw_ci`):
- `nidhi_exec_intent_immutable_core`: blocks `UPDATE` changing `id`, `tenant_id`, `app_type`, `execution_mode`, `idempotency_key`, `amount`, or `provider_intent_ref`.
- `nidhi_exec_intent_no_delete`, `nidhi_wh_event_no_delete`, `nidhi_scenario_step_no_delete`: block `DELETE` operations via `SQLSTATE '45000'`.
- Verified directly in `tests/e2e-business/nidhiSandboxFrameworkDb.test.ts` (mutating `execution_mode` and deleting scenario step logs both rejected by MySQL).

## 3. Role-Based Authorization, Origin & Replay Controls

- **RBAC:** Read-only Viewer mutations on `/api/nidhi/customer/sandbox` and `/api/nidhi/customer/phase4` fail with HTTP `403` (`assertNidhiCustomerMutationAllowed`).
- **Maker–Checker Separation:** Product approvals, deposit application approvals, accrual corrections, loan sanctions, and collateral disposals enforce `checkerId !== makerId` at both service and trigger layers.
- **Webhook Verification:** HMAC-SHA256 signature verification (`x-nidhi-signature` + replay window on `x-nidhi-timestamp`) is enforced in **both** `SANDBOX` and `PRODUCTION` modes (`timingSafeEqual`). Invalid signatures return HTTP `401`, expired callbacks return HTTP `400`, unknown intent references return HTTP `404`, and cross-account/cross-tenant/cross-branch spoofed payloads return HTTP `403` (`NIDHI_WEBHOOK_SCOPE_MISMATCH`).
- **Concurrency & Idempotency:** Webhook settlement locks the target `nidhi_execution_intents` row with `SELECT ... FOR UPDATE` and deduplicates on `[tenantId, appType, providerEventId]`. Duplicate or concurrent confirmations increment zero GL entries or duplicate settlements (`DUPLICATE_IGNORED` / `CONFLICT_HELD`).
- **Exact Decimal Arithmetic:** Monetary quantities use `Prisma.Decimal(18,2)` and `Decimal.js` calculators (`phase4Calculators.ts`, `terms.ts`); zero floating-point math enters GL lines.

## 4. Credential Namespace & SaaS Boundary

Root `.env` contains host platform SaaS billing keys (e.g. `RAZORPAY_KEY_ID`). `isNidhiSandboxRoute()` already default-denies platform billing routes from NidhiCore runtime, and `detectProductionCredentialLeakInSandbox()` scopes strictly to NidhiCore live financial keys (`NIDHI_LIVE_PAYMENT_GATEWAY_KEY`, `NIDHI_LIVE_BANK_ADAPTER_SECRET`, `NIDHI_LIVE_WEBHOOK_SIGNING_SECRET`, `NIDHI_PROD_DATABASE_URL`, and production `DATABASE_URL` patterns).

## 5. Mandatory Safety Matrix Verification (`tests/nidhiExecutionSafety.test.ts`)

All 13 mandatory production-safety scenarios (§19) are verified in automated unit & integration suites:
1. Sandbox + live Nidhi credentials -> blocked (`NIDHI_SANDBOX_PROD_CREDENTIAL_BLOCKED`)
2. Production + sandbox adapter -> blocked (`NIDHI_PROD_SANDBOX_ADAPTER_BLOCKED`)
3. Production flag without release authorization -> blocked (`NIDHI_PROD_RELEASE_NOT_AUTHORIZED`)
4. Production missing provider credentials -> blocked (`NIDHI_PROD_PROVIDER_CONFIG_MISSING`)
5. Sandbox callback in production -> rejected (`403 NIDHI_SANDBOX_CALLBACK_REJECTED_IN_PROD`)
6. Sandbox tx replay in production -> rejected (`NIDHI_EXECUTION_MODE_MISMATCH` / `403`)
7. BusinessClock manipulation in production -> rejected (`NIDHI_CLOCK_MANIPULATION_BLOCKED_IN_PROD`)
8. Scenario Studio access in production -> rejected (`403 NIDHI_SANDBOX_ONLY_BLOCKED_IN_PRODUCTION`)
9. Production adapter unavailable -> fails closed (`NIDHI_PROD_ADAPTER_UNAVAILABLE`), zero fallback to sandbox
10. Duplicate financial callback -> `DUPLICATE_IGNORED`, zero duplicate GL journal
11. Unknown external payment outcome -> `PENDING_RECONCILIATION` (`P4-00-AC07B`), recovered once on late valid webhook
12. Mode switched during pending tx -> original `executionMode` retained (`allowInFlightContinuation`)
13. Emergency stop active -> new execution blocked (`NIDHI_EMERGENCY_STOP_ACTIVE`) while in-flight reconciliation remains available; unauthorized Viewer mutations return `403`.
