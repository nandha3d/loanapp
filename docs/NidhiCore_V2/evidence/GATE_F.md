# Gate F — Unified Field Collections, Teller, Cheques & Day-End Evidence (Updated with PR #4 Integration)

**Status:** Server-authoritative collection quote engine, cash/verified-UPI/pending-clearing separation, teller business-day & cash denomination reconciliation, cheque lifecycle, Developer 1 atomic ledger integration (`postNidhiLoanRepaymentInTx`, `postNidhiCashHandoverInTx`), MySQL integration test coverage, and CI registration implemented on `feat/nidhi-v2-developer2`. Unmigrated standalone Gate F Prisma tables were removed to coordinate shared migrations with Developer 1; live receipt posting remains disabled (`executionAllowed: false`).

## Implemented & Verified Artifacts

| Requirement | Implementation | Notes |
|---|---|---|
| `09 §1–3` Server-authoritative collection quote | `quoteCollection()`, `quoteNidhiCollectionFromServer()` (`lib/nidhi/collections.ts`) | Validates scoped `Customer` & `Loan` records, verifies `verified_upi`/`bank_transfer` against `BankStatementLine`, checks `allowFieldDepositCollection` from approved `NidhiPolicyVersion`, routes `cheque` and unverified `bank_transfer` to `pendingClearingAmount` (never `verifiedDigitalAmount`), and uses canonical SHA-256 `intentHash` + `buildDedupKey` without `Number()` money math. |
| `09 §4` Developer 1 atomic ledger integration | `buildNidhiLoanRepaymentLedgerDraft()`, `postNidhiLoanRepaymentInTx()` | Delegates to `planNidhiPosting('loan_repaid')` and `postNidhiSandboxEventInTx()`. |
| `16 §1–4` Teller & day-close integration | `previewNidhiDayCloseFromServer()`, `postNidhiCashHandoverInTx()`, `countCashDenominations()`, `transitionChequeStatus()` (`lib/nidhi/teller.ts`) | Queries `DayClosingLog`, `CollectionEntry`, `CashHandover`, and `NidhiLedgerDay` (`held`) from DB; integrates `cash_handover` with `nidhiLedger.ts`. |
| `09` & `16` Guarded APIs & CI | `POST /api/v1/nidhi/collections/quote`, `POST /api/v1/nidhi/teller/day-close-preview`, `tests/nidhiGateF.test.ts`, `tests/e2e-business/nidhiDeveloper2.test.ts` | Registered in `test:nidhi-gates` (`test:ci`) and `.github/workflows/build-apk.yml`. |

## Pending Dependencies & Blockers
1. Coordinated Prisma migration with Developer 1 for persistent `UnifiedCollection` / `TellerSession` / `ChequeInstrument` tables if required beyond existing `CollectionEntry` / `DayClosingLog` / `CashHandover` / `NidhiFinancialEvent`.
2. Signed branch cash, vault dual-control, and cheque clearing policies; legal sign-off before enabling field deposit collection.
3. Full interactive agent collection & teller counter web screens (after PR #4 merges and schema is finalized).
