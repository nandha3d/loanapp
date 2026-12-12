# NidhiCore Finance | WP29 regulatory engineering

**Prepared 12 December 2026** · Engineering specification for review · Sandbox only

**Baseline:** `nandha3d/loanapp`, `integration/nidhi-v4-customer-product`, commit `50efd137c11446d84b6f1a1844fa9ddcc3f9b458`. [Baseline commit](https://github.com/nandha3d/loanapp/commit/50efd137c11446d84b6f1a1844fa9ddcc3f9b458) · [CI run 48939073801](https://github.com/nandha3d/loanapp/actions/runs/48939073801).

WP28 business-first experience stays in place. WP29 makes the underlying compliance claims explainable and versioned. Do not start a parallel financial engine or introduce new manual hash/decision ID steps.

**Deliverable:** 47 proposed requirements/user stories, 94 proposed acceptance tests, 8 work packages. The 129 original and 43 WP28 story IDs are preserved in the impact register; existing acceptance IDs must remain intact. The candidate legal catalogue is not an exhaustive, reviewed legal opinion. Expand it to every applicable clause and proviso before production. No legal activation or release approval is implied by these documents.

## Start here

| File | Use |
| --- | --- |
| [01 Master PRD](01-master-prd.md) | Goals, scope, roles and gates |
| [02 Source and defect audit](02-source-and-defect-audit.md) | Exact baseline code issues |
| [03 Official sources and review](03-official-sources-and-legal-review.md) | Archive plan, version applicability and unresolved questions |
| [04 Regulatory crosswalk](04-regulatory-crosswalk.md) | N01–N13 and initial clause-level coverage |
| [05 Rules, data and API contracts](05-engine-data-api-contract.md) | Shared evaluator, schema and server execution |
| [06 Financial validation examples](06-financial-validation-examples.md) | Reviewed arithmetic candidates and failure cases |
| [07 Compliance UI/UX](07-compliance-ui-ux.md) | Navigation, wireframes and state handling |
| [08 Migration and synthetic fixtures](08-migration-and-demo-data.md) | Repair existing records safely |
| [09 Developer plan](09-developer-execution-plan.md) | Ownership and sequencing |
| [10 QA and release gates](10-qa-and-release-gates.md) | Required evidence and approval |
| [11 Agent prompt](11-agent-execution-prompt.md) | Execute rather than reassess |

## Work package specifications

- [A — Source library](workflows/a-source-library.md)
- [B — Clause and version catalogue](workflows/b-rule-catalogue.md)
- [C — Company applicability](workflows/c-company-applicability.md)
- [D — Members, shares and deposits](workflows/d-members-deposits.md)
- [E — Secured lending](workflows/e-secured-lending.md)
- [F — Branches and prudential governance](workflows/f-prudential-governance.md)
- [G — Compliance UX](workflows/g-compliance-ux.md)
- [H — Migration and release](workflows/h-migration-release.md)

## Machine-readable tracking

- [Requirements](registers/wp29-requirements.csv)
- [Acceptance tests](registers/wp29-acceptance-tests.csv)
- [Prior requirement impact](registers/prior-requirement-impact.csv)
- [Source inventory](registers/regulatory-source-inventory.csv)
- [Candidate clause catalogue](registers/clause-catalogue-starter.csv)

## Stop conditions

No real-money execution. Never invent a Gazette citation, an approved document, a checker, a legal interpretation or a successful test. Keep mandatory unresolved conditions blocked. A simulated training success is not a statutory compliance certification. Deployment only after explicit approval and exact-revision verification. Production remains NO-GO pending engineering and professional gates.
