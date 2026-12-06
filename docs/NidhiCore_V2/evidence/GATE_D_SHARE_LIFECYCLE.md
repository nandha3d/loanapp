# Share certificates, transfers, exit and dividends (06_SHARE_LIFECYCLE)

Branch `feature/nidhi-share-lifecycle` implements specification `Developer_1/06_SHARE_LIFECYCLE.md`.

## Delivered contracts and schema

- **Migration**: `prisma/migrations/20261205140000_nidhi_share_lifecycle/migration.sql` adds `nidhi_share_certificates`, `nidhi_share_transfers`, `nidhi_member_exits`, and `nidhi_dividend_declarations` with immutability triggers (`IMMUTABLE_NIDHI_SHARE_CERTIFICATE`, `IMMUTABLE_NIDHI_SHARE_TRANSFER`, `IMMUTABLE_NIDHI_MEMBER_EXIT`).
- **Ledger posting**: Added `dividend_payable` and `retained_earnings` in `lib/accounting/postingKeys.ts` and `dividend_declared` / `dividend_paid` in `lib/accounting/nidhiPostingPlan.ts`.
- **Share lifecycle engine (`lib/nidhi/membership/shareLifecycle.ts`)**: `issueOrReprintNidhiShareCertificate`, `shareTransferIntentRef`, `executeNidhiShareTransfer` (locks both members in sorted `id ASC` order, checks active deposit minimum-holding), `executeNidhiMemberExit` (blocks on active deposits, reservations, pending payouts, or active loans), `declareNidhiDividend` (validates statutory cap & distributable profit, posts `dividend_declared`), and `listNidhiShareLifecycle`. Updated `nidhiMemberShareCount` (`lib/nidhi/membership/members.ts`) to include executed `NidhiShareTransfer` deltas while preserving `NIDHI_SHARE_ALLOTMENT_MUST_REVERSE_FIRST`.
- **Scoped web UI & API**: `GET /api/v1/nidhi/share-lifecycle` and `/nidhi?view=share-lifecycle` (`app/nidhi/page.tsx`) in all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## Verification

The [corrective review](./V3_DEVELOPER_1_CORRECTIVE_REVIEW.md) records the latest acceptance status and signed dependencies.

- Verified `npm run typecheck`, `npm run i18n:check`, and 12-migration SQL apply with zero drift + `test:e2e-nidhi-ledger` (19/19) on `nidhi_sandbox_ci`.
- **Open blockers**: Production financial execution remains disabled; CS/CA approved share forms, Rule 8 transfer applicability, exit/transmission legal forms, and board dividend declarations are required before live activation.

## Sandbox dividend payment workbench

The maker selects an unpaid member entitlement in the declaring branch and records the documented synthetic withholding amount and evidence hash. The checker reviews the exact gross, tax and net, approves with the matching maker decision and can download the synthetic bank artifact. The ledger service verifies the beneficiary and exact debit evidence before confirming. An approved bank return restores the liability. The sandbox still requires the existing policy decision service for decisions and the offline ledger service for confirmation and returns.

Cross-branch entitlements remain outstanding until an interbranch posting treatment is approved. Share redemption still requires signed CS/legal rules, a CA posting matrix and verified return-of-capital evidence. Automatic tax determination for dividends requires signed tax rules and disclosure of the configured treatment.
