# Gate E — Nidhi Secured Lending, Gold & FD-Backed Loans Evidence

**Status:** Policy engine, LTV/tenure/rate caps, FD maturity/lien checks, pure Decimal/BigInt-paise reducing-balance schedule, guarded quote API, and unit tests implemented on `nidhi-care` on 4 December 2026. Live loan sanction/disbursal remains disabled pending signed product/collateral policies and CA interest/NPA schedules.

## Implemented Artifacts

| Spec Requirement | Implementation | Notes |
|---|---|---|
| `08 §1–2` Default-deny unsecured & Rule 6(l) | `validateNidhiSecuredLoanPolicy()` (`lib/nidhi/lending.ts`) | Rejects `UNSECURED`, `CHEQUE_ONLY`, `GOVT_SECURITY`/`INSURANCE` (gated), `BANK_BORROWING` on-lending, non-members, non-first-named joint holders, stale valuations, and member exposure cap breaches. |
| `08 §3–4` Reducing balance & Rule 16 rate cap | `computeNidhiMonthlySimpleInterest()`, `buildNidhiReducingBalanceSchedule()` | Pure BigInt-paise equal-month accrual (`₹100,000 @ 14.75% -> ₹1,229.17`, `₹90,000 -> ₹1,106.25`), Rule 16 cap (`highestDepositRatePct + 7.5%`), unapproved `15.75%` step disabled. |
| `08 §5` Gold, Property & FD Lien limits | `NIDHI_COLLATERAL_LIMITS` | Gold max `80%` LTV & `<=12` months; Property max `50%` LTV & `<=84` months; FD loan denies maturity before loan maturity and concurrent pledges. |
| `08 §6` Origination journal preparation | `prepareNidhiLoanOriginationJournal()` | Validates DECIMAL(18,2) balanced debit/credit lines via `prepareDecimalJournal()`. |
| `08 §7` Guarded Quote API | `POST /api/v1/nidhi/loans/quote` (`lib/nidhi/edition.ts` allowlisted) | Server-authoritative quote & schedule; `executionAllowed: false`. |

## Test & Verification Evidence (4 December 2026)

- `npx.cmd tsx tests/nidhiGateE.test.ts` — **4/4 passed** (Gold/Property LTV & tenure caps, unsecured/prohibited funding/rate-step/Rule-16 denials, FD maturity & concurrent pledge denials, `14.75%` reducing-balance `1229.17`/`1106.25` & balanced origination journal).
- `npx.cmd tsx tests/nidhiGateA.test.ts` — **4/4 passed** (regression).
- `npx.cmd tsx tests/nidhiJournal.test.ts` — **5/5 passed** (regression).
- `npm.cmd run test:calc-run` — **185/185 passed**.
- `npx.cmd tsc --noEmit` — **passed (exit code 0)**.

## Outstanding Gate E Blockers
1. Signed product, collateral, and vault dual-control policies.
2. Written CA/CS approval for interest conventions, late-charge rules (`14.75% -> 15.75%`), and Rule 20 provisioning schedule.
3. End-to-end sanction & disbursement persistence hooks once Gate D (FD/deposit tables) is merged from Developer 1.
