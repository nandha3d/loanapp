# Nidhi shared schema and posting review

Reviewed Developer 2 proposal `7ed9715e5b98eee541e3f5d8f194d350bc9ea81f` and branch tip `347cb2c514e129b78cdb10fd9f7fa723a14e6e8e` against foundation commit `f24a716a0eaa5b53bd522d5588b82c766d2053d2`. The first commit proposed 13 models without SQL migrations. The current branch tip has the same Prisma schema and migration files as the foundation commit. These are design decisions for follow-up PRs.

| Proposed model | Review decision |
|---|---|
| `NidhiMemberProfile` | Reuse as an extension of `Customer` and its permanent CIF. Confirm legal-entity member numbering and legacy IDs. Enforce customer, branch and introducer scope. Keep KYC and membership approval separate. Use protected references or encrypted storage for bank and pending-change details. Treat the share totals as projections with an authoritative source. |
| `NidhiMemberNominee` | Reuse the model. Preserve effective-dated, independently verified nominee and guardian revisions. Keep history when membership ends. Enforce parent scope and total shares in the write transaction. |
| `NidhiShareApplication` | Reuse. Read nominal value and permitted terms from the effective policy and bind the maker, checker and scoped idempotency request to the exact intent. Link any subscription receipt to its financial event. |
| `NidhiShareAllotment` | Reuse. Require the application and member references to share scope. Allocate certificate and distinctive ranges transactionally and retain historical issuance. Link the allotment to its journal event and the subsequent approved document record. |
| `NidhiShareTransaction` | Reuse. Replace loose transfer references with scoped member relations. Make approved transactions append-only with ledger event references for monetary postings, immutable intent, and compensating corrections. Monitor cumulative transfer limits and outstanding member obligations. |
| `NidhiUnifiedCollection` | Evaluate as a consolidated receipt header. First compare its lifecycle and replay key with existing collection, payment and receipt records. Confirmed amounts must come from shared posting and settlement. |
| `NidhiUnifiedCollectionAllocation` | Evaluate as the header's applied amounts. Use typed, scoped references to existing loan and installment records and to deposit records when approved. Validate allocation totals and reconcile to linked financial events. |
| `NidhiBusinessDay` | Compare with existing `DayClosingLog` and foundation `NidhiLedgerDay`. Use one branch business-date lifecycle and keep accounting holds visible to teller close. |
| `NidhiTellerSession` | Consider a drawer/session extension. Enforce a single active session per authorized teller and branch using a transaction lock or constrained active key. Derive balances from posted movements. |
| `NidhiCashCount` | Consider immutable counted-denomination evidence tied to a scoped teller session and count attempt. Validate denomination and quantity. Recount as a new attempt. |
| `NidhiCashMovement` | Evaluate as a scoped source record. Reuse existing wallet and cash handover services for money movement. Require a stable source key and financial-event link. |
| `NidhiChequeInstrument` | Consider a lifecycle extension after reviewing existing collection and bank evidence. Scope duplicate checks to account and branch. Track presentation, clearance, and return evidence before settlement or reversal. |
| `NidhiDayCloseRun` | Compare with `DayClosingLog`, `NidhiLedgerDay` and existing approvals. Preserve repeatable close evidence and verify outstanding holds. Teller close and accounting period closure remain separate operations. |

## Migration sequence

1. Land PR #4 in `nandha3d/loanapp:nidhi-care` after independent Developer 2 review. Preserve the three foundation migrations in order. Developer 1 owns changes to `prisma/schema.prisma` and numbered migrations.
2. Synchronize `feat/nidhi-v2-developer2` from the updated integration branch. The proposed models remain design input. On the member/share branch, reuse the five member/share proposals, verify them against files 04 and 15, and create one reviewed additive migration. Agree on scoped relations, encrypted fields, approval evidence, and legacy backfill before tightening constraints.
3. Assign later collection and teller migrations only after choosing which existing models meet the reviewed requirements. Developer 2 owns those operational service contracts and reviews the shared schema. Validate SQL on fresh and upgraded disposable MySQL databases before merging. Confirm migration filenames and dependencies with Developer 1 before either branch adds DDL.
4. The Developer 2 workflow currently uses `zolofund_nidhi_dev2_test`. The edition guard requires a loopback `nidhi_sandbox_*` database. On synchronization, configure a separate sandbox database and share the foundation migration setup. Confirm it against the full Developer 2 suite.

## Posting contract

At Developer 2 tip `347cb2c5`, loan funding in `lib/nidhi/lending.ts`, loan repayment in `lib/nidhi/collections.ts`, and cash handover in `lib/nidhi/teller.ts` use `nidhiPostingIntentRef` and `postNidhiSandboxEventInTx`. The branch's HTTP handlers are quote, preview, or evaluation paths. Add member/share mutation routes to the allowlist when the relevant scoped contracts are implemented and approved.

An independent run of `tests/e2e-business/nidhiDeveloper2.test.ts` from that exact tip against a migrated loopback `nidhi_sandbox_*` database stopped during policy fixture setup, before adapter execution. The fixture's `legalEntityRef` fails the slug schema and its `sourceRegister` object fails the documented array schema. Lending, collections and reports also read that field as an operating-parameter object. Keep the reviewed source register as an array and agree on a separately typed, approved home for operating parameters before rerunning the suite.

Future product adapters must resolve the subject, payment method, balance and amounts from scoped records inside the caller's transaction. Use the shared immutable maker intent and independent checker verification. Give each source a stable legal-entity, application, kind, reference and sequence identity. Reuse the common cash and bank evidence, journal, reversal and outbox paths. An exact replay returns the first event, and changed input conflicts. A posted collection or handover must atomically update the appropriate existing product and wallet records. Validate account mappings and handling of electronic or field payments before wiring their services. Live product integration and statutory or accounting approval remain pending.
