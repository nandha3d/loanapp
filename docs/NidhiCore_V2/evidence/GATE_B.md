# Gate B money and accounting evidence

**Status:** Journal precision, reversal preparation and MySQL storage verified on 3 December 2026. Gate B remains open. Production financial actions remain disabled.

## Existing posting boundaries

| Flow | Existing behavior | Nidhi reuse and remaining evidence |
|---|---|---|
| Loan origination | `postLoanOrigination` receives the caller's transaction, checks premium accounting, resolves account overrides and writes the journal and account balance. The caller owns the other operational writes. The older `autoPostLoanDisburse` uses the same dedup key for the same loan. | Reuse the models, transaction ownership, key registry and balance updater. Leave existing originations unchanged. |
| Settlement and collections | `settleAgentCashInTx` owns float and verified cash-book changes inside the caller transaction. `postSettledCollections` then calls `autoPostCollectionEntry`. The supplemental GL uses the persisted `AccountEntry` identifier. | A Nidhi event must use the approved timing and post required subledger and journal updates atomically. The existing after-commit journal callback does not supply this guarantee. |
| Branch and module | Journals can carry the legal entity, module and branch. Account rows and their balance cache are tenant-wide. Historical journal scope can be absent. | Enforce scope from the authenticated branch and source record, and read operational balances from scoped journal lines. Test wrong branch, module and legal entity. |
| Period locks and corrections | Existing accounting records period status and lock events. A reversing journal links to its original and updates the balance cache. | Verify a coordinated transaction lock for posting and period transitions. Define approvals and test reversal of reversal, repeated reversal, closed dates and immutable history. |

## Requirement trace

| Section 03 requirement | Evidence | Remaining work |
|---|---|---|
| 1. Money boundary | `prepareDecimalJournal` accepts canonical non-negative INR strings and returns existing Prisma Decimal values. It enforces the schema's `DECIMAL(18,2)` range, one positive side per line, and exact debit-credit equality. The legacy manual validator is unchanged. | Approve per-product day count and rounding conventions before calculating or posting product amounts. |
| 2. Source keys and atomicity | A disposable MySQL fixture uses `buildDedupKey`, the existing unique index, `JournalEntry`, `JournalLine` and `bumpAccountBalance`. One of two concurrent attempts succeeded. A simulated interruption rolled back the journal and balance changes. | Hook approved financial events and subledgers into a single caller-owned transaction. Add payload conflict and replay, scope and lock checks, outbox and retry tests. |
| 3–4. Chart of accounts and posting rules | Synthetic FD, RD and split receipt amounts verify exact journal equality. Synthetic accounts have fixture-only identifiers. | Obtain the CA-approved posting matrix and golden examples for account mapping and recognition timing. |
| 5–6. Corrections and reconciliation | `prepareDecimalJournalReversal` mirrors exact posted amounts and rejects cross-scope or inconsistent sources, drafts, reversals and previously reversed entries. | Prove transaction-owned, authorized and immutable reversal persistence and period transitions, bank and subledger reconciliation, and Tally boundaries. |

## Test record

| Check | Result |
|---|---|
| `npm run test:nidhi-journal` | 5 passed, covering one-paise imbalance, invalid amounts, journal overflow and scoped reversal preparation. |
| `npm run test:e2e-nidhi-journal` | 1 passed on disposable EnvKit MySQL 8.4.4. Verified exact `9999999999999999.99` round-trip through shared journal and balance columns, unique-index contention, rollback and reversal preparation from stored lines. |
| `npm run test:calc` before and after | 185/185 passed in each run. |
| `npm run test:money-core` in a clean export | All suites passed. The local working tree stops at origination integrity because `lib/autofinance/origination.ts` has a pre-existing deletion. |
| Legacy manual journal validation, targeted ESLint and type-check in a clean export | Passed. |

Run the integration test with a fresh, empty loopback `nidhi_sandbox_*` database. Load the current Prisma schema with `prisma db push --skip-generate` and configure the local Nidhi edition variables. The fixture requires an empty database and leaves synthetic rows for inspection. It does not exercise regulated product workflows or connect to a bank.
