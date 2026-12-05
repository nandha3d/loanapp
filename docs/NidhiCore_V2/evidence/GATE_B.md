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

Use a fresh, empty loopback database named `nidhi_sandbox_*` with the local Nidhi edition variables. Load the pre-governance schema in the scratch database and apply all three Nidhi migrations in order with Prisma. The accounting migration uses MySQL triggers. `prisma db push` alone does not install them. Generate the Prisma client from the current schema.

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

## PR #4 merge review

Tested implementation commit `c99c7e1d0f8ae0edc59961fc6226536a2d67772e` on 4 December 2026.

| Command | Result |
|---|---|
| `prisma db push --schema <pre-governance-schema> --skip-generate`, then `prisma db execute --schema prisma/schema.prisma --file <migration.sql>` | Applied `20261203170000_nidhi_policy_governance`, `20261204110000_nidhi_financial_ledger` and `20261204120000_nidhi_outbox_claims` in order on fresh EnvKit MySQL 8.4.4 databases. The pre-governance schema came from `0c1a8569`. |
| `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code`, `npm run db:validate` and `prisma generate` | No schema difference. Validation and generation passed. |
| `npm run test:e2e-nidhi-ledger` | Eight passed, including expired decisions, maker deactivation, changed amounts before posting, independent journal identities, receipt and payout statement matching, compensating reversals, competing outbox claims and retry, and 32 collection postings. |
| `npm run test:ci`, `npm run test:full-regression`, `npm run test:calc`, `npm run typecheck`, and targeted `eslint` | Passed. All 185 calculation cases passed. Full regression ran against a separately seeded EnvKit database. The optional HTTP checks passed in a separate loopback run. |
| `TEST_DATABASE_URL=<disposable-local-db> npm run test:e2e-loans` | Nine passed, including active origination, one balanced branch-scoped journal, generated instalments, approval and rejection, and agent self-approval denial. Two harness cases remain explicitly skipped for web-only package creation and edits after financial activity. |
| `git grep -n -E <ledger-entry-points> -- app instrumentation.ts proxy.ts scripts .github` | No route, bootstrap or job imports. Production-mode calls are rejected before opening a transaction. |

The retired origination integrity suite exercised removed hire-purchase and gold code. Retained microlending still has server-calculation, contract numbering, origination transaction, funding and float, posting, and repayment coverage. The interest-only suite retains the repayment, outstanding principal, and foreclosure tests.

The maker's immutable reference binds the scoped source, date, matrix and normalized posting, or the original event for a reversal. The checker revalidates the maker and policy while holding the tenant lock. Statement evidence is independently matched for every bank movement. The outbox lease prevents simultaneous claims before expiry. A receiver must deduplicate by financial event ID after an expired lease or an ambiguous acknowledgement.

## Automated review follow-up

Tested implementation commit `755ab7cddc237733c598e614c9e05008e910f271` on 4 December 2026.

| Finding or check | Actual result |
|---|---|
| Payable reconciliation and period close | The ledger suite verified independently sourced movements for interest, matured principal, unclaimed balances and withholding. Missing or mismatched movements hold the branch day. A clean pre-change report could not close the period until reconciliation was rerun. |
| Current maker authorization | The ledger suite revoked a close maker's active status and a reopen maker's branch authorization after submission. Approval failed in both cases and each period kept its existing state. |
| `npm run test:full-regression` | Exit 0 on EnvKit MySQL 8.4.4. Included the retained finance and authentication suites, mobile contract and role checks, and the migrated-ledger CI command. Three optional HTTP cases were skipped because `E2E_BASE_URL` was unset. |
| `npm run test:ci:nidhi` via full regression | Applied all three foundation migrations to the pre-governance schema on a separate empty MySQL database. Prisma generated and validated the current schema and reported zero drift. All eight ledger integration tests passed with zero skipped. The Android PR workflow runs the same command with a dedicated MySQL schema. |
| `npm run test:calc`, `npm run typecheck`, and ESLint on the four changed TypeScript files | 185/185 calculation cases before and after. Typecheck and lint passed. |
| `git grep -n -E 'postNidhiSandboxEvent\|approveNidhiPeriodChange\|runNidhiLedgerTransaction' -- app instrumentation.ts proxy.ts .github` | No application, startup or workflow call sites found. The MySQL integration suite verified the production guard. |
| Developer 2 schema and adapter review | Reviewed all 13 proposed models. The three posting wrappers use the common ledger and intent builder in source. The independent Developer 2 integration run stopped during policy fixture setup, so adapter execution remains unverified. See [shared schema review](SHARED_SCHEMA_REVIEW.md) for proposed model reuse, migration sequence and synchronization dependencies. |

## Outstanding decisions

- The CA must provide the effective-dated posting matrix with approved accounts, recognition timing, withholding, provisions, reversals, and suspense and interbranch treatment.
- The CA and product owner must sign reproducible calculation examples for rates, day count, paise rounding, residuals, backdating, premature closure and settlement.
- The company secretary must confirm statutory applicability, legal entity and branch status, member eligibility, operating and collection permissions, and evidence for any configured exceptions. Authoritative subledger, bank and notification adapters need their own acceptance checks.
- Independent Developer 2 review is required for PR #4. The sandbox-only switch and disabled live financial capabilities remain in force.
