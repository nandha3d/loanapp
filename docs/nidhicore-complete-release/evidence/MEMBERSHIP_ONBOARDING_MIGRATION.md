# NidhiCore Membership Onboarding — Schema & Data Migration Report

## 1. Schema Migration (`20261212130000_nidhi_membership_onboarding`)

- **Tables Added (Additive Only):**
  - `nidhi_onboarding_cases`: Tenant + module (`app_type`) + branch scoped onboarding lifecycle case with active customer uniqueness (`(branch_id, active_customer_id, kind)`) and optimistic locking `version`.
  - `nidhi_onboarding_revisions`: Numbered draft/submitted snapshots (`(case_id, number)` unique), storing `policy_id`, `policy_digest`, `terms_id`, `snapshot_digest`, and frozen JSON payload.
  - `nidhi_onboarding_documents`: Slot-bound (`(revision_id, requirement)`) references linking each uploaded file to `nidhi_encrypted_evidence` (`checksumSha256`, `scanner`, `scannedAt`).
  - `nidhi_onboarding_screenings`: Point-in-time duplicate candidate snapshots bound to `identity_digest`.
  - `nidhi_onboarding_events`: Insert-only onboarding activity trail with idempotent `(case_id, command_key)` uniqueness.
- **Database Immutability Triggers Applied:**
  - `nidhi_onboarding_revision_immutable`: blocks `UPDATE` on `nidhi_onboarding_revisions` once `submitted_at IS NOT NULL`.
  - `nidhi_onboarding_document_closed_insert` / `_update` / `_delete`: blocks document slot mutation once parent revision has `submitted_at IS NOT NULL`.
  - `nidhi_onboarding_event_no_update` / `_no_delete`: enforces append-only audit log.
  - `nidhi_onboarding_screening_no_update` / `_no_delete`: enforces append-only duplicate screening history.
- **Prisma Diff Check:** Verified across fresh loopback MySQL 8.0 schemas (`nidhi_sandbox_membership_e2e`, `nidhi_sandbox_wp16_e2e`, `nidhi_sandbox_wp29_e2e`, `nidhi_sandbox_provisioning_e2e`, `nidhi_sandbox_provisioning_target_e2e`, `nidhi_sandbox_ledger_e2e`, `nidhi_sandbox_dev2_e2e`) with **`No difference detected.`** against `prisma/schema.prisma`.

## 2. Backfill / Migration CLI Dry-Run & Idempotent Apply Proof (`scripts/migrate-nidhi-membership-onboarding.ts`)

Executed against migrated sandbox DB `nidhi_sandbox_membership_e2e` (`tenantId: synthetic-wp28-ci`, `branchId: wp28-branch-ho`) inside `test:ci:nidhi-membership` with seeded unlinked candidate `CIF-MIG-001` (`nidhi_candidate_customer_created` audit entry) and legacy verified member `CIF-LEGACY-01`:

| Run | Flags | Observed Counts | Invariant Verified |
|---|---|---|---|
| **Dry Run** | `--tenant synthetic-wp28-ci --branch wp28-branch-ho --maker wp28-maker-user` | `mode: "dry-run"`, `trusted: 1`, `applied: 0` | Zero draft cases written (`0` mutations). |
| **Apply #1** | `+ --apply --change-ref CHG-E2E-1 --backup-ref BKP-E2E-1` | `mode: "apply"`, `applied: 1` | Exactly 1 deterministic onboarding draft (`key` derived from `[tenantId, branchId, customerId]`) created; GL debit == credit untouched. |
| **Apply #2 (Replay)** | `+ --apply --change-ref CHG-E2E-1 --backup-ref BKP-E2E-1` | `mode: "apply"`, `applied: 0`, `existing >= 1` | Zero duplicate drafts/cases created; full idempotency proven. |

## 3. Rollback & Pre-Deploy Notes

- Forward-only additive schema: when `nidhi_membership_onboarding !== '1'`, `/nidhi/app/members` cleanly falls back to existing pre-onboarding workspace behavior without touching legacy tables.
- Before running `--apply` on any synthetic hosted environment, capture a full mysqldump (`--backup-ref`) and obtain explicit owner deployment approval (`FINAL_GO_NO_GO.md`). Never invoke on a non-synthetic tenant (blocked by `/^synthetic[-_]/` guard and `NIDHI_CUSTOMER_WORKSPACE === 'local_demo'`).
