# WP28 corrective release — business-first UI/UX

**Baseline:** `nandha3d/loanapp`, `integration/nidhi-v4-customer-product`, commit `3898a8dbcb4d0b213e4a40384a54263523a0167f` (reviewed 11 Dec 2026). Owner reports this revision deployed at https://nidhi.zolofunds.com. No new live login, deployment or test execution is claimed here.

**Goal:** finish WP28, not introduce WP29 or another compliance overlay. An ordinary branch employee completes routine work entirely from business screens and an independent checker inbox. Technical evidence/decision plumbing is internal; statutory policy administration remains available to authorized specialists.

## Read in this order

1. [Agent execution prompt](10-agent-execution-prompt.md) — execute rather than report.
2. [Corrective PRD and defect register](01-corrective-prd.md).
3. [Information architecture and UI system](02-ui-ux-design-system.md), [screen wireframes](03-screen-wireframes.md), [role journeys and inbox](04-role-journeys-and-inbox.md).
4. [Backend and security contract](05-backend-and-security.md), [policy and seed correction](06-policy-and-demo-data.md).
5. [Eight workflow specifications](workflows/) with all 43 existing WP28 stories and 86 exact original acceptance criteria.
6. [Engineering plan](07-execution-plan.md), [QA and rollout](08-qa-release.md), [traceability and defect tests](09-traceability.md).
7. [HTML design reference](ui-prototype.html) — local illustrative interactions only; no API, no real financial computation, no deployed code.

## Definition of done

- Normal Maker / Checker / Teller pages no longer require raw command, rule, decision ID, hash, request key or technical finalization input. Advanced audit inspection remains read-only and permission-gated.
- Complete all 43 stories and 86 original criteria against the actual rendered UI and migrated DB; additionally pass the 24 corrective regression tests. Preserve original 129 stories/258 criteria and their historical evidence, re-run impacted tests. The copied baseline registers are requirements, not current execution results.
- Demonstrate new member → KYC → approved membership → shares → funded FD, secured loan → disbursement → repayment → day close, from named roles without visiting the policy admin screen. Do not collapse approval and financial execution where they are separate requirements.
- Full CI, actual screenshots, test/commit/run evidence and owner-approved release. Real money remains disabled. Optional scope and external approvals remain explicit; no fabrication or relaxed constraints.

## Repository integration

Place this folder under `docs/NidhiCore_WP28_Corrective_UI_UX/`. Retain original `docs/NidhiCore_WP28_Business_Workflow_Simplification/` and all prior release records. This supplement tightens their UX and verification expectations. If an older instruction conflicts with safety or canonical financial rules, preserve safety and record the decision for owner review. Start with current HEAD and compare to pinned baseline; do not reset the branch.
