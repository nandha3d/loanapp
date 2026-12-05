# Gate E — Nidhi secured lending, gold and lien evidence

**Status:** Sandbox evidence checks and shared ledger adapters are available. The secured-lending quote stays blocked pending approved lending terms and collateral evidence. Operational sanction, disbursement, repayment, NPA, closure, custody and release remain incomplete.

## Implemented & Verified Artifacts

| Requirement | Implementation | Notes |
|---|---|---|
| 08 §1–2 and §5 evidence | Shared member and FD account services | The scoped server read requires an approved member, an unexpired fully funded FD owned by that member, and a valid approved contract snapshot. Gold/property valuations, lending exposure and lien eligibility are pending. |
| `08 §3–4` Reducing balance & Rule 16 cap | `computeNidhiMonthlySimpleInterest()`, `buildNidhiReducingBalanceSchedule()` | BigInt-paise equal-month accrual (`₹100,000 @ 14.75% -> ₹1,229.17`, `₹90,000 -> ₹1,106.25`), Rule 16 cap (`highestDepositRatePct + 7.5%`). |
| `08 §5` Synthetic collateral examples | `validateNidhiSecuredLoanPolicy()` | Gold max `80%` LTV & `<=12` months; Property max `50%` LTV & `<=84` months; FD maturity >= loan maturity & concurrent pledge scenario in pure tests. A persisted lien is still required. |
| `08 §6` Developer 1 atomic ledger integration | `buildNidhiLoanFundingDraft()`, `postNidhiLoanFundingInTx()` | Delegates to `planNidhiPosting('loan_funded')`, `nidhiPostingIntentRef()`, and `postNidhiSandboxEventInTx()` (`lib/accounting/nidhiLedger.ts`). |
| `08 §7` Guarded Quote API & CI | `POST /api/v1/nidhi/loans/quote`, `tests/nidhiGateE.test.ts`, `tests/e2e-business/nidhiDeveloper2.test.ts` | Registered in `package.json` (`test:nidhi-gates` in `test:ci`) and `.github/workflows/build-apk.yml`. |

## Pending Dependencies & Blockers
1. Signed product, collateral, and vault dual-control policies.
2. Written CA/CS approval for interest conventions, late-charge rules (`14.75% -> 15.75%`), and Rule 20 provisioning schedule.
3. End-to-end sanction, gold vault packet, FD database lien locking (with Developer 1 Gate D tables), and full web sanction UI.

## Authoritative member and FD evidence on 5 December 2026

Implementation 7482cf126bd7c027ce86b076815845fc3be764d2 is based on Developer 2 integration PR #10. Staff can check the current member and an optional owned, funded FD in the existing Operations & Compliance workbench. The service reuses the shared membership and deposit services and verifies current reviewer authority. FD principal is computed from scoped, unreversed contributions. The web response shows evidence and an approval-pending status, without reserving an FD or quoting a loan. The existing quote API now distinguishes missing member or FD evidence from missing approved lending terms.

- Full combined regression passed on EnvKit MySQL 8.4.4. Two empty schemas loaded the pinned SQL baseline and all seven Nidhi SQL migrations. Prisma validated both schemas with zero drift. All 15 ledger tests and the Developer 2 MySQL scenario passed.
- The new MySQL test checks approved membership, exact funded FD evidence, wrong-branch denial, RD rejection as collateral evidence, the quote hold and zero new financial events. Existing immutability and RD/share regression tests passed.
- The 16 gate tests, security tests, 185 calculation cases, typecheck, targeted ESLint and six-language localization passed. The optional live HTTP checks skipped without E2E_BASE_URL.
- Playwright in Edge verified the checker workbench at 390 px. It showed the synthetic FD's ₹100,000.00 posted principal with the awaiting-approval status. An unknown FD displayed the localized evidence error.
- A live loopback smoke test authenticated the synthetic staff bearer. The exact FD remained blocked at 422 pending approved terms, wrong-branch and unknown FD requests returned 404, and an anonymous request returned 401.

This slice makes no schema changes. Signed loan and collateral terms, persisted lien and valuation controls, sanctioned terms, authorized funding, servicing, NPA, closure and collateral release remain outstanding. Production financial execution stays disabled.


## V3 B1 Execution Additions (`07_SECURED_LOAN_EXECUTION.md`, 5 December 2026)
- Added `readAuthoritativeHighestDepositRate()`, `buildNidhiLoanSanctionIntent()`, `sanctionNidhiSecuredLoanInTx()`, `fundNidhiSecuredLoanInTx()`, `classifyNidhiLoanNpa()`, and `settleNidhiSecuredLoanInTx()` in `lib/nidhi/lending.ts`.
- Added `/nidhi/loans` (`app/nidhi/loans/page.tsx`) in all 6 locales (`i18n/{en,ta,hi,te,kn,ml}.ts`), allowlisted in `lib/nidhi/edition.ts`.
- Production capability `loanOrigination` remains `false`; `quoteNidhiSecuredLoanFromServer()` remains guarded (`NIDHI_LENDING_TERMS_AND_COLLATERAL_APPROVAL_REQUIRED`).
