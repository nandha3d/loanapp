# NidhiCore Phase 4 — Forward-Safe Migration & Verification Report

- **Branch:** `feature/nidhi-phase4-products` (branched from `integration/nidhi-v4-customer-product` @ `9c02192a`)
- **Migration ID:** `20261216180000_nidhi_phase4_products_lifecycle`
- **Migration SQL:** [`prisma/migrations/20261216180000_nidhi_phase4_products_lifecycle/migration.sql`](../../prisma/migrations/20261216180000_nidhi_phase4_products_lifecycle/migration.sql)
- **Schema Owner:** `prisma/schema.prisma` (`lib/scope.ts` `SCOPED_MODELS` + `MONEY_SCOPED_MODELS`)
- **Verification Date:** `2026-12-16`
- **Production Authorization:** `false` (`NO-GO` — sandbox only)

---

## 1. Additive Schema Changes (Zero Existing Table Mutations)

Phase 4 adds 8 tenant/appType/branch-scoped tables without dropping, altering, or mutating any historical FD/RD, Loan, Share, Nominee, Certificate, or Journal table:

1. `nidhi_savings_scheme_versions` (`NidhiSavingsSchemeVersion`) — effective-dated versioned savings schemes with `cheque_facility_allowed`, `withholding_policy_id`, `disclosure_template_id`, Maker/Checker columns, and `UNIQUE (tenant_id, app_type, scheme_code, revision_number)`.
2. `nidhi_savings_accounts` (`NidhiSavingsAccount`) — canonical member savings accounts with optimistic `version`, `posted_balance`, `uncleared_balance`, `hold_amount`, freeze fields, and `disclosure_acceptance_id`.
3. `nidhi_savings_transactions` (`NidhiSavingsTransaction`) — append-only savings postings with `idempotency_key`, `cleared` state, `reversed_by_tx_id`/`original_tx_id` lineage, and canonical `financial_event_id`/`journal_entry_id`.
4. `nidhi_savings_holds` (`NidhiSavingsHold`) — hold/lien records with SHA-256 `evidence_hash` and release attribution.
5. `nidhi_savings_interest_batches` (`NidhiSavingsInterestBatch`) — idempotent period interest credits (`UNIQUE (tenant_id, app_type, account_id, period_key)`).
6. `nidhi_loan_scheme_versions` (`NidhiLoanSchemeVersion`) — versioned secured lending schemes linked to approved `lending_terms_id`, collateral class, LTV, principal/tenure bounds, and Maker/Checker sign-off.
7. `nidhi_collateral_valuations` (`NidhiCollateralValuation`) — dated physical/FD collateral valuation snapshots with gross market value, haircut, eligible value, and `evidence_hash`.
8. `nidhi_collateral_custody_events` (`NidhiCollateralCustodyEvent`) — immutable dual-custody, movement, discrepancy, release, and disposal event ledger.

---

## 2. MySQL Immutability & Governance Triggers (9 Triggers Installed)

1. `nidhi_sav_scheme_no_update` (`BEFORE UPDATE` on `nidhi_savings_scheme_versions`): blocks self-approval/missing checker on approval (`NIDHI_POLICY_SELF_APPROVAL_DENIED`) and blocks mutation after `approved_at IS NOT NULL` except `status = 'RETIRED'` with `retired_at` (`IMMUTABLE_NIDHI_SAVINGS_SCHEME`).
2. `nidhi_sav_tx_no_delete` (`BEFORE DELETE` on `nidhi_savings_transactions`): blocks all deletes (`IMMUTABLE_NIDHI_SAVINGS_TX`) — verified via raw `DELETE` test in `tests/e2e-business/nidhiPhase4LifecycleDb.test.ts`.
3. `nidhi_sav_tx_no_update` (`BEFORE UPDATE` on `nidhi_savings_transactions`): permits only clearing pending entries (`PENDING -> POSTED`/`REVERSED`) or linking reversals (`POSTED -> REVERSED` with `reversed_by_tx_id`).
4. `nidhi_sav_int_batch_no_update` (`BEFORE UPDATE` on `nidhi_savings_interest_batches`): blocks mutation (`IMMUTABLE_NIDHI_SAVINGS_INTEREST_BATCH`).
5. `nidhi_sav_int_batch_no_delete` (`BEFORE DELETE` on `nidhi_savings_interest_batches`): blocks deletion (`IMMUTABLE_NIDHI_SAVINGS_INTEREST_BATCH`).
6. `nidhi_loan_scheme_no_update` (`BEFORE UPDATE` on `nidhi_loan_scheme_versions`): blocks self-approval and post-approval mutations except clean retirement (`IMMUTABLE_NIDHI_LOAN_SCHEME`).
7. `nidhi_col_val_no_delete` (`BEFORE DELETE` on `nidhi_collateral_valuations`): blocks deletion (`IMMUTABLE_NIDHI_COLLATERAL_VALUATION`).
8. `nidhi_col_custody_no_update` (`BEFORE UPDATE` on `nidhi_collateral_custody_events`): blocks mutation (`IMMUTABLE_NIDHI_CUSTODY_EVENT`).
9. `nidhi_col_custody_no_delete` (`BEFORE DELETE` on `nidhi_collateral_custody_events`): blocks deletion (`IMMUTABLE_NIDHI_CUSTODY_EVENT`).

---

## 3. Dry-Run, Schema Parity & Regression Verification

| Check | Target / Database | Observed Result |
|---|---|---|
| `npx.cmd prisma validate` + `generate` | `prisma/schema.prisma` | Passed (exit `0`) |
| `scripts/test-nidhi-migrated-ledger.ts` (`test:ci:nidhi-phase4`) | Fresh disposable `nidhi_sandbox_phase4_ci` on `127.0.0.1:3307` | All 34 migrations + `20261216180000_nidhi_phase4_products_lifecycle` applied cleanly |
| `prisma migrate diff --from-schema-datasource ... --to-schema-datamodel ... --exit-code` | Migrated `nidhi_sandbox_phase4_ci` vs `prisma/schema.prisma` | `No difference detected.` (exit `0`, caught & fixed `net_amount` column mapping drift prior to final green run) |
| Historic FD/RD compatibility (`test:ci:nidhi-deposits`) | Fresh disposable `nidhi_sandbox_phase4_dep` | Passed (`1/1`) |
| Legacy Savings & Member Portal (`test:ci:nidhi-wp23`) | Fresh disposable `nidhi_sandbox_phase4_wp23` | Passed (`3/3`) |
| Secured Lending & Collateral (`test:ci:nidhi-wp19`) | Fresh disposable `nidhi_sandbox_phase4_wp19` | Passed (`5/5`) |
| Non-disposable DB safety | Local `nidhi_sandbox_local` | Untouched throughout verification |

> [!NOTE]
> Live legacy `AppSetting` savings records on an existing long-lived tenant remain readable until archived cleanly; Phase 4 writes all new savings accounts, holds, transactions, interest batches, canonical loan schemes, valuations, and custody events directly into the canonical Prisma tables.

---

## 4. Rollback Rehearsal Procedure (Non-Destructive Additive Drop)

Because Phase 4 modifies zero Phase 1–3 tables or columns, rollback prior to Phase 5 financial data capture only drops the 9 Phase 4 triggers and 8 new tables in dependency-safe order:

```sql
-- 1. Drop Phase 4 triggers first
DROP TRIGGER IF EXISTS `nidhi_sav_scheme_no_update`;
DROP TRIGGER IF EXISTS `nidhi_sav_tx_no_delete`;
DROP TRIGGER IF EXISTS `nidhi_sav_tx_no_update`;
DROP TRIGGER IF EXISTS `nidhi_sav_int_batch_no_update`;
DROP TRIGGER IF EXISTS `nidhi_sav_int_batch_no_delete`;
DROP TRIGGER IF EXISTS `nidhi_loan_scheme_no_update`;
DROP TRIGGER IF EXISTS `nidhi_col_val_no_delete`;
DROP TRIGGER IF EXISTS `nidhi_col_custody_no_update`;
DROP TRIGGER IF EXISTS `nidhi_col_custody_no_delete`;

-- 2. Drop Phase 4 additive tables (only if zero sandbox/reconciliation entries are retained)
DROP TABLE IF EXISTS `nidhi_collateral_custody_events`;
DROP TABLE IF EXISTS `nidhi_collateral_valuations`;
DROP TABLE IF EXISTS `nidhi_loan_scheme_versions`;
DROP TABLE IF EXISTS `nidhi_savings_interest_batches`;
DROP TABLE IF EXISTS `nidhi_savings_holds`;
DROP TABLE IF EXISTS `nidhi_savings_transactions`;
DROP TABLE IF EXISTS `nidhi_savings_accounts`;
DROP TABLE IF EXISTS `nidhi_savings_scheme_versions`;
```

- Verified safe disposable teardown on `nidhi_sandbox_phase4_ci`, `nidhi_sandbox_phase4_dep`, `nidhi_sandbox_phase4_wp23`, `nidhi_sandbox_phase4_wp19`, and `nidhi_sandbox_phase4_ui`.
- **Re-run Safety:** All `DROP TRIGGER IF EXISTS` / `CREATE TRIGGER` statements in `migration.sql` are cleanly replayable per fresh migration cycle, and unique keys (`nidhi_sav_tx_idem_key`, `nidhi_sav_int_period_key`) prevent duplicate postings on retry.
