# FD, RD and monthly income maturity forecast

Implementation `ef15f41c8f3d33080ce09a307d4625e129551de2` delivers the read-only forecast portion of specification 17. An appointed sandbox reviewer can select their authorized branch, an India business date, a maturity cutoff and a deposit type. Search accepts an account number, member number or product code. The staff screen and scoped GET endpoint share the same server calculation. The result is ordered by contractual maturity and account ID.

The forecast reads existing funded accounts, original approved product terms, posted contributions and gross accruals. It applies reversals effective on the selected date. Projection uses recorded funding, so future RD contributions remain outside the figure. The scheduled payout date, posted principal, posted gross accrual and projected gross interest are distinct. The monthly income label identifies an FD with monthly payout terms.

## Verification on 5 December 2026

| Check | Result |
|---|---|
| `npm run test:full-regression` | Passed after using the seeded fixture for legacy auth checks. All seven Nidhi SQL migrations applied to empty EnvKit MySQL 8.4.4 with zero Prisma drift and a valid schema. All 15 ledger tests passed. Three optional live HTTP tests skipped with `E2E_BASE_URL` unset. |
| `npm run test:calc` before and after, `npm run test:security`, `npm run typecheck`, `npm run i18n:check` and targeted ESLint | Passed. The calculation suite passed 185 of 185. All six locales passed. |
| Forecast regression | Verified ₹100,000 monthly-income FD with ₹10,250 gross projection, no posted interest on the fixture, exact RD principal after reversal, posted accrual, branch and maker access restrictions, chronological pagination and zero new financial events. |
| Playwright in Edge | Signed into the migrated synthetic sandbox and filtered the maturity screen to the monthly income FD at 390 px. The browser displayed ₹100,000.00 posted principal, ₹0.00 posted accrual and ₹10,250.00 projected interest. Anonymous GET returned 401 and POST returned 404. |
| `npm run build` | The default Turbopack build returned 1 after Google Font download timeouts. The retry with the system CA enabled, Next.js webpack production build and postbuild all passed. |

## Remaining acceptance

This slice uses existing persistent records and adds no migration or financial execution path. The report does not reconstruct historical account state, paid interest, withholding, lien status, or unsettled obligations. Settlement requests, immutable settlement quotes, premature closure, corrections, renewals, bulk payout, bank reconciliation and Tally acceptance need later implementation and signed rules. Client, CA, CS and legal approval remain required for production activation. Flutter work remains deferred.
