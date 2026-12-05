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

## Developer 2 review follow-up

On 5 December 2026, the original stack accepted a backdated ₹100 RD contribution after an earlier accrual was posted. The paid principal for that accrual interval doubled, while the already posted ₹0.06 remained unchanged. The receipt quote and the in-transaction posting now reject a value date before an affected, unreversed accrual cutoff. A previously completed receipt still replays, and a receipt on the cutoff remains eligible because the accrual excludes that date.

Use `postNidhiRecurringReceiptInTx(tx, actor, matrix, input, decisionId)` when combining branch-cash RD posting with teller and receipt records. The service locks and checks scope, current authority, the immutable allocation intent and the entity ceiling inside the caller's transaction. Use `postNidhiRecurringReceipt` for a standalone posting. Both paths share the same implementation. Neither grants a new payment mode or exposes a financial HTTP write.

The fresh EnvKit MySQL 8.4.4 run applied seven migrations with zero drift and passed all 14 tests. The regression simulates a teller rollback after the RD write and verifies that the contribution, journal event and allocation roll back. Another regression confirms that an approval made before posting the accrual cannot subsequently authorize the backdated receipt.

## Synchronized stack verification

The RD implementation tree at `be8732ae` includes both foundation `ff39da5b` and the membership fix `1054f508` in its ancestry. On 5 December 2026, `npm run test:full-regression` passed on this tree with seven real SQL migrations, zero Prisma drift and 14 of 14 MySQL tests. The same run exercised denial of a refund while the related shares stand allotted, denied a backdated receipt that would invalidate a posted accrual, and verified the caller-owned RD receipt rollback. All 185 calculation cases passed. Optional live HTTP cases were skipped because `E2E_BASE_URL` was unset.
