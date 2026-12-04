# Gate B money and accounting evidence

**Status:** Offline ledger and accounting controls implemented for synthetic verification. Gate B sign-off remains open for the CA-approved posting matrix and golden examples. Production financial actions remain disabled. Review takes place in [PR #4](https://github.com/nandha3d/loanapp/pull/4) targeting `nidhi-care`.

## Existing accounting boundaries

| Flow | Reuse and constraints |
|---|---|
| Loan origination | Existing `postLoanOrigination` keeps its caller-owned transaction and plan gate. The older `autoPostLoanDisburse` uses the same dedup key for the same loan. Nidhi uses the shared key registry, journal schema and balance updater. |
| Collections and settlement | Existing `settleAgentCashInTx` owns float and verified cash-book writes. Its supplemental GL callback runs after commit. A future Nidhi caller must use the shared collection/float engine and call the Nidhi posting boundary in the same transaction. Mixed-receipt fixtures record one cash-book entry. |
| Branch and module | Journals and financial events require the legal entity, module, and active branch. Account definitions and the balance cache remain tenant-wide. Branch reconciliation reads scoped journal lines and independent branch evidence. |
| Periods and banks | Reuses `AccountingPeriod`, `AccountingApproval`, `PeriodLock`, and existing bank statement matches. The guarded paths coordinate through the tenant lock. Bank settlement is matched before commit against a unique, scoped statement line. |

## Requirement trace

| Section 03 requirement | Implemented and verified with synthetic evidence | Release dependency |
|---|---|---|
| 1. Money and dates | `prepareDecimalJournal` validates canonical INR strings, one positive side per line, equal totals and `DECIMAL(18,2)` range. Exact values go to MySQL and Tally. Strict India calendar dates select the accounting month. | CA-approved rate, day-count and rounding conventions for each product and version. |
| 2. Atomic source and posting boundary | `postNidhiSandboxEventInTx` uses existing journal models and one typed event key per entity and module. It binds the request hash to the source, policy decision, matrix and allocations. Same input replays. Changed input conflicts. Financial event, journal, balance, cash entry, bank match and outbox changes commit together. The caller owns product subledger changes and the outer transaction. | Attach the member, deposit, loan, and payout subject foreign keys as those product models and commands enter service. The foundation uses synthetic subject references. |
| 3–4. Chart and posting templates | The explicit sandbox matrix binds version, accounts and candidate rules by hash. Synthetic templates cover FD and RD receipts, share subscription and allotment, secured loan funding and repayment, mixed receipts, deposit interest accrual, payout and capitalization, maturity and unclaimed liability, handover, and branch clearing. Payout or funding requires matching bank evidence. | CA-approved names, account codes, recognition timing, withholding, provisioning and suspense controls. Production remains off without this evidence. |
| 5. Reversals and periods | MySQL protects linked event, journal, lines, cash entry and bank match. One compensating event can reverse the original. A bank-confirmed event needs separate return evidence. An offsetting branch transfer clears authorized in-transit cash. Period close and reopen require separate maker and checker review, and closure rejects held or stale reporting dates. | Signed interbranch and period accounting policies, including any fiscal-year closing entries. A matched transfer requires a new authorized compensating transfer for both branches. |
| 6. Reconciliation and reporting | `reconcileNidhiLedgerDay` checks every event against its linked GL lines, cash or bank evidence, and independent dated book controls. Reports carry source references and exact totals. A discrepancy holds the affected branch date. `reconcileNidhiBranchPair` compares independently authorized legs and shows cash still in transit. Posting outbox delivery retries after commit using the event ID. | Connect authoritative deposit, share, loan, teller and bank feeds as those workflows are implemented. Schedule the daily check and configure finance notifications after release authorization. The sandbox has no scheduled job or live notification sender. |

The acceptance matrix is a synthetic fixture. It records one possible set of recognitions from the specification and supplies no statutory or client approval. Keep signed CA material outside Git. Record the approved mapping version, evidence digest, effective dates, product rounding examples, and sign-off before connecting live commands.

## Reproduction

Use a fresh, empty loopback database named `nidhi_sandbox_*` with the local Nidhi edition variables. Load the pre-governance schema in the scratch database and apply both Nidhi migrations in order with Prisma. The accounting migration uses MySQL triggers. `prisma db push` alone does not install them. Generate the Prisma client from the current schema.

Run `npm run test:e2e-nidhi-ledger` once on the empty database. The suite seeds synthetic identities, accounts, approved policy evidence, and statement rows. It leaves data for inspection. Configure the sandbox matrix only for synthetic execution.

## Validation

| Check | Result |
|---|---|
| `npm run test:calc` | 185/185 before and after. |
| `npm run test:money-core` and `npm run test:accounting-export-boundary` | Passed on the combined `nidhi-care` tree. The money suite covers retained microlending, shared accounting and Nidhi journal behavior after the module removal. |
| `npm run test:nidhi-gate-a` | 4 passed. |
| `npm run test:nidhi-journal` | 6 passed, including scoped reversal and synthetic maturity and payout totals. |
| Additive migration, schema diff and `npm run test:e2e-nidhi-ledger` | 8 passed. Both Nidhi migrations applied to the prior schema on disposable EnvKit MySQL 8.4.4. Prisma reported no schema differences. The integration suite checks authorization and scope, replays and rollback, immutable reversals, independent period approval, reconciliation holds, recoverable outbox delivery, exact Tally output, bank evidence, branch clearing, and a 32-post collection batch. |
| Type-check and targeted lint | Passed. |
