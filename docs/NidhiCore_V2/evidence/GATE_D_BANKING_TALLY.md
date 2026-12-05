# Corporate bank export, settlement reconciliation and Tally (05_BANK_EXPORT_RECONCILIATION_TALLY)

Branch `feature/nidhi-accounting-banking` implements specification `Developer_1/05_BANK_EXPORT_RECONCILIATION_TALLY.md`.

## Delivered contracts and schema

- **Migration**: `prisma/migrations/20261205130000_nidhi_banking_tally/migration.sql` adds `nidhi_bank_export_batches`, `nidhi_bank_split_mappings`, and `nidhi_tally_export_manifests` with `BEFORE UPDATE` / `BEFORE DELETE` immutability triggers (`IMMUTABLE_NIDHI_BANK_EXPORT`, `IMMUTABLE_NIDHI_BANK_SPLIT`, `IMMUTABLE_NIDHI_TALLY_MANIFEST`).
- **Banking & Tally engine (`lib/nidhi/banking/bankReconciliation.ts`)**: `exportNidhiBankPayoutFile` (idempotent SHA-256 export with `NOT_FOR_BANK_UPLOAD_SYNTHETIC_SANDBOX_ONLY` header, never marks `PAID` on export), `recordNidhiBankSplitMapping` (enforces exact sum === `BankStatementLine.debit`), `exportNidhiTallyManifest` (reuses `generateTallyXml` in `lib/accounting/tallyExport.ts` with immutable voucher/event manifest and `totalDebit === totalCredit`), and `listNidhiBankAndTallySummaries`.
- **Scoped web UI & API**: `GET /api/v1/nidhi/banking` and `/nidhi?view=banking` (`app/nidhi/page.tsx`) in all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`).

## Verification

The [corrective review](./V3_DEVELOPER_1_CORRECTIVE_REVIEW.md) records the latest acceptance status and signed dependencies.

- Verified `npm run typecheck`, `npm run i18n:check`, and 11-migration SQL apply with zero drift + `test:e2e-nidhi-ledger` (18/18) on `nidhi_sandbox_ci`.
- **Open blockers**: Live corporate bank file format, bank SFTP/API credentials, and customer Tally sandbox import verification remain blocked pending client/CA/bank signoff; live adapters remain disabled.
