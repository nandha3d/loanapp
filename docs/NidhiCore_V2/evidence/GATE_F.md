# Gate F — Unified Field Collections, Teller Counter, Cheques & Day-End Evidence

**Status:** Domain models, collection quote engine, teller day-end/denomination reconciliation, cheque lifecycle, guarded preview APIs, and unit tests implemented on `nidhi-care` on 4 December 2026. Live receipt posting and day-close execution remain disabled pending branch cash/vault dual-control sign-off and legal review of field deposit collection.

## Implemented Artifacts

| Spec Requirement | Implementation | Notes |
|---|---|---|
| `09 §1–3` Unified collection & idempotency | `quoteCollection()`, `recordCollection()` (`lib/nidhi/collections.ts`) | Reuses `buildCollectionIdempotencyKey()`, enforces `cash` vs `verified_upi` settlement separation, blocks unverified UPI, blocks field deposit collection by default, and routes offline conflicts to `offline_exception`. |
| `09 §4` Collection journal preparation | `prepareNidhiCollectionJournal()` | Uses `prepareDecimalJournal()` for balanced `DECIMAL(18,2)` lines. |
| `09` Guarded Collection Quote API | `POST /api/v1/nidhi/collections/quote` | Server-authoritative consolidated receipt DTO; `executionAllowed: false`. |
| `16 §1–3` Business-day & cash denominations | `assertBusinessDayAcceptsPosting()`, `transitionBusinessDayStatus()`, `countCashDenominations()`, `computeDayCloseSummary()` (`lib/nidhi/teller.ts`) | Enforces `OPEN -> CLOSING -> EXCEPTION_REVIEW -> CLOSED`, blocks backdated/future posting, validates INR denominations with BigInt paise, and flags variance/pending UPI/handovers. |
| `16 §4` Cheque lifecycle & clearance journal | `transitionChequeStatus()`, `prepareNidhiChequeClearanceJournal()` | Enforces `RECEIVED -> PRESENTED -> CLEARED/RETURNED` (return reason required) and balanced clearing journal. |
| `16` Guarded Day-Close Preview API | `POST /api/v1/nidhi/teller/day-close-preview` | Server-authoritative cash variance & blocker assessment (`executionAllowed: false`). |
| `09` & `16` Schema models | `prisma/schema.prisma` | Added `NidhiUnifiedCollection`, `NidhiUnifiedCollectionAllocation`, `NidhiBusinessDay`, `NidhiTellerSession`, `NidhiCashCount`, `NidhiCashMovement`, `NidhiChequeInstrument`, `NidhiDayCloseRun` (validated with `prisma validate`). |

## Test & Verification Evidence (4 December 2026)

- `npx.cmd tsx tests/nidhiGateF.test.ts` — **3/3 passed**.
- `npx.cmd prisma validate` — **passed**.

## Outstanding Gate F Blockers
1. Signed branch cash, vault dual-control, and cheque clearing policies.
2. Legal review sign-off before enabling field deposit collection (`rd_installment` / `fd_installment`).
3. Live persistence wiring once Gate B/D ledger & deposit posting tables are finalized.
