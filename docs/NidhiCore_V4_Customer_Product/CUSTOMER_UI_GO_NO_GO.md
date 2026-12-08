# NidhiCore V4 release status

| Gate | Status | Evidence or dependency |
| --- | --- | --- |
| WP01 CI baseline | GO | [PR #23](https://github.com/nandha3d/loanapp/pull/23) merged into `nidhi-care` at `9bd67a75`. [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47791120845) passed on that commit. The V4 integration branch starts at the same SHA. |
| WP02 local workspace access contract | Merged | [PR #24](https://github.com/nandha3d/loanapp/pull/24) merged at `69741e65` after owner approval and [exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47793607645). [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47795390120/attempts/2) passed after a browser navigation retry. |
| WP03 customer shell | Merged | [PR #25](https://github.com/nandha3d/loanapp/pull/25) merged at `249abc80`. [Exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47800024840/attempts/2), [post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47802532254) and the [local shell checks](RESPONSIVE_VALIDATION_REPORT.md) passed. |
| WP04 Developer registry and local demo bootstrap | Verified local scope | Chromium verified the isolated synthetic database, secure invitation, first-admin login, and authenticator enrollment. Hosted deployment and customer UAT remain pending. [PR #31](https://github.com/nandha3d/loanapp/pull/31) |
| Operational workflows | Partial | Integration head `ce178a05` failed the deposits responsive check. V4.1 corrective work and current verification are tracked in [draft PR #32](https://github.com/nandha3d/loanapp/pull/32) and the [readiness report](../NidhiCore_V4/evidence/V4_1_FINAL_CUSTOMER_READINESS.md). |
| Customer UAT | NO-GO | Isolated approved hosting and data, pilot roles, all required browser journeys, issues resolved, and customer acceptance. |
| Production financial execution | NO-GO | Requires signed product, legal, accounting and statutory policies, approved banking and Tally, migration reconciliation, security and recovery verification, customer acceptance, and explicit capability release approval. |
| Member self-service and standing instructions | Optional | Separate pilot scope and provider approval. |

The baseline workflow ran 19 Nidhi SQL migrations against three disposable MySQL schemas with no schema drift. The ledger suite passed 20/20. The Developer 2 scenario and authenticated Chromium scenario each passed 1/1. All 185 calculations passed. Required Flutter checks passed. Android release jobs were outside this gate.

PR #11 remains open against its historical feature branch. Its head `13bdc233` is already an ancestor of the approved baseline. The repository owner can close that superseded PR.
