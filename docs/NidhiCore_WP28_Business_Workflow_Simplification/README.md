# WP28 — Business workflow simplification & embedded compliance

**Status:** Proposed implementation specification, not a completion claim.  
**Date:** 11 December 2026  
**Repository:** `nandha3d/loanapp`  
**Integration branch:** `integration/nidhi-v4-customer-product`  
**Reviewed remote head:** `6f4977ec4362dc23e121de8775459c4ae0f863b3`  
**WP27 feature commit:** `f834fad622ed92c3dee5cb6e49bf15179ba520a5`  
**Target:** `https://nidhi.zolofunds.com/nidhi/login` (synthetic sandbox only)

## Outcome

A branch employee should create a member, deposit or secured loan using ordinary business language, with compliance checks embedded in the workflow. A checker reviews one understandable request, sees evidence and financial consequences, and authorizes the permitted stage. The software derives IDs, document digests, policy decisions and posting references internally. Compliance officers retain the detailed WP27 inspection tools. No control is removed.

## Read in order

| File | Purpose |
|---|---|
| [01-master-prd.md](01-master-prd.md) | Product scope, personas, requirements, navigation |
| [02-current-state-and-source-audit.md](02-current-state-and-source-audit.md) | Observed defects and exact code anchors |
| [03-ux-and-approval-design.md](03-ux-and-approval-design.md) | Screens, states, inbox and interaction patterns |
| [04-compliance-engine-contract.md](04-compliance-engine-contract.md) | N01–N13, automated vs human checks, evidence and validity |
| [05-backend-data-api-contract.md](05-backend-data-api-contract.md) | Orchestration, transactional boundaries and API design |
| [06-policy-administration-and-demo-data.md](06-policy-administration-and-demo-data.md) | Policy setup, sources, history and safe synthetic fixtures |
| [07-development-execution-plan.md](07-development-execution-plan.md) | Two-developer work packages and dependencies |
| [08-qa-and-release-gates.md](08-qa-and-release-gates.md) | Required regression, browser and hosted demo tests |
| [09-traceability.md](09-traceability.md) | New stories and original PRD coverage |
| [10-agent-execution-prompt.md](10-agent-execution-prompt.md) | Paste-ready agent instruction |
| [11-client-demo-walkthrough.md](11-client-demo-walkthrough.md) | Business-first staff training |
| `workflows/` | Detailed module PRDs, user stories and acceptance criteria |
| `wp28-stories.csv`, `wp28-acceptance-tests.csv` | Machine-readable delivery trackers |
| `baseline-requirement-crosswalk.csv` | All 129 original requirements mapped to WP28 review areas; original acceptance remains intact |

## Mandatory constraints

- Keep NidhiCore sandbox-only; no real money, public deposits, live banking or production activation.
- Do not rewrite financial engines or treat synthetic data as real CA/CS certification.
- Read existing code before implementation. New names in this package are proposed contracts, not existing endpoints.
- Preserve WP14–WP27 behavior and original 129 stories / 258 acceptance IDs. New WP28 IDs are additive; do not overwrite old statuses or fabricate test evidence.
- Verify the latest branch before starting, and reconcile any newer commits.
- Treat client demo release and production authorization as separate gates. No VPS/DNS changes without owner approval.
