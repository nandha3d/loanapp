# WP29 developer execution plan

Parallel assignment proposal: Developer 1 owns domain services, migrations, rules, security, CI and data repair; Developer 2 owns UI, localization, user journeys, evidence viewer, browser automation. Both own financial acceptance and integration. Qualified compliance/CA/CS/legal reviewers own legal interpretation and approvals; developers cannot substitute for them.

| Phase | Developer 1 | Developer 2 | Exit |
| --- | --- | --- | --- |
| A | Source archival contract and safe intake | Library, document viewer, review queue | Exact source inventory and missing items |
| B | Clause schema, applicability resolver and versioned handlers | Rule detail, diff and version review | Reviewed candidate mapping, deterministic tests |
| C | Company cohort, operating restrictions and lawful service | Company eligibility/setup and remediation | Negative declaration and scope tests |
| D | Actual member/share/deposit/NOF/reserve checks | Embedded forms and calculation explanations | Deposit journeys + ledger checks |
| E | Secured loan/collateral/pricing and concurrent exposure | Loan/approval screens, trace detail | Sanction/funding boundary and idempotency |
| F | Branch, prudential, dividend and statutory calendar | Compliance snapshot, workpapers, exceptions | Manual/external requirements surfaced |
| G | Authorized projections and export contracts | All UI states, compare, history, locale | Maker/checker/viewer E2E |
| H | Synthetic repair, migrations, CI, backup/rollback | Hosted smoke and evidence reconciliation | Exact release revision and GO/NO-GO |

A/B/C are foundational. D/E/F can share fact-provider services, but no feature silently bypasses an unresolved dependency. G must start early with common components and integrate as real predicates become available. H must be tested throughout; only authorized deployment after gates. Do not add unnecessary UI redesign or change the accounting architecture.

## Tracking and deliverables

Use 47 requirement rows and 94 acceptance rows; all start unverified. Extend with clause-specific IDs where the legal review reveals additional requirements. Preserve all original and WP28 IDs; `registers/prior-requirement-impact.csv` is module-level candidate regression mapping, not assertion-level coverage. Agent must map actual individual criteria after inspecting original PRDs and tests.

Required repo outputs: `WP29_COMPLETION_REPORT.md`, `WP29_DEFECT_REGISTER.md`, `WP29_LEGAL_SOURCE_INVENTORY.md` (or generated CSV with review metadata), `WP29_CLAUSE_TRACEABILITY.md`, `WP29_BROWSER_E2E_REPORT.md`, `WP29_MIGRATION_REHEARSAL.md`, updated client manuals and `FINAL_GO_NO_GO.md`. Include source artifacts in approved document store or safe archive location, not secrets or real member files in Git. Each commit should identify work package and exact test evidence. No artificial completion claims.
