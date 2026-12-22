# Shared contract — Sandbox financial execution and production isolation

**Phase 5 | Proposed architecture and test contract; not a deployed adapter**

## 1. Design principle
One canonical financial domain and ledger, two intentionally isolated transport adapters. The sandbox must exercise realistic payment behavior through the same intent, validation, matching, callback, allocation, accounting and reconciliation services used in production. Do not bypass the domain with fake settled flags or duplicate calculators. Simulate provider and external evidence only: no actual payment network, bank transfer, real member identity or collateral. A production provider adapter is an integration boundary, not a promise that any provider is certified. Obtain actual provider contracts and approved credentials separately before implementing real connectivity.

```text
UI/Job -> Scoped command -> Policy/approval/balance checks -> Durable PaymentIntent
       -> Mode resolver + authorized adapter -> Provider request
       <- Verified event/poll/statement -> inbox dedupe -> exact match
       -> canonical settlement/financial event & balanced ledger -> receipt/outbox
       -> exception/reconciliation (unknown or mismatch)
```

Adapter contract proposed: create/submit(intentId, direction, INR amount, verified source/destination ref, idempotencyKey); query(ref); verify/normalizeCallback(raw event, signature context); retrieveStatement(scope, interval). Return verified canonical status, external ref, value date, amount/currency/direction, evidence ref where present; no trust in browser callback. Adapter cannot authorize, set balances, create a ledger journal or mark account paid itself. Production-specific requirements verified against actual provider documented contract at implementation time.

## 2. Mode resolver and production gate

| Environment | productionFinancialExecution | Outcome |
|---|---|---|
| Disposable local/test/hosted UAT | false (default) | Sandbox adapter exclusively; sandbox data/keys/URLs; mock outgoing transfers and incoming statement events, marked synthetic |
| Disposable local/test/hosted UAT | true | Startup/config mutation denied/quarantined; NO external call. No switching sandbox tenant into real execution |
| Production environment | false | Production outbound execution disabled; no sandbox posting or fake confirmations into production. Authorized read/reconciliation and safe servicing per existing verified policy (no new money movement) |
| Production environment | true, any mandatory gate absent | Fail closed, explicit reason, no external financial initiation |
| Production environment | true, all applicable production approvals and mode/credentials valid | Production adapter only, verified real evidence and all canonical financial authorization/controls; no simulator route, fake callback or synthetic policy allowed |

Flag is necessary, never sufficient. Server-side environment allowlist, deployment configuration identity, scoped approved manifest, independently approved production change/authorization, approved provider account/channel, production-only credentials and host allowlist, real reviewed evidence, matching business date/rules, accounting and financial operation limits all required. No browser toggle or request JSON can set mode; never trust a client-supplied environment, role or provider status. Use secure secret storage, redaction, least privilege, rotated credentials and distinct callback endpoints/routes/secrets, tenant data & provider references, storage/queue/job partitions. Prevent sandbox host calls to live provider and reject production callbacks on sandbox route. Production rejects synthetic markers and sandbox-origin records. Changing mode never converts pending or existing sandbox intents into live intents. Bind mode immutable to intent, callback, job, evidence, journal, receipt and audit; reject mismatch even after deployment configuration changes. Revoke initiation on kill switch, preserve reconciliation of prior legitimate production transfers via separately authorized verified read/settlement paths; don't automatically retry money movement. No automatic migration of synthetic financial history to real environment.

## 3. State machine and idempotency
Proposed transport state: DRAFT/VALIDATED → AUTHORIZED → SUBMIT_PENDING → SUBMITTED/PENDING → CONFIRMED or FAILED/REJECTED or UNKNOWN/CONFLICT. Internal posting is distinct: NOT_POSTED → POST_PENDING → POSTED or RECONCILIATION_REQUIRED. An external confirmation is not yet receipt, account activation or journal. Terminal posted state cannot regress on a delayed pending event. Confirmed and conflicting messages remain in event inbox; precedence only per verified provider contract; when uncertain hold and query trusted status/statement. Provider success with wrong amount/direction/currency, mismatched account/tenant, duplicate external ref or changed payload goes to exception, not automatic success. Failed intent can retry same provider idempotency key only under approved semantics after verified safe outcome; UNKNOWN cannot initiate new transfer. If status unknown and provider cannot guarantee safe retry, reconcile manually with authorized evidence before any new attempt.

Persist internal intent key exact subject/op/revision, expected amount/currency/direction/account and approval, environment, payload digest, stable idempotency key; provider request/result ref; verified event key (provider/account/event ID), signature validation outcome/digest; status transition log; statement line identity/consumed ref; posting key and canonical event/journal/receipt; reconciliation actor, source and reason. Database uniqueness for event keys, external transfer and financial event consumption. Duplicate key identical payload is idempotent; same key divergent payload held/security exception. Verify authentic signature with provider-prescribed canonical bytes, timestamps/replay controls where required, validate currency/amount from authoritative expected record; no user override. An HTTP acknowledgement means event durably stored, not payment posted.

Use a transactional inbox/outbox and locks on exact intent, account, capacity, provider reference, bank line, collateral or due as appropriate. Crash after provider send before response → UNKNOWN and query; no blind resend. Crash after event ingestion before posting → retry canonical post once. Crash after GL commit before response → original receipt result. Crash after posting before certificate/notification → retry document/notification separately. Statement duplicate/import replay cannot consume same line twice. Preserve event/source and linked corrections. Monitoring and reconciliation alert for unknown age, mismatch, signature failure, queue failure and duplicate/conflict. Logs omit raw secrets and sensitive details.

## 4. Deterministic sandbox controls (P5-S06/S07)
Operators with explicit test authority can create a disposable run with fixture revision, tenant/branch, approved synthetic policies, account labels, calendar/time and scenario script. Deterministic random seed and virtual clock; advance only through authorized fixture clock, never actual business date of protected environment. Provider emulator creates distinct signed synthetic messages, asynchronous deliveries, duplicate/reordered callbacks, polling results and synthetic statements through the same verifier/normalizer with sandbox-only credentials. Store run ID for each event; no direct data writes to mark payment success. Reset only disposable test run after export, never existing local DB or actual ledger. Scenario triggers invisible to production API, denied under production mode. Test cross-environment payload/endpoint protection.

| ID | Scenario injection | Expected state, assertions |
|---|---|---|
| SB-01 | Exact approved inbound payment, one authenticated success + matching line | One durable receipt/event/journal and account activation; amount and scope match |
| SB-02 | Exact outbound authorized request and success, duplicate click | One provider transfer and canonical posting; original result replay |
| SB-03 | Timeout after adapter accepted, response lost, status initially unknown | No duplicate transfer/GL; hold, reconcile authenticated poll or matching statement; then one post |
| SB-04 | Duplicate callback and identical replay; same event ID changed amount | Same original result for identical; conflict audit and no extra posting for changed |
| SB-05 | Success received before pending callback; delayed duplicate | Canonical final status never regresses or duplicates |
| SB-06 | Provider failure then verified safe retry according to test provider contract | Original intent tracked, only approved retry; no new money on unknown |
| SB-07 | Wrong signature, tenant, bank account, direction, currency, amount, expired approval | Deny or reconcile exact mismatch; no posting; redacted security evidence |
| SB-08 | Provider confirms, process crashes before GL; next run reconciles | No second provider transfer; exactly one durable event and balanced journal |
| SB-09 | GL committed, API response lost, document job fails separately | Original posting/receipt on retry; retry doc only; no duplicate funds |
| SB-10 | Competing duplicate statement matches or cross-branch/account intent | At most one valid consumption, conflict held |
| SB-11 | Flip flag from false to true in test env, inject sandbox callback in prod-shaped config | No prod calls or synthetic live events; expected config denial; production adapter tested only with mock network boundary |
| SB-12 | Unknown cutoff during shift/day close, followed by verified reconciliation | Close held for applicable blocker; no fake adjustment; once resolved authorized close |
| SB-13 | Virtual time advance late RD payment + missed due + linked reversal | Actual dated allocation/accrual trace, no fabricated future receipts; reconcile and settle reviewed amount |
| SB-14 | Virtual overdue loan case, required evidence/review, simulated proceeds failure or success | No automatic disposal; invalid transition denied; exact approved allocation, residual/surplus, custody history and exposure |
| SB-15 | Changed maturity destination/renewal unavailable and repeated execution | Re-review or hold; no duplicate payout or lost payable |

## 5. Integration and verification
First inventory actual payment commands, provider contract(s), DB/workflow and canonical ledger. If external adapter absent, implement interface and sandbox emulator first with production adapter disabled behind verified fail-closed checks. Do not claim real-provider parity until provider documentation, certified test environment, real credentials governance, authorization and security requirements verified. Use simulated outbound network spies in all tests; assert zero real endpoint calls, not just a boolean. For each scenario capture adapter calls (masked), inbox attempts, verified state transitions, intent and posting refs, exact financial deltas, GL balanced, negative effects and independently approved assertions. Separately evaluate actual financial operations against configured rules. Preserve previous Phases 1–4 test behavior and explicit scope. All scenarios NOT RUN for this document.
