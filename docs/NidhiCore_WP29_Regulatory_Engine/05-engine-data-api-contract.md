# Shared rule-engine, database and API contracts

## Architectural boundary

```text
Official source archives -> reviewed clause revisions -> published regulatory bundle
                                         |
Company facts/cohort + approved company policy + exact product version + request
                                         |
                Canonical fact provider and applicable clause resolver
                                         |
                Deterministic predicates + scoped human evidence review
                                         |
     Preview -> immutable revision -> independent checker -> execute-time recheck
                                         |
                    Canonical domain service + financial event + ledger
                                         |
                 Immutable audit snapshot + user-friendly drill-down
```

Use current Prisma models, transaction boundaries and canonical services; names below are proposed logical entities, not claims about existing schema. Prefer additive migrations and compatibility projections. Do not implement a competing accounting engine.

| Entity | Required fields and invariants |
| --- | --- |
| RegulatorySourceArtifact | issuer, notification, published/commencement dates, original/final URL, archive key, byte digest, pages, verification state, retrieval event |
| StatutoryClauseRevision | stable clause ID, exact legal citation, source artifact/page, paraphrase, supersedes, legal effective interval, applicability predicate/version, evaluator key/version, typed parameter values, evidence contract, review status |
| RegulatoryBundle | exact immutable clause revision IDs, digest, effective period, reviewed by, independent publication approval, status |
| CompanyApplicabilityProfile | tenant/company, incorporation/declaration and Gazette reference, applicable cohort, financial statement refs, valid dates, review and provenance |
| CompanyPolicyVersion | company/tenant scope, bundle ref, effective period, business constraints, maker/checker, approved snapshot, history |
| EvaluationSnapshot | scope, workflow revision, operation/stage, request payload hash, policy/bundle/product/handler versions, evaluation/business/value timestamps, fact references, clause results, overall disposition |
| ClauseResult | applicable flag/reason, source and rule revision IDs, expected/observed typed values with units, formula trace, state, evidence refs, fact timestamps, reviewer if required |
| Authorization | evaluation ID, exact subject/amount/currency/scope/payload, stage, validity, maker/checker, consumed event, uniqueness and replay key |
| ProvenanceAnnotation | original record/field hash, corrected source reference or missing evidence flag, reason, author/approval, timestamp, prior annotation chain; never replaces original |

Store server-generated canonical serialization digests over actual immutable bytes and fact snapshots. Hash does not prove a signature. Approval and professional review are different entities. Keep external approvals pending until actual evidence is provided. Use decimal money arithmetic, reviewed rounding, Asia/Kolkata business calendar, separate timestamp and effective/business/value date; do not derive historical legal applicability from wall clock alone.

## Evaluation contract

```ts
// Proposed shape; integrate with existing command schemas, not public arbitrary JS.
type Result = 'PASS' | 'FAIL' | 'NEEDS_REVIEW' | 'MISSING_EVIDENCE' |
  'NOT_APPLICABLE' | 'STALE' | 'UNKNOWN_HISTORICAL';
// Server-owned facts, rule revisions and handlers only.
evaluate({ tenant, company, branch, subject, command, stage, valueDate,
  businessDate, immutableRequestRevision, policyVersion, productVersion }): EvaluationSnapshot;
```

Determine applicability first. Missing applicability facts are review-required, not not-applicable. Resolve exactly one approved effective revision per clause and reviewed cohort. Select typed parameters and approved handler; no user-supplied expression or code execution. Derive actual amounts/terms from server-side immutable request and authoritative audited statements, ledger, subledger, membership, collateral, calendar and document records. Record expected/observed and source. Where human or external evidence is needed, require independent scope-appropriate review; cannot override hard statutory failure. Overall business authorization must be separately checked. Existing-obligation exception must be command-specific, reviewed and audited, not blanket ALLOW. Non-applicable checks have explicit reasons; unknown historical facts are never converted to PASS.

## API surface (logical; use existing `/api/nidhi/customer/*` routing conventions)

| Endpoint/operation | Role | Behavior |
| --- | --- | --- |
| List/read regulatory source and archived page | Authorized reader | Tenant policy visibility, archive integrity, safe download, no credentials or raw storage key |
| Propose source/clause/bundle revision | Product curator | Typed inputs, evidence refs, pending review, no activation |
| Review/publish revision | Independent reviewer/publisher | Require completed professional review and correct authority; immutable revision |
| Compare bundles/policies at date | Authorized reader | Meaningful differences, unchanged clauses, scope and dates |
| Preview compliance | Scoped maker | Use exact normalized payload and server facts; returns snapshot/results, no financial write |
| Submit workflow revision | Maker | Persist evidence and checks via WP28; no client outcomes or manual technical IDs |
| Review/return/reject | Independent checker | Optimistic revision and evidence checks; authorize next stage only when requirements satisfied |
| Execute | Authorized financial role | Re-evaluate current facts within canonical transaction; consume matching authorization, atomically post once |
| Read decision detail | Scoped reader | Recorded facts/outcomes and linked evidence/events; annotate historical unknowns |
| Dry-run/apply fixture repair | Approved ops | Explicit synthetic scope; audit and idempotency; no application-facing arbitrary reset |

## Transaction integrity and concurrency

- Bind tenant, appType, company, branch, subject, command/stage, payload digest, amount, product, bundle, policy, facts and expected workflow revision. A stale policy, changed payload or materially changed facts invalidates authorization and returns to appropriate review. No lookup by subject alone.
- Capacity and exposure checks must lock the relevant company-level aggregate/reservation or use serializable compare-and-retry. Compute projected balance using authoritative posted amounts and non-duplicated reservations. Recheck inside transaction before posting. One request/one event; repeat exact request returns original result without duplicate financial mutation. Cross-tenant or changed request cannot reuse approval.
- Resolve operation-specific permissions in server code, including read-only demo, expiration, role grant, independent checker and branch authority; test every direct API, batch/import and scheduled job. No client-provided PASS, trusted actor IDs or unrestricted policy overrides.
- Preserve history and immutable approved versions. Reversals are compensating events with independent approval and applicable reviewed servicing rules. Never silently alter historical journals or prior facts.
- Log correlation IDs, source/handler digests, exact tested revision, reviewer, event and errors without leaking sensitive KYC data. Default-deny missing mandatory requirement, unknown command or missing canonical fact provider.

## Migration and performance

Index scoped effective-date, source revision, authorization consumption and event links. Enforce non-overlap per applicable cohort using transactional publication checks; avoid broad date-only policies. Cache public reviewed bundles by immutable digest, never mutable financial facts or tenant-scoped evidence in shared cache. Add explainable stable error codes mapped to localized business language. Backfill historical records with annotations only; do not manufacture old snapshots. Confirm schema drift zero and rollback compatibility on disposable migrated MySQL.
