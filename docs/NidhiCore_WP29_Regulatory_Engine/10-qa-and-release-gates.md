# QA, traceability and release acceptance

## Required verification layers

- Source identity: exact notification and page, archive bytes/hash, source health, wrong PDF/HTML rejection, approval distinction, amendment supersession and date boundary.
- Applicability: old/new cohorts, missing/denied/deemed status, active vs pending/expired policy, source not reviewed, multiple applicable versions, legal vs company constraints. Approved historical decisions unchanged.
- Rule contracts: every leaf has positive, negative, boundary, unknown and exception tests; test not-applicable separately. Use reviewed golden examples and property tests for precision, dates, rounding, cohort, rates, liability, reserve, LTV, exposure and NPA.
- Integration: all guarded commands and stages, direct API/import/job route coverage, canonical ledger, no mutation on denial, one balanced posting, idempotency, recheck on changed facts, concurrent limit races, reversal and recovery. Migrate disposable MySQL, validate Prisma and no drift.
- Security: role/tenant/company/branch boundaries, no self-approval, revoked/expired grants, read-only mutation denial, malicious source URL/upload, artifact access, CSV injection, no hidden production mode. Retain all WP25–WP28 security regressions.
- Browser: actual rendered role-specific business journeys, source viewer, compare, approval, blocked FD and loan, snapshot missing vs shortfall, historical unknown and repaired link. 6 locales and 5 viewports; not merely presence of a field or HTTP 200. Capture exact assertion evidence.

## CI requirements

Discover actual package commands in current repo. Include typecheck, lint, Prisma validate, i18n, calculations, Nidhi gates, migrated ledger + WP15–WP23, provisioning, browser, WP28 corrective and new WP29 clause and migrated integration suites in hosted CI. Include production web build and Docker images. Do not weaken assertions, skip tests or rely on local working tree evidence. Run at final commit SHA; record CI run/job, test file/assertion, input, expected, observed and artifact. Document any skipped mobile packaging separately; no native app release claim.

## Acceptance register

94 new acceptance rows are initial minimum, not a cap on tests. Preserve the 129/258 original, 43/86 WP28 and 24 corrective regression IDs. Reconcile open five baseline external criteria (financial posting and calculation signoff, payment provider/legal and reversal acceptance, RPO/RTO approval) against latest repo. Do not copy old PASS counts into new revision without valid evidence. New statuses: Not run, Pass, Fail, Partial, Pending external review, Pending deployment, Not applicable (with explicit reason and approval). Use exact SHA and artifact for Pass. Clause inventory must extend to all legally applicable requirements even if not represented in this starter register.

## Gates

| Gate | Required result | Decision owner |
| --- | --- | --- |
| G0 Source/legal readiness | Reviewed exact archives, complete applicability and approved interpretations for intended use; pending legal items visible | Professional reviewer + product compliance |
| G1 Engineering | All agreed engineering assertions pass at pinned commit; no unreviewed law silently passes | Engineering/QA |
| G2 Restricted synthetic preview | Authorized isolated hosted revision, HTTPS, role access, truthful synthetic labels, no real-money execution, backup/rollback | Owner + QA |
| G3 Interactive synthetic sandbox | G1 + all permitted simulated operations and negative paths accepted, no misleading compliance claims, unsafe features disabled | Owner + QA + compliance |
| G4 Production | All applicable statutory/professional approvals, legal eligibility, external provider acceptance, security/recovery/monitoring and formal go-live authorization | Owner + authorized professionals |

G2/G3 training may use explicitly labelled reviewed-for-simulation bundles with unresolved statutory issues shown honestly and unsafe workflows disabled. Never imply legal signoff. Production stays NO-GO until G4. Latest prior GO does not authorize deployment of new code. No unapproved VPS/DNS or real-money change.
