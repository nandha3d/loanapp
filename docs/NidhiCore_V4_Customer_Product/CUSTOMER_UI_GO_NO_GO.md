# NidhiCore V4 release status

| Gate | Status | Evidence or dependency |
| --- | --- | --- |
| WP01 CI baseline | GO | [PR #23](https://github.com/nandha3d/loanapp/pull/23) merged into `nidhi-care` at `9bd67a75`. [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47791120845) passed on that commit. The V4 integration branch starts at the same SHA. |
| WP02 local workspace access contract | Review pending | Scope, capability and profile checks provide the contract for WP03. Hosted UAT infrastructure and customer route separation remain open. |
| Customer shell and operational workflows | NO-GO | WP03–WP11 need implementation, review and actual workflow evidence. The [shared component audit](SHARED_COMPONENT_REUSE_MATRIX.md) and [legacy baseline screenshots](VISUAL_ACCEPTANCE_EVIDENCE.md) support that review. |
| Customer UAT | NO-GO | Isolated approved hosting and data, pilot roles, all required browser journeys, issues resolved, and customer acceptance. |
| Production financial execution | NO-GO | Requires signed product, legal, accounting and statutory policies, approved banking and Tally, migration reconciliation, security and recovery verification, customer acceptance, and explicit capability release approval. |
| Member self-service and standing instructions | Optional | Separate pilot scope and provider approval. |

The baseline workflow ran 19 Nidhi SQL migrations against three disposable MySQL schemas with no schema drift. The ledger suite passed 20/20. The Developer 2 scenario and authenticated Chromium scenario each passed 1/1. All 185 calculations passed. Required Flutter checks passed. Android release jobs were outside this gate.

PR #11 remains open against its historical feature branch. Its head `13bdc233` is already an ancestor of the approved baseline. The repository owner can close that superseded PR.
