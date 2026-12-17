# NidhiCore Phase 5 — Migration, Recovery & Trigger Verification Report

- **Branch / Commit SHA**: `feature/nidhi-phase5-operational-readiness` @ `02cc8569`
- **Latest Migration**: `20261217090000_nidhi_phase5_readiness_release` (37th ordered Nidhi migration)
- **Local Pre-Existing DB Preservation**: `nidhi_sandbox_local` completely untouched

## 1. Schema & Trigger Additions

- Added scoped Prisma models registered in `lib/scope.ts` (`SCOPED_MODELS`):
  - `NidhiOperationalBlocker` (`nidhi_operational_blockers`)
  - `NidhiReleaseManifest` (`nidhi_release_manifests`)
  - `NidhiUatEvidenceRecord` (`nidhi_uat_evidence_records`)
- Added MySQL integrity triggers verified on migrated MySQL 8:
  - `nidhi_release_manifest_no_prod_toggle_ins` -> blocks `production_authorized = 1` on INSERT
  - `nidhi_release_manifest_no_prod_toggle_upd` -> blocks `production_authorized = 1` on UPDATE
  - `nidhi_uat_evidence_no_delete` -> blocks `DELETE` on append-only UAT evidence

## 2. Migration Safety Checks (Actual Runs)

| Check | Disposable DB Used | Result |
|---|---|---|
| `prisma migrate diff --from-schema-datamodel prisma/schema.prisma --to-schema-datasource ... --exit-code` | `nidhi_sandbox_phase5_ci`, `nidhi_sandbox_phase5_ui`, `nidhi_sandbox_phase5_p4reg`, `nidhi_sandbox_phase5_sbxreg` | **No difference detected.** (0 schema drift) |
| Legacy 15-share fixture preservation before +10 incremental allotment | `nidhi_sandbox_phase5_ci` | Preserved **15 shares -> 25 shares / Rs. 250** with new certificate |
| Raw SQL trigger tamper attempts (`DELETE` UAT row, `UPDATE production_authorized=1`) | `nidhi_sandbox_phase5_ci` | Both rejected cleanly at MySQL storage engine |
| Disposable schema teardown / rollback rehearsal | All 4 disposable DBs above | Cleanly created, migrated forward through all 37 Nidhi scripts, and dropped without touching `nidhi_sandbox_local` |
