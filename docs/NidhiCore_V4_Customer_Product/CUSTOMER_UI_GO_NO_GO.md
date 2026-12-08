# NidhiCore V4 release status

| Gate | Status | Evidence or dependency |
| --- | --- | --- |
| WP01 CI baseline | GO | [PR #23](https://github.com/nandha3d/loanapp/pull/23) merged into `nidhi-care` at `9bd67a75`. [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47791120845) passed on that commit. The V4 integration branch starts at the same SHA. |
| WP02 local workspace access contract | Merged | [PR #24](https://github.com/nandha3d/loanapp/pull/24) merged at `69741e65` after owner approval and [exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47793607645). [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47795390120/attempts/2) passed after a browser navigation retry. |
| WP03 customer shell | Merged | [PR #25](https://github.com/nandha3d/loanapp/pull/25) merged at `249abc80`. [Exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47800024840/attempts/2), [post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47802532254) and the [local shell checks](RESPONSIVE_VALIDATION_REPORT.md) passed. |
| WP04 Developer registry and local demo bootstrap | Partial | Chromium verified draft creation, scope, replay and plan validation. The operator command prepared a separate synthetic company database. Secure admin invitation, hosted deployment and customer UAT remain pending. See the [registry runbook](WP04_DEVELOPER_PROVISIONING.md). |
| Operational workflows | Local complete (CI pending) | All WP05–WP11 customer modules, Maker policy decision UI (`CustomerPolicyDecisionPanel`), DB-delegated authority checks, 6-locale parity (`3378` keys), and Chromium + EnvKit MySQL E2E journeys (`test:e2e-nidhi-ledger` 20/20, `test:e2e-nidhi-browser` 1/1 across 21 SQL migrations, 0 drift) are complete on `integration/nidhi-v4-customer-product`. Merge to `nidhi-care` remains gated on passing GitHub Integration CI for the pushed commit. |
| Customer UAT | NO-GO | Isolated approved hosting and data, pilot roles, all required browser journeys, issues resolved, and customer acceptance. |
| Production financial execution | NO-GO | Requires signed product, legal, accounting and statutory policies, approved banking and Tally, migration reconciliation, security and recovery verification, customer acceptance, and explicit capability release approval. |
| Member self-service and standing instructions | Optional | Separate pilot scope and provider approval. |

The baseline workflow ran 19 Nidhi SQL migrations against three disposable MySQL schemas with no schema drift. The ledger suite passed 20/20. The Developer 2 scenario and authenticated Chromium scenario each passed 1/1. All 185 calculations passed. Required Flutter checks passed. Android release jobs were outside this gate.

PR #11 remains open against its historical feature branch. Its head `13bdc233` is already an ancestor of the approved baseline. The repository owner can close that superseded PR.
