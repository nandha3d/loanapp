# NidhiCore V3 — Database Migration Validation Report

**Validation Date:** 2026-12-06  
**Database Engine:** EnvKit MySQL 8.4.4 (`127.0.0.1:3307`)  
**Migration Runner:** `scripts/test-nidhi-migrated-ledger.ts` (`npm.cmd run test:ci:nidhi` & `npm.cmd run test:ci:nidhi-dev2`)

---

## 1. Migration Sequence Verified (19 Additive Nidhi SQL Migrations)

Starting from baseline commit `0c1a856961597d55fd136bc0b8cdef707f36ddd5`, the runner verified empty schema preconditions, generated baseline DDL via `prisma migrate diff --from-empty`, and applied every additive SQL migration sequentially via `prisma db execute`:

1. `20261203170000_nidhi_policy_governance`
2. `20261204110000_nidhi_financial_ledger`
3. `20261204120000_nidhi_outbox_claims`
4. `20261204130000_nidhi_members_shares`
5. `20261204140000_nidhi_deposit_products`
6. `20261204150000_nidhi_deposit_accounts`
7. `20261204160000_nidhi_recurring_installments`
8. `20261205100000_nidhi_accrual_corrections`
9. `20261205110000_nidhi_settlement_closure`
10. `20261205120000_nidhi_payouts_withholding`
11. `20261205125000_nidhi_payout_attempt_outcomes`
12. `20261205130000_nidhi_banking_tally`
13. `20261205135000_nidhi_bank_split_settlement`
14. `20261205140000_nidhi_share_lifecycle`
15. `20261205150000_nidhi_dividend_intent`
16. `20261206100000_nidhi_secured_lending_contract` (PR #17)
17. `20261206110000_nidhi_unified_collections` (PR #18)
18. `20261206120000_nidhi_cheque_instruments` (PR #19)
19. `20261206130000_nidhi_statutory_inputs` (PR #20)

---

## 2. Per-Branch Migration & Drift Results

| Branch / PR | Migrations Applied | `prisma migrate diff` Drift | `prisma validate` | Integration Test Result |
|---|---|---|---|---|
| `feature/nidhi-v3-secured-lending` (PR #17, `e0f19a56`) | 16/16 | `No difference detected.` (0 drift) | Valid | `test:ci:nidhi-dev2` PASS |
| `feature/nidhi-unified-collections` (PR #18, `ba5b1e1c`) | 17/17 | `No difference detected.` (0 drift) | Valid | `test:ci:nidhi-dev2` PASS |
| `feature/nidhi-teller-day-end` (PR #19, `90227a10`) | 18/18 | `No difference detected.` (0 drift) | Valid | `test:ci:nidhi-dev2` PASS |
| `feature/nidhi-compliance-operations` (PR #20) | 19/19 | `No difference detected.` (0 drift) | Valid | `test:ci:nidhi` 20/20 PASS & `test:ci:nidhi-dev2` PASS |

No already-applied migrations were modified, and no new schema migration was required for the Phase 2–5 financial corrections.
