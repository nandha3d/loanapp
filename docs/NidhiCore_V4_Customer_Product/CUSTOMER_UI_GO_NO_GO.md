# NidhiCore V4 release status

| Gate | Status | Evidence or dependency |
| --- | --- | --- |
| WP01 CI baseline | GO | [PR #23](https://github.com/nandha3d/loanapp/pull/23) merged into `nidhi-care` at `9bd67a75`. [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47791120845) passed on that commit. The V4 integration branch starts at the same SHA. |
| WP02 local workspace access contract | Merged | [PR #24](https://github.com/nandha3d/loanapp/pull/24) merged at `69741e65` after owner approval and [exact-head CI](https://github.com/nandha3d/loanapp/actions/runs/47793607645). [Post-merge CI](https://github.com/nandha3d/loanapp/actions/runs/47795390120) is the dependent branch gate. |
| Customer shell | Local verification passed | WP03 opened the dashboard from customer login, kept the engineering workbenches on their separate runtime and passed the [shell checks](RESPONSIVE_VALIDATION_REPORT.md). Integration review is pending. |
| Operational workflows | NO-GO | WP04–WP11 still require the customer implementations, authorized backend bindings and actual workflow evidence. |
| Customer UAT | NO-GO | Isolated approved hosting and data, pilot roles, all required browser journeys, issues resolved, and customer acceptance. |
| Production financial execution | NO-GO | Requires signed product, legal, accounting and statutory policies, approved banking and Tally, migration reconciliation, security and recovery verification, customer acceptance, and explicit capability release approval. |
| Member self-service and standing instructions | Optional | Separate pilot scope and provider approval. |

The baseline workflow ran 19 Nidhi SQL migrations against three disposable MySQL schemas with no schema drift. The ledger suite passed 20/20. The Developer 2 scenario and authenticated Chromium scenario each passed 1/1. All 185 calculations passed. Required Flutter checks passed. Android release jobs were outside this gate.

PR #11 remains open against its historical feature branch. Its head `13bdc233` is already an ancestor of the approved baseline. The repository owner can close that superseded PR.
