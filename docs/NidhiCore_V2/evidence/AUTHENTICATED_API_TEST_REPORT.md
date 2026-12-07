# NidhiCore V3 — Authenticated API Test Report

**Test Suite:** `tests/e2e-business/nidhiBrowserApi.test.ts` + `tests/nidhiGate{A,E,F,H}.test.ts`  
**Execution Target:** Live Next.js 16.3.0 server (`http://127.0.0.1:3105`) backed by MySQL 8.4.4 (`nidhi_sandbox_browser_ci`)  
**Execution Date:** 2026-12-06

---

## 1. Verified Unauthenticated & Origin Controls

| Endpoint | Condition | Expected | Observed |
|---|---|---|---|
| `POST /api/nidhi/loans` | Unauthenticated (no session cookie) | `403` | `403` PASS |
| `POST /api/nidhi/collections` | Unauthenticated (no session cookie) | `403` | `403` PASS |
| `POST /api/nidhi/teller` | Unauthenticated (no session cookie) | `403` | `403` PASS |
| `POST /api/nidhi/operations` | Unauthenticated (no session cookie) | `403` | `403` PASS |
| `POST /api/nidhi/loans` | Cross-origin (`https://evil.example`) | `403` | `403` PASS |

---

## 2. Verified Authenticated Maker & Checker API Flows

| Actor | Endpoint & Command | Verification | Outcome |
|---|---|---|---|
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/loans` (`quoteLoan`) | Server-side quote for `FD_LIEN` returns `200`, `executionAllowed: false`, `quoteHash`, 6-month reducing-balance schedule | PASS |
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/collections` (`quoteCollection`) | Server-side collection quote for active loan returns `200`, `status: 'quoted'` | PASS |
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/teller` (`openSession`) | Opens teller session (`openingBalance: '500.00'`), returns `200` | PASS |
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/teller` (`executeDayClose`) | Checker-only guard blocks maker execution | `403` PASS |
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/operations` (`approvePayoutBatch`) | Checker-only guard blocks maker approval | `403` PASS |
| **Maker** (`e2e_maker`, `admin`) | `POST /api/nidhi/loans` (`sanctionLoan`) | Checker-only guard blocks maker sanctioning | `403` PASS |
| **Checker** (`e2e_checker`, `superadmin`) | `POST /api/nidhi/loans` (`sanctionLoan`) | Validates bound sanction decision and creates loan (`status: 'sanctioned'`), returns `200` | PASS |
| **Checker** (`e2e_checker`, `superadmin`) | `POST /api/nidhi/loans` (`sanctionLoan` tampered `tenureMonths: 12`) | Rejects conflicting replay with `400` and `NIDHI_LOAN_SANCTION_CONFLICT` | PASS |
| **Checker** (`e2e_checker`, `superadmin`) | `POST /api/nidhi/activation` (`createSandboxBranch`, `ensureOpenPeriodAndCoa`) | Creates scoped sandbox branch `E2EB2` and ensures 17 Nidhi COA accounts + open period | `200` PASS |
| **Checker** (`e2e_checker`, `superadmin`) | `POST /api/nidhi/staff` (`inviteStaff`, `updateStaffRole`, `toggleStaffStatus`) | Creates `e2e_invited_staff`, issues single-use invite token, updates role `agent` → `admin`, toggles `active` → `inactive` | `200` PASS |
| **Public / Recovery** | `POST /api/nidhi/auth/password-reset` (`requestReset`, `completeReset`) | Rate-limited tenant-scoped OTP issuance and single-use `timingSafeEqual` password update for invited/recovering staff | `200` PASS |

All `/api/nidhi/teller` extensions (`approveCashVarianceClose`, `reopenBusinessDay`) and `/api/nidhi/{staff,activation,auth/password-reset}` enforce role/origin/content-type scoping, active branch scope, and `NODE_ENV !== 'production'` guards.
