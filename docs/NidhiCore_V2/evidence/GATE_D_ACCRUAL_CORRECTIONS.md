# Compensating accrual correction engine (02_ACCRUAL_CORRECTIONS)

Branch `feature/nidhi-accrual-corrections` implements specification `Developer_1/02_ACCRUAL_CORRECTIONS.md`.

## Delivered contracts and schema

- **Migration**: `prisma/migrations/20261205100000_nidhi_accrual_corrections/migration.sql` adds `nidhi_deposit_accrual_corrections` and `nidhi_deposit_accrual_revisions` with `BEFORE UPDATE` and `BEFORE DELETE` immutability triggers (`IMMUTABLE_NIDHI_ACCRUAL_CORRECTION`, `IMMUTABLE_NIDHI_ACCRUAL_REVISION`).
- **Existing guards preserved**: `quoteNidhiDepositAccrual` and `postNidhiDepositAccrual` (`lib/nidhi/deposits/accrual.ts`), `quoteNidhiRecurringReceipt` and `postNidhiRecurringReceipt` (`lib/nidhi/deposits/recurring.ts`), and `reverseNidhiSandboxEventInTx` (`lib/accounting/nidhiLedger.ts`) continue to reject ordinary backdated receipts, reversals, or out-of-order/reversed accruals with `NIDHI_DEPOSIT_ACCRUAL_ADJUSTMENT_REQUIRED`.
- **Correction workflow**: `quoteNidhiAccrualCorrection`, `nidhiAccrualCorrectionIntentRef`, `executeNidhiAccrualCorrectionInTx`, `executeNidhiAccrualCorrection`, and `listNidhiAccrualCorrections` (`lib/nidhi/deposits/accrualCorrections.ts`) compute exact net deltas across all impacted cutoffs, lock the deposit account (`FOR UPDATE`), verify open period (`openSandboxLedgerPeriod`), block paid-interest adjustments without signed policy (`NIDHI_ACCRUAL_PAID_ADJUSTMENT_BLOCKED`), and atomically post child receipt/reversal + net accrual adjustment (`interest_accrued` or `interest_accrual_reduction`) + immutable correction/revision rows.
- **Scoped web UI & API**: `GET /api/v1/nidhi/accrual-corrections` and `/nidhi?view=accrual-corrections` (`app/nidhi/page.tsx`) expose the localized (all 6 locales) correction queue and revision counts to appointed sandbox reviewers without a generic accrual edit action.

## Verification

- `npx prisma validate` and 8-migration SQL apply to fresh `nidhi_sandbox_ci` with `prisma migrate diff --exit-code`: zero drift.
- `npm run typecheck`, `npm run i18n:check`, `npm run test:nidhi-gate-a` (4/4), `npm run test:nidhi-journal` (6/6), and `npm run test:e2e-nidhi-ledger` (14/14 on freshly migrated `nidhi_sandbox_ci`) passed.
- Verified RD regression (₹100 -> ₹0.06, approved backdated ₹100 -> net +₹0.05 = ₹0.11 effective), `CONTRIBUTION_REVERSAL` (-₹0.05 -> ₹0.06 effective), `REPOST_REVERSED_ACCRUAL` (revision 3 after reversed base accrual), idempotency, stale quote, closed period, unauthorized actor, and immutability triggers.
- **Open blockers**: Production financial execution remains disabled; signed CA/client interest & paid-interest adjustment policy required before live activation.
