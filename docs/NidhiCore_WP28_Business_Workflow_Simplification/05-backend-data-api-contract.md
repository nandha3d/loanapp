# 05 — Backend orchestration, data and API contracts

## Architecture

UI → authenticated workflow adapter → domain validation/quote → scoped fact collector → existing policy/evidence services → approval lifecycle → canonical domain command and ledger → audit/reporting. New orchestration is a thin adapter over existing services; no second accounting engine or parallel authority system.

### Proposed interface (names are design suggestions)

| Operation | Input | Output / rules |
|---|---|---|
| Preview | operation kind, business payload, selected branch | Server-resolved target, quote, check results, required evidence, draft revision; no posting |
| Save draft | request reference or new intent, fields, optimistic revision | Scoped draft; no approval |
| Attach evidence | draft revision, document purpose, file or approved evidence ref | Server-generated reference/digest, scan state, metadata |
| Submit | draft ID, revision, idempotency key | Immutable submitted revision, queue ref and checks; deny hard blockers |
| Review | request ID, revision, verified evidence outcomes, notes | Independent checker review record; return/reject with reason |
| Authorize | request ID, expected revision, explicit review confirmation | Stage-specific authorization; re-evaluate facts and enforce separation |
| Execute | authorized request, expected stage, settlement inputs and idempotency key | Canonical domain result / receipt / event IDs; no direct ledger write |
| Get request / list queue | allowed branch/filter/page | Scoped projection, safe links and timeline; mask PII |

Possible path `/api/nidhi/customer/workflows` if existing routing conventions support it. Prefer extending existing routes or shared services over duplicate endpoints. Adopt strict schema validation, structured errors with message keys and trace IDs, no stack traces or secrets. Server determines actor, tenant, app and permitted branch from session; never trust role from JSON.

## Request data (reuse existing records when sufficient)

Map existing approval/decision entities first. If gaps require a new additive `NidhiWorkflowRequest`/revision/link entity, design with tenant, app type, branch, operation, canonical subject ref, maker, current assignee, revision, normalized payload/hash, quote snapshot, policy version, check snapshot, evidence links, state, expiry, created/updated times, correlation ID and domain linkage. Reviewer identity, notes and decisions are append-only records; never overwrite prior actor. Separate `approvalId`, `decisionId`, `financialEventId`, `journalId`, `receiptId`, `settlementLineId` as applicable. Link multiple decisions by phase and preserve existing history. Use foreign keys where possible and scoped uniqueness; avoid storing sensitive bytes in JSON snapshots.

## Maker-owned decision compatibility

Current `recordCustomerPolicyDecision` requires the original maker, and evidence verification requires a different checker. A checker click must not impersonate a maker. Recommended first iteration: maker submits evidence from the embedded form; checker verifies from unified inbox; maker sees “Ready to finalize” and clicks one business-labelled button that derives final decision references. Checker/authorized executor then performs the next permitted stage. If implementing a single checker approval action, explicitly refactor the domain contract to support server-owned policy evaluation linked to immutable maker proposal and checker attestation, not fabricated identities or a forged maker session. Add tests demonstrating equivalent separation, exact payload binding, expiry and audit. Owner/security review required before changing this contract. Never mark a workflow approved just because a UI box is checked.

## Transaction boundaries and retries

- Use existing service-owned transactions or deliberately refactor to pass a shared transaction client; do not wrap incompatible nested transactions blindly.
- Lock or use optimistic version checks for request state, policy decision consumption, balance/exposure and settlement matching; re-evaluate changing balances and limits inside canonical posting boundary.
- Unique scoped idempotency key + immutable request hash. Same key and same payload returns prior result; same key/different payload rejects. Concurrent submissions/approvals/postings produce at most one effect.
- Where multiple commits are unavoidable, use durable intermediate state/outbox and reconciliation; recover by canonical event reference. Never claim posted until committed event is found. Record failures, not fabricated completions. Financial reversal is an authorized compensating entry, not deletion.
- Preserve existing cash/session, bank matching, lien, loan schedule, period locks, statutory holds, rounding, tax and GL mapping controls. Do not bypass controls through legacy endpoints. Direct API calls must be as safe as UI.

## Migration / compatibility

Additive migrations only; rehearse on isolated clone. Backfill links from verifiable existing references only. Legacy decisions without review source remain `unknown/legacy` and inspectable, not retroactively approved. No destructive seed or reset of hosted demo. Reconcile original opening balances, event counts, journal balance, subledgers and attachments pre/post. Feature flag by synthetic tenant and operation; fallback is existing secured workflow, not authorization bypass. Rollback disables new submissions and reconciles pending/in-flight actions; never roll back financial history by database overwrite. Keep old and new paths using same authoritative services during transition.
