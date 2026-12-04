# Gate E — Nidhi Secured Lending, Gold & Liens Evidence (Updated with PR #4 Integration)

**Status:** Server-authoritative policy/quote engine, LTV/tenure/rate caps, reducing-balance schedule, Developer 1 atomic ledger integration (`postNidhiLoanFundingInTx` / `planNidhiPosting('loan_funded')`), MySQL integration test coverage (`tests/e2e-business/nidhiDeveloper2.test.ts`), and CI registration implemented on `feat/nidhi-v2-developer2`. Live loan sanction/disbursal remains disabled (`executionAllowed: false`) pending signed product/collateral policies, CA interest/NPA schedules, and live operational UI screens for sanction/vault/auction.

## Implemented & Verified Artifacts

| Requirement | Implementation | Notes |
|---|---|---|
| `08 §1–2` Server-authoritative facts | `quoteNidhiSecuredLoanFromServer()` (`lib/nidhi/lending.ts`) | Queries scoped `Customer`, `Loan` exposure, `GoldLoanCollateral`/`PropertyCollateral`, and approved `NidhiPolicyVersion.sourceRegister`; never trusts client `memberStatus`, limits, or valuation age. |
| `08 §3–4` Reducing balance & Rule 16 cap | `computeNidhiMonthlySimpleInterest()`, `buildNidhiReducingBalanceSchedule()` | BigInt-paise equal-month accrual (`₹100,000 @ 14.75% -> ₹1,229.17`, `₹90,000 -> ₹1,106.25`), Rule 16 cap (`highestDepositRatePct + 7.5%`). |
| `08 §5` Collateral LTV & FD lien rules | `validateNidhiSecuredLoanPolicy()` | Gold max `80%` LTV & `<=12` months; Property max `50%` LTV & `<=84` months; FD maturity >= loan maturity & concurrent pledge check. |
| `08 §6` Developer 1 atomic ledger integration | `buildNidhiLoanFundingDraft()`, `postNidhiLoanFundingInTx()` | Delegates to `planNidhiPosting('loan_funded')`, `nidhiPostingIntentRef()`, and `postNidhiSandboxEventInTx()` (`lib/accounting/nidhiLedger.ts`). |
| `08 §7` Guarded Quote API & CI | `POST /api/v1/nidhi/loans/quote`, `tests/nidhiGateE.test.ts`, `tests/e2e-business/nidhiDeveloper2.test.ts` | Registered in `package.json` (`test:nidhi-gates` in `test:ci`) and `.github/workflows/build-apk.yml`. |

## Pending Dependencies & Blockers
1. Signed product, collateral, and vault dual-control policies.
2. Written CA/CS approval for interest conventions, late-charge rules (`14.75% -> 15.75%`), and Rule 20 provisioning schedule.
3. End-to-end sanction, gold vault packet, FD database lien locking (with Developer 1 Gate D tables), and full web sanction UI.
