# WP26 Acceptance Evidence

**Branch:** `integration/nidhi-v4-customer-product`  
**Baseline Commit:** `46fe2c698ca87b8be65094caf7770ffd7e2a6c79`  
**Verification Environment:** Local MariaDB (`127.0.0.1:3307`, fresh disposable `nidhi_sandbox_local_test` schema with all 25 Nidhi SQL migrations and zero Prisma drift), Node/TSX unit & integration runners.

## Executed Verification Summary

| Suite / Gate | Scope | Observed Result |
|---|---|---|
| `npm run typecheck` | Full Next.js + TypeScript compilation (`tsc --noEmit`) | PASS (`0` errors) |
| `npm run i18n:check` | 6-locale parity (`en`, `ta`, `hi`, `te`, `kn`, `ml`) | PASS (`3,682` web baseline keys, `1,703` mobile key blocks) |
| `npx prisma validate` | Prisma schema validation | PASS |
| `npm run test:calc` | 185 financial calculation cases | PASS (`185/185`) |
| `npm run test:ci` | All 17 core CI suites (repayments, calc, roles, branch scoping, security, money-core, routing-core, `nidhi-gates`) | PASS (`59/59` in `test:nidhi-gates` including `tests/nidhiWp26Phase1.test.ts`) |
| `npm run test:ci:nidhi` | Migrated Gate B–F & 03–06 lifecycle | PASS (`20/20`) |
| `npm run test:ci:nidhi-dev2` | Migrated Developer 2 Gates E, F, H | PASS (`1/1`) |
| `npm run test:ci:nidhi-wp15` | Migrated GL & INT (`WP15`) | PASS (`4/4`) |
| `npm run test:ci:nidhi-wp16` | Migrated ORG, SEC & MEM (`WP16` + WP26 branch authority, DB approval rules, encrypted KYC) | PASS (`6/6`) |
| `npm run test:ci:nidhi-wp17` | Migrated SHR, MEM exit & FD claim (`WP17`) | PASS (`5/5`) |
| `npm run test:ci:nidhi-wp18` | Migrated PRD, FD & RD (`WP18`) | PASS (`4/4`) |
| `npm run test:ci:nidhi-wp19` | Migrated LON, COL & loan reschedules (`WP19` + `AC-INT-002-02`) | PASS (`5/5`) |
| `npm run test:ci:nidhi-wp20` | Migrated PAY, TEL & BNK (`WP20`) | PASS (`3/3`) |
| `npm run test:ci:nidhi-wp21` | Migrated REC & RPT (`WP21`) | PASS (`2/2`) |
| `npm run test:ci:nidhi-wp22` | Migrated REG, DOC, AUD & PLT (`WP22` + WP26 encrypted evidence, templates, consent/reminders, audit explorer, access review, redaction, incidents, calendar) | PASS (`6/6`) |
| `npm run test:ci:nidhi-wp23` | Migrated SAV & PORT (`WP23` + WP26 savings reconciliation, service request approval, grievance encrypted evidence & resolution) | PASS (`3/3`) |
| `python scripts/render-nidhi-release-matrix.py --check` | Register schema, 129 stories, 258 criteria, totals | PASS (`0` errors) |

## Note on Browser E2E & Hosted Deployment

- `tests/e2e-business/nidhiBrowserApi.test.ts` server teardown (`manageBrowserServer`) was updated for Windows `exit` event handling, but full local multi-server Next.js + Chromium execution timed out/hung on Windows process handles and should be verified on Linux (`ubuntu-latest`) GitHub Actions upon push.
- `nidhi.zolofunds.com` is deployed on Hostinger VPS `187.127.177.121` (`127.0.0.1:3100`, isolated `nidhi_demo_db`) at baseline `46fe2c69`; DNS `A` record, Certbot HTTPS, and WP26 redeploy/rollback drill remain pending owner action.
- External CA/CS, banking, payment provider, statutory, and owner sign-offs remain explicitly pending (`Pending approval` / `Partial`).
