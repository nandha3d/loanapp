# Gate D recurring-deposit accounts

Monthly and daily contributions use the approved product version's calendar. The account approval creates an immutable schedule. Receipt posting allocates the exact principal by due date and checks the approved rules for partial, late and advance payments. Contribution, allocations and the shared ledger event commit together. A separately approved reversal leaves those records intact and restores the due amount. A contribution that affected a posted accrual requires an accrual correction first.

| Verification | Actual result on 4 December 2026 |
|---|---|
| `npm run test:full-regression` | Passed on EnvKit MySQL 8.4.4. The migrated ledger suite applied seven migrations with zero schema drift. All 13 tests passed. Optional live HTTP checks require `E2E_BASE_URL`. |
| RD lifecycle | Verified a 365-day ₹100 schedule, leap-year month end, exact present and future allocation, partial receipt, duplicate and concurrent replay, excess rejection and reversal. The share and FD regression cases also passed. |
| `npm run test:calc`, `npm run typecheck`, targeted ESLint and `npm run i18n:check` | Passed. Calculation tests passed 185/185 and six-locale consistency passed. |
| Flutter analysis and workspace widget tests | Passed. The 320 px fixture opened the RD schedule and displayed the server-provided posted principal and remaining amount. |

The tested implementation was `b83c29389c7e3ce5660cb267c81f80afcf19758c`. Playwright in Edge verified RD principal, the remaining installment balance, second-page navigation, anonymous API denial and 320 px rendering against the migrated database.

The synthetic posting service uses existing branch cash. Bank and field RD collection, automated reconciliation and maturity settlement need signed procedures and coordination with the corresponding collection and settlement work. Staff mutation screens, statutory documents and live execution remain gated by the approved API and client sign-offs.
