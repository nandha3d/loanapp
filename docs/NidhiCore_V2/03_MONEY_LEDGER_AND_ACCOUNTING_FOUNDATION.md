# 03 — Money engine and accounting foundation

**Depends on:** 01–02. **Output:** common posting boundary for shares, deposits, loans, payouts and collection allocations.

## Reuse and changes

Inspect `prisma/schema.prisma` models `Account`, `JournalEntry`, `JournalLine`, `AccountBalance`, `AccountingPeriod`, `PeriodLock`, `Payment`, `PaymentAllocation`, `AccountEntry`, `WalletTransaction`; `lib/accounting/autoPost.ts`, `originationPosting.ts`, `postingKeys.ts`, `balances.ts`, `seedDefaultCoA.ts`, `lib/paymentService.ts`, `lib/wallet.ts`, `lib/repayments.ts`. Existing journals have Decimal columns and dedup keys. Some loan services use `Number`/`Math.round`; do not copy these for Nidhi money. Existing wallets are internal agent cash float, not member deposit accounts or a regulated wallet.

## Steps

1. Document existing posting flows, transaction ownership, duplicate posting paths and branch/appType boundaries. Choose one canonical ledger posting service, extending existing journal engine, not an independent general ledger. Define `Money` as validated fixed-precision Decimal, serialize strings, reject excessive precision, negative values except explicit reversal, NaN and unbounded amounts. Choose approved money scale (paise) and higher intermediate rate precision; explicit rounding at posting boundary and residual handling. Use `Asia/Kolkata` business date with existing `lib/businessTime.ts`; persist UTC timestamps separately. Agree day-count/rounding conventions per product and version.
2. Introduce stable source type/ID/event sequence and deterministic unique posting key, scoped by legal entity and application. Schema proposals: `FinancialAccountRef` (typed FK to deposit or loan; exactly one link, check via DB and service), `FinancialEvent`, `PostingLink`, `OutboxEvent`; reuse existing models where they satisfy invariants. Journal and subledger update in same DB transaction; never invoke another independent transaction inside collection. Lock account and ledger capacity rows consistently; retry deadlocks safely with same idempotency key. Duplicate same payload returns original result; changed payload with same key returns conflict.
3. Create approved chart-of-accounts mapping: agent cash, branch cash, settlement bank, loan principal/interest receivable, FD and RD liabilities, interest payable, matured payable, unclaimed amounts, withholding tax payable, share subscription pending allotment, equity capital, deposit interest expense, loan interest income, provisions/allowances, suspense (controlled), interbranch clearing. Distinguish accrued vs realized income and accrued vs capitalized deposit interest.
4. Post financial events with explicit rules: deposit receipt Dr bank/agent cash Cr deposit liability; share subscription Dr bank Cr pending allotment, on allotment Dr pending Cr equity; loan disbursement Dr loan receivable Cr bank; loan repayment Dr cash/bank Cr principal receivable + interest receivable/income as applicable; deposit accrual Dr expense Cr interest payable; payout confirmed Dr interest payable Cr bank and withholding payable; maturity transfers to matured liability then settles; interest capitalization transfers payable to deposit liability without bank movement. Cash handover Dr branch cash Cr agent cash, no extra deposit credit. CA approves exact mapping and recognition timing.
5. Implement period-close, re-open only under approval, reversing journal linked to original, branch transfer with balanced clearing and consolidated elimination. No hard deletes or editable posted ledger entries. Correction uses compensating events; prevent repeated reversals. For bank pending states retain payable or use approved clearing, never pretend payment settled until evidence.
6. Add daily reconciliation job: deposit subledger total vs GL, member equity vs register, loan principal/interest vs ledger, agent float vs cash handovers, bank settlement vs statements, interbranch net zero, journal total debits=credits. On mismatch alert finance and hold affected batch/posting where appropriate. Export source IDs and totals. Never auto-balance with arbitrary suspense.

## Test vectors

- FD ₹100000.00: Dr Bank ₹100000, Cr FD liability ₹100000. RD ₹100: Dr Agent cash, Cr RD liability. Loan ₹2500 with ₹2000 principal and ₹500 interest (illustrative only): correct two credit splits. Combined ₹3600 yields total Dr ₹3600 and three account allocations; cash float updated once.
- Twelve equal monthly payouts for ₹100000 at 10.25% simple annual: total ₹10250.00; if first eleven ₹854.17, last ₹854.13. Product policy must explicitly choose this rounding scheme before use. Avoid cumulative ₹0.04 drift.
- Concurrent duplicate requests, interrupted transaction, period locked, changed idempotency payload, cross-branch account, reversal of reversal, and post-commit notification failure. No double posting or lost financial event.
- Bank cash reconciliation and Tally export boundary regressions pass; stress test high-volume collection.

## Gate

CA-approved posting matrix and golden examples, balanced journals under fault injection, existing money regressions and deterministic tests pass. No monetary UI calculation or external calls inside database transaction.
