# NidhiCore V3 — Security & Production Safeguards Validation Report

**Execution Date:** 2026-12-06  
**Suites Executed:** `npm.cmd run test:security`, `npm.cmd run test:nidhi-gates`, `tests/e2e-business/nidhiDeveloper2.test.ts`, `tests/e2e-business/nidhiBrowserApi.test.ts`

---

## 1. Verified Security Controls

| Control | Mechanism & File | Test Verification | Result |
|---|---|---|---|
| **Production Financial Execution Blocked** | `getNidhiEdition()` (`lib/nidhi/edition.ts`), `runNidhiLedgerTransaction()` (`lib/accounting/nidhiLedger.ts`), route `NODE_ENV === 'production'` checks (`app/api/nidhi/*/route.ts`) | `NIDHI_ENVIRONMENT=production` throws `NIDHI_EDITION_CONFIG_INVALID`; `NODE_ENV=production` rejects ledger writes with `NIDHI_LEDGER_DISABLED` | PASS |
| **Server-Side Auth & Same-Origin Enforcement** | `getNidhiWebPolicyActor()` (`lib/nidhi/webPolicyActor.ts`), origin & `x-branch-id` checks | Unauthenticated and cross-origin (`https://evil.example`) requests return `403` across all `/api/nidhi/*` endpoints | PASS |
| **Maker-Checker Independence** | `sandboxPolicyReviewerRole()` (`lib/nidhi/policyStore.ts`), `evaluateNidhiApprovalFromServer()` (`lib/nidhi/approvals.ts`), teller & lending checker gates | Self-approval rejected (`NIDHI_SELF_APPROVAL_PROHIBITED`); maker denied on checker-only routes (`403`); read-only & revoked roles rejected | PASS |
| **Tenant, Module & Branch Isolation** | `SCOPE-1..18`, `nidhi_app_type = 'microlending'`, `Penalty.count` relation scope (`lib/nidhi/lending.ts`) | Cross-tenant approval evaluation rejected; cross-branch quotes, collections, and approvals rejected; zero `[scope]` dev warnings | PASS |
| **Exactly-Once Bank Evidence Consumption** | `BankStatementLine` `FOR UPDATE` + `nidhiEvent: { is: null }` + `status: 'unmatched'` (`lib/nidhi/teller.ts`, `lib/accounting/nidhiLedger.ts`) | Concurrent cheque clearance on same bank line permits 1 and rejects 1; cross-module reuse of FD bank line rejected | PASS |
| **Immutability & Audit Integrity** | MySQL `BEFORE UPDATE` / `BEFORE DELETE` triggers across Nidhi governance/ledger/subledger tables + transactional `AuditLog` entries | Negative trigger tests confirm updates/deletes on posted policy, ledger, lending terms, statutory inputs, and teller movements fail | PASS |
| **Play Staff & Security Regression** | `tests/security.test.ts`, `tests/playStaff.test.ts` (6/6), `tests/nidhiGateA.test.ts` (5/5) | `npm.cmd run test:security` green | PASS |
