# Client demo release — QA and go/no-go checklist

**All boxes start unchecked.** CI success on `d63679d` is verified historical baseline, not evidence for a future hosted deployment. Record exact SHA, artifact digest, environment, run date, test actor, actual output and evidence. No credentials in artifacts. Mark N/A only with owner approval and reason.

## D0 — mandatory before sending external preview access

| ID | Test | Expected result | Status/evidence |
|---|---|---|---|
| D0-01 | Recheck remote head and build exact artifact; integration suite | CI green, artifact SHA matches deployed code | Pending |
| D0-02 | Local demo and ordinary ZoloFund regressions | Existing routes/permissions unchanged | Pending |
| D0-03 | Deploy production-optimized runtime on approved HTTPS host | Valid TLS, correct canonical origin, secure cookies, no dev server | Pending |
| D0-04 | Wrong host/proxy headers, invalid flags, DB identity, wrong tenant | Fail closed; no alternate route bypass | Pending |
| D0-05 | Database and network isolation | Dedicated synthetic DB, separate keys, no connection to real systems | Pending |
| D0-06 | Live execution bypass attempts and outbound calls | Production execution remains disabled, no live bank/KYC/messages/payment effects | Pending |
| D0-07 | Provision twice; target collision; partial failure | Same target idempotent; mismatch denied; safe retry | Pending |
| D0-08 | Verify seed and reports | Synthetic only; ledger balances and subledgers reconcile; no private data | Pending |
| D0-09 | Personal invitation, set password, MFA, login | One-time, expiring, tenant/role bound; no secret logged | Pending |
| D0-10 | Expired/reused invite, brute force, revoke and sign-out | Denial, throttling, active sessions invalidated | Pending |
| D0-11 | Attempt platform Developer/engineering/legacy access | Denied in browser and direct endpoints | Pending |
| D0-12 | Viewer read routes and module scope | Only approved views and records; no internal diagnostics | Pending |
| D0-13 | Viewer calls all mutation APIs and Server Actions | Denied, no state/ledger changes; test altered role/branch/tenant parameters | Pending |
| D0-14 | Cross-prospect data and guessed ID checks | No reads, exports, writes or cache leakage across tenants | Pending |
| D0-15 | PDF/print/CSV and reports | Scope respected, DEMO watermark or clear demo label; formula safety retained | Pending |
| D0-16 | Dashboard, branch switching, key module views | No broken screens, empty data explained; visible sandbox banner | Pending |
| D0-17 | Desktop 1440/1024 and mobile 390/320; selected locales | No blocked controls or horizontal page overflow; accessible navigation | Pending |
| D0-18 | Backup/restore and reset boundary | Only target demo restored/reset; balances verified; audit recorded | Pending |
| D0-19 | Suspend ingress and revoke sessions | Demo inaccessible; no impact on local or live systems | Pending |
| D0-20 | Monitoring, rate limits, incident contact and expiry | Tested alerts; account expires at agreed time | Pending |
| D0-21 | Client walkthrough, support and confidentiality | Supported feature list approved; guide and secure delivery ready | Pending |

Existing commands found in package.json (run only against appropriately disposable synthetic environments using the repository's documented test runner):

```bash
npm run test:ci
npm run test:ci:nidhi
npm run test:ci:nidhi-dev2
npm run test:ci:nidhi-browser
npm run test:ci:nidhi-provisioning
npm run i18n:check
npm run build
```

Confirm the environment variables and test data prerequisites from current repository docs. Do not run migration or seed commands against production. Hosted D0 tests must be added and run separately; passing these existing commands alone does not pass D0.

## D1 — additional interactive sandbox checks

| ID | Journey | Evidence required | Status |
|---|---|---|---|
| D1-01 | B03 member application and independent approval | UI, member persistence, rejected wrong-role attempt | Pending |
| D1-02 | B04 share subscription/allotment and certificate | Approved postings, equity reconciliation, print label | Pending |
| D1-03 | B05 FD quote and approved simulated funding | Contract and cleared synthetic evidence; deposit liability matches GL | Pending |
| D1-04 | B06 RD quote and receipt | Exact allocation, replay and reversal/correction if enabled | Pending |
| D1-05 | B07 maturity simulation | Quote, liability, payout and closed states if enabled | Pending |
| D1-06 | B08–B09 secured loan and settlement | Existing verified synthetic collateral, eligibility, funding/repayment/release gates | Pending |
| D1-07 | B10 collection and receipt | Payment allocation, duplicate replay, reversal if enabled | Pending |
| D1-08 | B11–B12 teller close | Denomination count, approved variance, balance reconciliation | Pending |
| D1-09 | B13 synthetic bank and ledger views | Staged/imported states and no live transfer; approved postings only | Pending |
| D1-10 | B14–B15 approvals and report | Maker/checker separation, report reconciliation, no real filing | Pending |
| D1-11 | Abuse/limit tests, concurrent requests, reset | No overdraw, duplicate posting, cross-client effects or unrestricted financial execution | Pending |

Disable unverified journeys rather than show them as available. Full formal UAT B01–B16 remains a separate release.

## Release decision record

| Field | Value |
|---|---|
| Release SHA / artifact | Pending |
| Demo origin / isolated tenant reference (no secrets) | Pending |
| D0 pass / fail / exceptions | Pending |
| D1 pass / fail / not in scope | Pending |
| QA reviewer and evidence | Pending |
| Security/infra reviewer | Pending |
| Product owner approval | Pending |
| Client access window | Pending |
| Rollback owner and test | Pending |
| Production financial execution | MUST REMAIN DISABLED |

Any D0 failure means do not issue external access. Suspend immediately if an isolation or financial safety invariant is violated. Never waive those invariants. A controlled local demo can remain available.
