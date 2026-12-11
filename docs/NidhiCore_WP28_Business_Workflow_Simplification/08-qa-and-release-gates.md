# 08 — QA, acceptance and hosted release gates

## Required browser journeys

| Journey | Assertions |
|---|---|
| A: candidate to membership | Maker creates synthetic candidate; checker reviews genuine synthetic file; application approved independently; member register updated once; rejected duplicate remains blocked |
| B: membership to shares | Subscription quote, funding evidence, allotment and certificate; reconcile holdings and capital |
| C: FD/RD | Effective scheme, quote, pending application, approval, funding/receipt, ledger and certificate/schedule; stale quote, duplicate and limit breach denied |
| D: secured lending | Collateral intake/verification, quote, sanction, separate disbursement, repayment, revised schedule and closure; ledger and custody link |
| E: cash/bank | Teller open, cash receipt, reversal, transfer, cheque clearing, statement staging/confirm/match, close/reopen |
| F: governance | Active/expired/pending policy, source link status, actual digest, rejection/approval, statutory snapshot and audit chain; no fabricated historical checker |
| G: accounting/recovery | Voucher, trial balance, statements, aging/provisioning, batch execution and period restrictions |
| H: member portal | Own-account statements, requests, grievance status, read-only mutation denial, scoped synthetic payments only |

## Cross-cutting negative tests

- Wrong tenant/branch/member/subject; guess IDs and direct requests; unauthorized exports; read-only viewer, revoked session, expired grant and invite.
- Same actor maker/checker, stale/future/overlapping policy, missing limits, unresolved evidence, rule tampering, changed quote/amount/date, closed period, missing settlement, excessive exposure, compliance hold and allowed servicing.
- Upload unsupported/mismatched type, oversized or malicious content, digest mismatch, unauthorized download, legal hold and expired proof. Never use actual member PII in sandbox.
- Concurrent submit/review/execute, same idempotency key changed payload, crash/retry, ledger posting failure, duplicate bank line, reversal and reconciliation. No orphan approvals or fake success.
- Browser focus/keyboard, text wrapping, mobile and desktop, all six locales, no required technical IDs; screenshots with no credentials.

## CI gate

Use current package scripts (inspect before running): TypeScript, Prisma validation/generate, migrations on fresh MySQL with zero drift, i18n parity, financial calculations, Nidhi gates, core ledger, WP15–WP23 migrated suites, WP27 and WP28-specific tests, Chromium rendered journeys, production and Docker build, legacy regression. Do not skip failed tests. If prior run is green but not at new revision, rerun. Fix Windows/Linux cleanup and record artifacts. Acceptance criteria require individual assertions; broad report or old SHA is not sufficient.

## Release gates

1. Local engineering: all affected old/new criteria pass, no P0/P1 release defects, migration rehearsal and finance invariants.
2. Restricted hosted preview: owner approval, isolated synthetic DB, TLS, named expiring viewer account, read-only direct API denial, disabled real egress, application revision verified, health and backup/restore. Disable unverified modules/actions.
3. Interactive demo: additional explicit authorization, maker/checker/teller browser E2E on hosted synthetic tenant, no real banking, posting/replay/reversal and ledger reconciliation, cleanup and reset guard. Verify demo users cannot reach engineering/admin actions outside scope.
4. Production: NO-GO until actual professional/legal/provider approvals, real data/security/recovery acceptance and separate authorization. This work does not enable production.

After authorized VPS rollout verify existing ZoloFunds services, TLS, exact image digest/commit, migrations, health, sample workflows and rollback drill. Preserve database history; never reset shared DB. Update final GO/NO-GO separately for preview, interactive sandbox and production. Evidence includes expected/actual, test case, exact SHA/run ID, artifact link, date and reviewer. Keep unresolved statuses open.
