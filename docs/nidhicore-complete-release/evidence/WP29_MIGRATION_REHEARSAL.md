# WP29 Migration Rehearsal & Synthetic Fixture Repair Evidence

- **Target Migration:** `prisma/migrations/20261212100000_nidhi_regulatory_engine/migration.sql`
- **Sequential Migration Tool:** `scripts/test-nidhi-migrated-ledger.ts` applying all migrations from `20261203170000_nidhi_policy_governance` through `20261212100000_nidhi_regulatory_engine` onto fresh MySQL 8.0 schemas on `127.0.0.1:3306`.
- **Prisma Schema Parity (`prisma migrate diff`):** Reported **`No difference detected.`** and `npx.cmd prisma validate` exited **`0`**.

## 1. Schema & Trigger Rehearsal

Added 6 tables with foreign-key constraints and composite tenant/branch indexes:
- `nidhi_regulatory_source_artifacts`
- `nidhi_statutory_clause_revisions`
- `nidhi_regulatory_bundles`
- `nidhi_company_applicability_profiles`
- `nidhi_compliance_evaluation_snapshots` (with MySQL `BEFORE UPDATE` and `BEFORE DELETE` immutability triggers blocking row mutation or deletion)
- `nidhi_provenance_annotations` (with MySQL `BEFORE UPDATE` and `BEFORE DELETE` immutability triggers blocking row mutation or deletion)

Verified in [nidhiWp29MigratedEngine.test.ts](../../../tests/e2e-business/nidhiWp29MigratedEngine.test.ts) (`npm.cmd run test:ci:nidhi-wp29` -> `1/1 PASSED`):
- Trigger immutability raises SQL errors on attempted `UPDATE`/`DELETE` on `nidhi_compliance_evaluation_snapshots` and `nidhi_provenance_annotations`.
- Archived artifact bytes tamper detection mismatches SHA-256 and fails closed.
- Bundle publication rejects missing clause handler keys (`unregisterd` / partial checks) and cross-tenant isolation is strictly enforced.

## 2. Non-Destructive Synthetic Fixture Repair Dry-Run & Apply Rehearsal

Verified in [nidhiWp28CorrectiveBrowser.test.ts](../../../tests/e2e-business/nidhiWp28CorrectiveBrowser.test.ts) and [nidhiWp29MigratedEngine.test.ts](../../../tests/e2e-business/nidhiWp29MigratedEngine.test.ts):
1. `--apply` fails closed without explicit `--tenant <tenantId>`, `--approval-ref <ref>`, and `--backup-ref <ref>`.
2. Running against any production or non-synthetic tenant is blocked.
3. Dry run (`apply: false`) accurately identifies synthetic `example.invalid` / retired MCA URLs without writing.
4. Apply (`apply: true`) writes immutable `NidhiProvenanceAnnotation` records linking original defect references (`example.invalid` / `mca.gov.in/nidhi-rules`) to corrected official citations without modifying historical approved `nidhi_policy_versions` rows (`evidenceHash` unchanged).
5. Second `--apply` invocation is strictly idempotent (`repaired: 0`).
