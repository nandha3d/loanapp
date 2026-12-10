# NidhiCore Finance — Client sandbox release pack

**Review date:** 10 December 2026 (IST)  
**Repository:** `nandha3d/loanapp`  
**Remote branch:** `integration/nidhi-v4-customer-product` (`origin/` is the local remote-tracking prefix)  
**Reviewed SHA:** `d63679d7783c584ee67fd0490bbf566d096d817c`  
**Decision:** GO for controlled local demonstration; NO-GO today for hosted client login until the hosted-demo gates pass; NO-GO for live financial execution.

The exact SHA's [integration CI](https://github.com/nandha3d/loanapp/actions/runs/48071684591) completed successfully. The existing customer workspace is explicitly local-only. The purpose of this pack is to expose a safe customer preview without enabling real financial operations or rebuilding the product. These documents are proposals and release criteria, not evidence of completed implementation.

## Documents

| Document | Audience | Purpose |
|---|---|---|
| [01-branch-and-prd-assessment.md](01-branch-and-prd-assessment.md) | Owner, lead, QA | Evidence, module coverage, gaps and go/no-go |
| [02-hosted-client-demo-prd.md](02-hosted-client-demo-prd.md) | Product, developers | Hosted preview requirements, user stories and acceptance criteria |
| [03-developer-execution-plan.md](03-developer-execution-plan.md) | Developers 1 and 2 | Work packages, dependencies, repository touchpoints and schedule |
| [04-demo-release-test-checklist.md](04-demo-release-test-checklist.md) | QA, release owner | Mandatory tests and signed release record |
| [05-demo-deployment-and-access-runbook.md](05-demo-deployment-and-access-runbook.md) | DevOps, operator | Existing local procedure, proposed hosted procedure, credential lifecycle and rollback |
| [06-client-demo-guide.md](06-client-demo-guide.md) | Prospective client | Client-facing walkthrough, limitations and invitation handover |

## Read first

Keep the local EnvKit and existing microlending editions intact. Build a separate hosted **sandbox** profile, isolated from both local engineering and any real customer systems. Initial external demo should default to read-only; an optional interactive sandbox can be released after additional simulation tests. Do not give clients a platform Developer or first-admin account. Do not put credentials into GitHub, Markdown, issue tickets, logs or CI artifacts.

No deployment, credential issuance, code modification, test execution or GitHub write was performed by this review. The previous PRD baseline has 22 modules and 129 module-level stories; this is a targeted review, not a fresh verification of each acceptance criterion. The exact release date depends on infrastructure, developer availability and tests.

## Expanded full-completion scope (supersedes demo-only sequencing where applicable)

- [07-full-completion-master.md](07-full-completion-master.md) — all 22 modules and staged gates.
- [08-full-developer-delivery-plan.md](08-full-developer-delivery-plan.md) — WP14–WP24.
- [09-full-demo-and-uat-gates.md](09-full-demo-and-uat-gates.md) — complete interactive demo and sign-off.
- `modules/` — 22 completion PRDs retaining 129 original story IDs and 258 original acceptance-test IDs and expected results.
- [completion-traceability.csv](completion-traceability.csv) — 129-row working backlog.
- [original-requirements-backlog.csv](original-requirements-backlog.csv) — unchanged baseline recovered from earlier package.

The original seven documents are retained (README expanded). D0 may go live before core completion; full D1 demo requires all agreed core work, and D2 includes approved optional modules. All original story-level statuses remain unverified until acceptance evidence is attached.

- [original-acceptance-tests.csv](original-acceptance-tests.csv) — unchanged 258-test baseline, with all results still not run.
