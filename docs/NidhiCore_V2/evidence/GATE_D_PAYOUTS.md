# Interest payout obligations, withholding and batch processing (04_PAYOUTS_WITHHOLDING)

Branch `feature/nidhi-interest-payouts` implements specification `Developer_1/04_PAYOUTS_WITHHOLDING.md`.

## Delivered contracts and schema

- **Migration**: `prisma/migrations/20261205120000_nidhi_payouts_withholding/migration.sql` adds `nidhi_withholding_policies`, `nidhi_payout_batches`, `nidhi_payout_obligations`, and `nidhi_payout_attempts` with immutability triggers (`IMMUTABLE_NIDHI_WITHHOLDING_POLICY`, `IMMUTABLE_NIDHI_PAYOUT_OBLIGATION`, `IMMUTABLE_NIDHI_PAYOUT_ATTEMPT`) and `active_obligation_id` uniqueness.
- **Payout & withholding engine (`lib/nidhi/payouts/payoutEngine.ts`)**: `proposeNidhiWithholdingPolicy`, `approveNidhiWithholdingPolicy`, `computeEntityWithholdingInTx` (entity-wide PAN/member aggregate across branches), `previewNidhiPeriodicPayouts`, `createNidhiPayoutBatch`, `nidhiPayoutBatchIntentRef`, `approveNidhiPayoutBatch`, `confirmNidhiPayoutAttemptInTx`, `recordNidhiPayoutReturnInTx`, and `listNidhiPayoutBatches`.
- **Ledger posting**: Added `tds_remitted` in `lib/accounting/nidhiPostingPlan.ts` and reused `interest_paid` (`interest_payable -> bank_account` + `tds_payable`).
- **Scoped web UI & API**: `GET /api/v1/nidhi/payouts` and `/nidhi?view=payouts` (`app/nidhi/page.tsx`) in all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## Verification

The [corrective review](./V3_DEVELOPER_1_CORRECTIVE_REVIEW.md) records the latest acceptance status and signed dependencies.

- Verified `npm run typecheck`, `npm run i18n:check`, and 10-migration SQL apply with zero drift + `test:e2e-nidhi-ledger` (17/17) on `nidhi_sandbox_ci`.
- **Open blockers**: Production financial execution remains disabled; signed CA withholding rules and real corporate banking formats (05) are required before live activation.
