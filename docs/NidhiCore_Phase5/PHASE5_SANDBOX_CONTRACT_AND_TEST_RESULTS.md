# NidhiCore Phase 5 — Sandbox Contract & Execution Results (`SB-01`–`SB-15`)

- **Branch / Commit SHA**: `feature/nidhi-phase5-operational-readiness` @ `02cc8569`
- **Network Spy Assertion**: `liveEndpointAttempts = 0` (zero live HTTP/gateway requests permitted or issued)
- **Production Execution Flag**: `productionFinancialExecution = false` (**NO-GO**)

## 1. Execution Summary of `SB-01` through `SB-15`

| Code | Scenario | Steps | Live Calls | Result |
|---|---|---:|---:|---|
| `SB_01_EXACT_INBOUND` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_02_EXACT_OUTBOUND_DEDUP` | Verified contract workflow | 2 | 0 | **PASS** |
| `SB_03_TIMEOUT_UNKNOWN_RECOVERY` | Verified contract workflow | 4 | 0 | **PASS** |
| `SB_04_DUPLICATE_CONFLICT_CALLBACK` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_05_OUT_OF_ORDER_NO_REGRESSION` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_06_FAILURE_SAFE_RETRY` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_07_NEGATIVE_SECURITY_SCOPE` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_08_CRASH_BEFORE_GL_RECOVERY` | Verified contract workflow | 4 | 0 | **PASS** |
| `SB_09_CRASH_AFTER_GL_DOC_RETRY` | Verified contract workflow | 2 | 0 | **PASS** |
| `SB_10_COMPETING_STATEMENT_MATCH` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_11_MODE_ISOLATION_NETWORK_SPY` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_12_UNKNOWN_DAY_CLOSE_HOLD` | Verified contract workflow | 4 | 0 | **PASS** |
| `SB_13_RD_LATE_MISSED_REVERSAL` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_14_OVERDUE_LOAN_DISPOSAL` | Verified contract workflow | 1 | 0 | **PASS** |
| `SB_15_FD_MATURITY_RENEWAL_DEST` | Verified contract workflow | 1 | 0 | **PASS** |

## 2. Mode Isolation & Production Safety Proof

Verified in `tests/nidhiExecutionSafety.test.ts` (126/126 `test:nidhi-gates`), `tests/e2e-business/nidhiPhase5LifecycleDb.test.ts`, and MySQL triggers:

1. **Sandbox with prod creds/DB**: Blocked (`NIDHI_SANDBOX_PROD_CREDENTIAL_BLOCKED`).
2. **Production with sandbox adapter**: Blocked (`NIDHI_PROD_SANDBOX_ADAPTER_BLOCKED`).
3. **Production flag without release token**: Blocked (`NIDHI_PROD_RELEASE_NOT_AUTHORIZED`).
4. **Missing live provider config**: Blocked (`NIDHI_PROD_PROVIDER_CONFIG_MISSING`).
5. **Immutable `executionMode` & cross-mode replay**: Rejected (`NIDHI_EXECUTION_MODE_MISMATCH`).
6. **HMAC signature verification**: Remains enforced in sandbox mode (`createSandboxWebhookVerifier`).
7. **DB-level Production Toggle Guard**: Triggers `nidhi_release_manifest_no_prod_toggle_ins` / `_upd` block `production_authorized = 1` with `NIDHI_PROD_RELEASE_NOT_ALLOWED_IN_UI`.
