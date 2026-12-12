# Corrective PRD — WP28 closure

## Evidence and scope

The screenshot shows the Maker still sees technical policy forms, source URLs and repeated-letter hash fields. The previous source inspection at `3898a8db` found the same controls in the source. New shared workflow services are real, but the routine UI still requires separate command selection, manual finalize and decision IDs. WP28 completion report claims local gate tests, not all migrated database/browser acceptance. At that review the 86 new criteria were still Needs verification; hosted deployment is owner-reported. Refresh actual CI and source before implementation. Do not interpret a stitched long screenshot as proof of duplicate DOM content without testing.

| Defect | Priority | Source evidence / required outcome |
|---|---|---|
| WP28-F01 | P0 | `CustomerMembersClient.tsx`, `CustomerDepositsClient.tsx`, `CustomerLendingClient.tsx` contain required decision selects. Remove all such controls from ordinary forms; explicit request-stage binding on server. |
| WP28-F02 | P0 | Separate `Maker Policy Decision` section in member/deposit/lending UI. Move checks into the business action/draft. |
| WP28-F03 | P0 | `EmbeddedComplianceSubmitter.tsx` exposes Finalize Compliance & Unlock Action. Replace with server orchestration following genuine review; no extra Maker click. |
| WP28-F04 | P1 | Raw command option labels and IDs in registers. Use business labels and human-readable links. |
| WP28-F05 | P0 | `CustomerComplianceClient.tsx` retains repeated-letter hashes and free-text rule/source defaults. Use reviewed catalogue, upload and provenance. |
| WP28-F06 | P0 | `seed-nidhi-hosted-demo.ts` creates missing policies only; existing synthetic placeholders persist. Audited repair or replacement without rewriting signed records. |
| WP28-F07 | P1 | Repeated sections in long screenshots; reproduce in real viewport, verify single drawer/scroll container. |
| WP28-F08 | P1 | Legacy missing checker attribution. Show unknown with provenance; no inferred actor. |
| WP28-F09 | P0 | `resolveDecisionIdForOperation` may choose latest request by kind/subject; `finalizeWorkflowDecision` marks AUTHORIZED after recording even before demonstrating ALLOW. Verify and fix exact binding, non-ALLOW gating, races and execution tracking. |
| WP28-F10 | P0 | Static WP28 tests check some hash field names, not remaining decision controls or rendered journeys. All 86 acceptance criteria require genuine evidence. |

## Product goals

1. Every action starts from the relevant business record or clear New button; use guided forms and visible next action. Single immutable submission per stage; no technical task handoff.
2. System performs checks from approved facts and distinguishes machine evaluation from evidence requiring human review. Missing/stale/failed checks are actionable and cannot become pass by confirmation alone.
3. Checker receives a business-readable approval with exact amounts, documents, differences, rule explanation, authority and maker identity. Approve, return or reject; never approve own work or edit a submitted request.
4. After review, system prepares the authorized next stage without extra technical finalization. Only authorized domain execution changes financial state. If a mandatory maker-owned signature or step is legally/contractually required, refactor safely with approval or retain a clearly named business action (not a hidden impersonation). Do not declare requirement passed until resolved.
5. Everyday role navigation distinct from advanced administration. Existing WP27 inspection, exports and immutable history retained; least privilege and branch context enforced.
6. All 22 original modules represented; savings/member portal only as approved; native mobile/live provider scope not newly approved. No new rates, statutory interpretation or real financial activity.

## Outcomes and measurement

- Zero visible mandatory technical-plumbing controls in agreed ordinary workflows, including selects, text fields and copy/paste tasks. Count actual rendered controls for every role, locale and relevant state.
- One application submission and one independent review per required stage, not one per entire lifecycle; no manual preparation of policy decision before ordinary operations.
- No duplicate posting, incorrect authorization, unauthorized exposure or lost attribution in negative/concurrency tests.
- UAT: a staff tester follows business labels without developer/DB intervention; record task completion, observed clicks, elapsed time and blockers (no invented targets or benchmarks).
- Use illustrative figures only in prototype. Actual rate/term/amount limits and maturity come from approved canonical quote. No pass badges prefilled in real UI.
