# WP26 Acceptance Evidence

**Branch:** `integration/nidhi-v4-customer-product`  
**Verified Revision:** `ad16fd86ab37dacd763a9b5fb155f62a9dced688` (superseding WP25 baseline `46fe2c698ca87b8be65094caf7770ffd7e2a6c79`)  
**GitHub Actions CI Run:** `48762155783` (`11/11` executed application & Linux Chromium browser E2E jobs PASS)  
**Hosted Sandbox:** `https://nidhi.zolofunds.com` (`187.127.177.121`, `nidhicore-demo-app-1` + `nidhicore-demo-db-1`, `NIDHI_CORE`, `hosted_demo`, `productionExecutionDisabled: true`)

## Executed Verification Summary

| Suite / Gate | Scope | Observed Result |
|---|---|---|
| `npm run typecheck` | Full Next.js + TypeScript compilation (`tsc --noEmit`) | PASS (`0` errors) |
| `npm run i18n:check` | 6-locale parity (`en`, `ta`, `hi`, `te`, `kn`, `ml`) | PASS (`3,720` web baseline keys, `1,703` mobile key blocks) |
| `npx prisma validate` | Prisma schema validation | PASS |
| `npm run test:calc` | 185 financial calculation cases | PASS (`185/185`) |
| `npm run test:ci` | All 17 core CI suites (repayments, calc, roles, branch scoping, security, money-core, routing-core, `nidhi-gates`) | PASS (`59/59` in `test:nidhi-gates` including `tests/nidhiWp26Phase1.test.ts` & BUG-03/BUG-04 assertions) |
| `npm run test:ci:nidhi` | Migrated Gate B–F & 03–06 lifecycle | PASS (`20/20`) |
| `npm run test:ci:nidhi-dev2` | Migrated Developer 2 Gates E, F, H | PASS (`1/1`) |
| `npm run test:ci:nidhi-wp15` | Migrated GL & INT (`WP15`) | PASS (`4/4`) |
| `npm run test:ci:nidhi-wp16` | Migrated ORG, SEC & MEM (`WP16` + fail-closed branch authority for missing/expired/future/revoked/unapproved limits, DB approval rules, encrypted KYC) | PASS (`6/6`) |
| `npm run test:ci:nidhi-wp17` | Migrated SHR, MEM exit & FD claim (`WP17`) | PASS (`5/5`) |
| `npm run test:ci:nidhi-wp18` | Migrated PRD, FD & RD (`WP18`) | PASS (`4/4`) |
| `npm run test:ci:nidhi-wp19` | Migrated LON, COL & loan reschedules (`WP19` + `AC-INT-002-02`) | PASS (`5/5`) |
| `npm run test:ci:nidhi-wp20` | Migrated PAY, TEL & BNK (`WP20`) | PASS (`3/3`) |
| `npm run test:ci:nidhi-wp21` | Migrated REC & RPT (`WP21`) | PASS (`2/2`) |
| `npm run test:ci:nidhi-wp22` | Migrated REG, DOC, AUD & PLT (`WP22` + malware/active-content scan & quarantine, encrypted evidence, templates, consent/reminders, audit explorer, access review, redaction, incidents, calendar) | PASS (`6/6`) |
| `npm run test:ci:nidhi-wp23` | Migrated SAV & PORT (`WP23` + savings reconciliation, service request approval, grievance encrypted evidence & resolution) | PASS (`3/3`) |
| `npm run test:ci:nidhi-browser` (Linux CI Run `48762155783`) | `tests/e2e-business/nidhiBrowserApi.test.ts` rendered Chromium E2E across B01–B16 + WP26 UI flows (`Loan Rescheduling`, `Staff Role Approval`, `#tab-governanceOps`) | PASS (CI `ubuntu-latest`) |
| `python scripts/render-nidhi-release-matrix.py --check` | Register schema, 129 stories, 258 criteria, totals | PASS (`0` errors) |

## Hosted VPS Deployment, Route Isolation & Backup/Restore Evidence (`187.127.177.121`)

- **Health & Edition Guard:** `/api/nidhi/customer/health` returned `{ ok: true, db: 'connected', edition: 'NIDHI_CORE', workspace: 'hosted_demo', demoMode: 'interactive', productionExecutionDisabled: true }`.
- **HTTPS Routes:**
  - `https://nidhi.zolofunds.com/nidhi/login` -> `HTTP 200` (Staff login)
  - `https://nidhi.zolofunds.com/nidhi/member/login` -> `HTTP 200` (Member login)
  - `https://nidhi.zolofunds.com/login` -> `HTTP 404` (Intentional `NIDHI_CORE` route guard in `proxy.ts` / `lib/nidhi/edition.ts`, rules `NIDHI-25` / `NIDHI-32`)
  - `https://nidhi.zolofunds.com/api/health` -> `HTTP 404`, `/api/cron/npa-classify` -> `HTTP 404` (Unauthenticated internal/cron routes denied)
  - `https://app.zolofunds.com/login` -> `HTTP 200` (Existing ZoloFunds ERP unaffected)
- **Live Backup & Restore Drill (`nidhicore-demo-db-1`, `nidhi_sandbox_hosted`):**
  - `BACKUP_SHA256`: `5a87c2798b4080c4f0e8a1c3f567aef11c29cb3067d21ea327f9f9bfa420e31e`
  - `BACKUP_MS`: `2644` ms | `RESTORE_MS`: `294750` ms
  - Table & Trigger Parity: `SRC_COUNTS=7 7 14 0 0` == `DST_COUNTS=7 7 14 0 0`, `SRC_TRIGGERS=2` == `DST_TRIGGERS=2`
- **External Approvals Still Pending:**
  - CA/CS sign-offs (`AC-GL-001-02`, `AC-INT-001-01`), payment provider & legal approval (`AC-PORT-004-01`, `AC-PORT-004-02`), and owner-signed RPO/RTO SLA (`AC-PLT-005-02`) remain explicitly pending.
