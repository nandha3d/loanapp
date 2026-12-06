# FD/RD settlement, premature closure, renewal and MIS (03_SETTLEMENT_CLOSURE_RENEWAL)

Branch `feature/nidhi-settlement-closure` implements specification `Developer_1/03_SETTLEMENT_CLOSURE_RENEWAL.md` on top of merged PR #9 (`listNidhiMaturities`), PR #10 (`nidhiDeveloper2`), and Step A1 (`02_ACCRUAL_CORRECTIONS`).

## Delivered contracts and schema

- **Migration**: `prisma/migrations/20261205110000_nidhi_settlement_closure/migration.sql` adds `nidhi_deposit_reservations` (unique active encumbrance `active_account_id`) and `nidhi_deposit_settlements` with immutability triggers (`IMMUTABLE_NIDHI_DEPOSIT_RESERVATION`, `IMMUTABLE_NIDHI_DEPOSIT_SETTLEMENT`).
- **Shared FD lien & settlement-lock contract (`lib/nidhi/deposits/accountLocks.ts`)**: Canonical lock ordering (`lockSandboxLedger` -> `lockNidhiMemberAndDeposits` sorted `id ASC` -> `openSandboxLedgerPeriod`) and reservation helpers (`assertNidhiDepositUnencumberedInTx`, `reserveNidhiDepositInTx`, `activateNidhiDepositLienInTx`, `releaseNidhiDepositReservationInTx`) shared with Developer 2 (`07_SECURED_LOAN_EXECUTION`).
- **Settlement & renewal engine (`lib/nidhi/deposits/settlement.ts`)**: `getNidhiDepositPositionInTx`, `quoteNidhiSettlement`, `nidhiSettlementApprovalIntentRef`, `executeNidhiSettlementInTx`, `settleNidhiMaturityPayoutInTx`, `executeNidhiDepositRenewalInTx`, and `listNidhiSettlements`. Preserves PR #9's `listNidhiMaturities` (`lib/nidhi/deposits/maturities.ts`) while including Step A1 accrual revisions in `recognizedGrossAccrual`.
- **Ledger posting**: Added `deposit_renewal_transfer` (`matured_payable -> fd_liability`, `command: 'renewDeposit'`) in `lib/accounting/nidhiPostingPlan.ts`.
- **Scoped web UI & API**: `GET /api/v1/nidhi/settlements` and `/nidhi?view=settlements` (`app/nidhi/page.tsx`) in all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## Verification

The [corrective review](./V3_DEVELOPER_1_CORRECTIVE_REVIEW.md) records the latest acceptance status and signed dependencies.

- Verified `npm run test:ci:nidhi` on fresh `nidhi_sandbox_ci` (9 SQL migrations, zero Prisma drift, all ledger/maturity/settlement/renewal/lien tests passing).
- **Open blockers**: Production financial execution remains disabled; signed CA/CS/client early-closure, deceased-claim, and tax withholding rules are required before live activation.

## Unclaimed maturity claim

The sandbox can pay an unclaimed maturity to the verified original depositor. The claim decision binds the scoped member and settlement, document hash, value date, amount and exact bank statement line. The transaction consumes the unclaimed payable and reservation, posts the bank debit, and closes the account. Duplicate confirmations share one posting. Deceased and disputed claims, settlement withholding and excess-interest recovery remain under review pending approved rules and evidence.
