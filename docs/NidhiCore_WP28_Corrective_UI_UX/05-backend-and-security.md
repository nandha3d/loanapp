# Backend, security and financial contract — corrective changes

## Existing implementation to retain

`NidhiWorkflowRequest`, `NidhiWorkflowRevision`, `/api/nidhi/customer/workflows`, `workflowCompliance.ts`, `workflowOrchestrator.ts`, `CustomerPolicyDecisionPanel.tsx`, `EmbeddedComplianceSubmitter.tsx`, `ComplianceCheckPanel.tsx`, `EvidenceUploader.tsx`, `WorkflowTimeline.tsx` and WP27 inspection. Use existing domain API and service layer; no new ledger or duplicate approval authority. Pin current HEAD and inspect exact request/response schemas before coding.

## Proposed service boundaries (names not fixed API)

| Action | Contract |
|---|---|
| preview/draft | Session scope, typed operation-specific payload, canonical domain target/quote, fact snapshot, required evidence, expiry; no mutation except explicit draft save. |
| submit | Exact draft/revision and server-issued idempotency key; immutable normalized payload; link domain pending record and policy evidence; no posting. |
| attach | Authorize draft + category + subject + actor, file bytes scan/quarantine, encrypt, digest, scope; store immutable artifact links. |
| review | Checker identity/authority from session; exact revision, evidence attestations, notes; revalidate current facts, independent maker; compare-and-set. |
| authorize | Internal stage-specific operation after review; ALLOW only; verify exact rule set and resolved human checks; preserve maker/checker actor provenance. |
| execute | Explicit workflow/request-stage reference (hidden in UI), approved immutable revision/hash, settlement or execution inputs validated against authorization, canonical command. |
| inspect/list | Scoped projections, business references, safe advanced details, actual statuses, pagination. |

Do not implement an implicit trust path from UI to policy decision. Existing explicit decision ID APIs may remain for authorized legacy callers; all validation must be identical. Hide advanced path by default, never expose a bypass.

## Specific fixes to verify

- `resolveDecisionIdForOperation`: current lookup by operationKind/subjectRef can pick latest request; require exact workflow ID/stage/revision, payload hash, actor authority, tenant/app/branch, subject, amount/currency, quote, policy version, validity, consumption and settlement binding. If explicit reference absent/ambiguous, fail closed. Do not choose latest candidate by subject alone. Multiple stage decisions are distinct links.
- `finalizeWorkflowDecision`: authorize only verified ALLOW, not DENY/REVIEW/expired. Ensure existing stored decision not stale/consumed; existing `policyDecisionId` is not enough. Remove mandatory Maker UI finalize. Existing `recordCustomerPolicyDecision` may enforce maker ownership: safely refactor to service-owned orchestration with explicit original maker and actual checker attestations, never fabricate a maker session or silently impersonate. Document permission contract, obtain security/owner approval; if blocked keep clearly named business step and mark criterion open.
- `reviewWorkflowRequest`: compare revision and stage atomically with policy evidence verification and append revision; current read-before-write pattern warrants concurrency tests. Use transaction client where possible; if service-owned transactions cannot be composed, durable pending/outbox and idempotent recovery; reject conflicting reviews. No terminal status before actual committed evidence/decision. Return vs reject distinct, ensure returned evidence and revisions cannot authorize old payload. Inspect `markWorkflowExecuted` wiring across every domain route; require actual canonical event/receipt, not success UI or decision alone.
- `workflowCompliance.ts`: audit N01–N13 per exact `CUSTOMER_POLICY_TARGET_RULES`, no blanket pass for missing/inapplicable data. Machine checks derive from canonical facts and approved version; human checks use separate authenticated attestation with inspected evidence. Checker cannot override hard fail or approve unresolved mandatory checks. Revalidate financial and policy limits at execution within canonical transaction. Negative tests for missing/expired branch authority, stale policy/quote, changed capital/exposure, blocked collateral, closed session/period, revoked user.
- Evidence digest from actual bytes, not fabricated signature or arbitrary payload hash labelled signed document. Canonical payload digest separate field; approved proof retrieved only after scope and scan checks. Maintain quarantine and encryption; real customer document scanning remains external hardening.

## Lifecycle and invariants

Draft → Submitted → independent review → Returned (new revision) / Rejected / Authorized → Awaiting execution → Executing → Posted/Executed or Failed/retry. Expiry/cancel invalidates unconsumed authorization; reverse through authorized compensating entry, never delete. Keep request stage and financial state separate, including nonposting actions. Authorize and post are not interchangeable. Use conditional updates/locks, unique scoped idempotency key + payload hash, exact consumption; same key/same payload returns existing result, different payload rejected. Never double post under retries, concurrent approvals or response loss. Reconcile durable stage against actual financial event after crash. Branch/session/period and tenant/app constraints enforced server side; role changes and revoked sessions honored. Read-only sandbox denies every business mutation including direct APIs and member portal. Disable real egress, banking/payment execution, and production mode. Maintain immutable audit actor/assignee history and authorized masking.

## Migration

Reuse additive WP28 schema; add fields/indexes only if required. Backfill verified links only, never guess history. Migrate isolated clone, record before/after ledger, subledger, balances, attachment checks and row counts. Preserve original records/approved policies. Feature flag per tenant/workflow with rollback to existing secured behavior (no unsafe fallback, no duplicate posting). Reconcile in-flight tasks before rollback; no overwrite of financial history. Update schema drift and integration tests.
