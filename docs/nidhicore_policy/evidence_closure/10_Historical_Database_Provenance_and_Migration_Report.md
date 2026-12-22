# Deliverable 10 — Historical Database Provenance & Migration Reconciliation Report

**Date:** 22 December 2026  
**Target policy record inspected:** `NIDHI-TRIAL-HIST-2025`  
**Provenance Status:** **`SYNTHETIC_LOCAL_SCRIPT_CONFIRMED`** (original external production backup: `NOT_APPLICABLE / ORIGIN_UNAVAILABLE`; local sandbox record located and inventoried read-only).

## 1. Local MySQL Databases Observed (Read-Only `SHOW DATABASES`)
- `loanapp`
- `loantrack` *(untouched — non-Nidhi SaaS DB)*
- **`nidhi_sandbox_local`** *(inspected read-only)*
- `zolo_pos_laravel_dev`, `zolo_pos_laravel_test`, `zolo_pos_legacy_audit`, `zoloerp` *(unrelated apps — untouched)*

## 2. Exact Origin of `NIDHI-TRIAL-HIST-2025`
- **Script:** [scripts/migrate-nidhi-trial-data.ts](file:///v:/pers/Freelance/loanapp/scripts/migrate-nidhi-trial-data.ts#L57) (`HIST_POLICY_VERSION_CODE = 'NIDHI-TRIAL-HIST-2025'`, input reference `trial-sheet-2025-2026-statement.csv`).
- **Nature:** Synthetic local trial data migration script (15 synthetic trial members `TRIAL-MEM-001..015`, synthetic FD/RD/loan fixtures — **NOT** real customer PII and **NOT** an official external production database snapshot).
- **Recorded rows in `nidhi_sandbox_local` (read-only snapshot at 2026-12-22T06:17:32Z):**

| Policy Version Code | Row ID | Legal Entity Ref | Legal Regime | Effective Window | Created At |
|---|---|---|---|---|---|
| `NIDHI-SANDBOX-V1` | `cmxdaf5ul001o2e6mm7t2xkk1` | `nidhicore-sandbox-entity` | `NIDHI_RULES_2014` | `2026-12-06T13:09:51Z` .. `2027-12-07T13:09:51Z` | `2026-12-07T13:09:51.070Z` |
| `NIDHI-TRIAL-HIST-2025` | `cmxx0saz7002110n0az8wfdzk` | `nidhicore-sandbox-entity` | `NIDHI_RULES_2014` | `2025-01-01T00:00:00Z` .. `2026-12-06T13:09:51Z` | `2026-12-21T08:35:31.603Z` |

## 3. Read-Only Record Counts (`nidhi_sandbox_local`, `tenantId = 'nidhi-sandbox-local'`)

| Table / Entity | Count |
|---|---|
| `NidhiMemberProfile` | `17` |
| `NidhiShareTerms` | `1` |
| `NidhiDepositAccount` | `8` |
| `Loan` | `10` |
| `JournalEntry` | `45` |
| `NidhiPolicyDecision` | `94` |
| `NidhiRegulatorySourceArtifact` | `1` before WP01 (`2` after adding `SRC-2014` `PENDING_REVIEW`) |
| `AuditLog` | `257` |

## 4. External Hosted Snapshot Reconciliation
- No separate external/hosted MySQL backup or `.sql` dump file for `NIDHI-TRIAL-HIST-2025` was present in the local workspace or MySQL server.
- Therefore, comparison against any **hosted/production** snapshot remains **`ORIGIN_UNAVAILABLE`** until an authorized dump and checksum are supplied out-of-band.
- `nidhi_sandbox_local` was **not** modified by WP05 (read-only inspection only).
