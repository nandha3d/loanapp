# Gate A evidence and status

**Status:** Synthetic readiness verified for edition isolation, scoped web and Flutter reads, and independent policy review. Dedicated deployment, signed statutory applicability, provider provisioning, and real-device UAT are open release checks. Production activation is disabled.

**Branch:** `feature/nidhi-financial-foundation` targets `nidhi-care` in `nandha3d/loanapp`. Evidence was collected on 3 December 2026 against the same implementation commits. Existing local module removals and specification drafts were left in the original checkout.

## Requirement trace

| Requirement | Implementation | Evidence | Remaining work |
|---|---|---|---|
| 01.1, route isolation | [Route inventory](route_inventory.csv) and default-deny rules in `lib/nidhi/edition.ts`, enforced in `proxy.ts` | Representative denied routes tested in `tests/nidhiGateA.test.ts` | Review deployment rewrites, navigation, provider callbacks, direct actions and device deep links against the inventory |
| 01.2, edition and dedicated deployment | Trusted sandbox profile, loopback origin and database restrictions, single tenant boot check | Config tests reject missing, mismatched and production configuration. MySQL fixture and Next runtime boot use a dedicated local database. | Validate separately provisioned deployment, DB grants, file storage, secrets, provider resources and backups |
| 01.3, existing loan channels and scope | `requireMobileContext` checks the route, separate token issuer, current staff role, module grant and active authorized branch. Nidhi web sessions use edition-bound Auth.js credentials. Cron, all four provider webhook handlers, and wallet disbursement have separate guards. Sandbox refresh tokens rotate atomically. | Scoped customer and loan reads, wrong branch and module rejection, token isolation, blocked renewal and origination, direct webhook denials, concurrent refresh with one successor, and zero cash-book and journal writes | Complete direct action and device route coverage and review settlement paths for lawful existing obligations |
| 01.4, branding and parity | Web and Flutter read workspaces share the scoped v1 API and the server-formatted principal display. Both include six-language labels. | Browser checked credential sign-in, scoped branch selection and loan list, sign-out, private session payload, and no overflow at 320 px. Flutter 3.44.0 widget tests verified session serialization, read navigation, and legacy deep-link denial at 320 px. See [desktop](nidhi-workspace-desktop.png), [320 px web](nidhi-workspace-320.png), and [320 px Flutter widget](nidhi-flutter-320.png). | Test the signed dedicated mobile build on an emulator and a real device. Isolated provider integration still requires provisioning. |
| 01.5, historical data | Retains existing Prisma schema and migrations | Prisma schema validation | Classify dormant paths and audit historical rows before migration |
| 01.6, branch bootstrap | Synthetic three-branch fixture in `tests/e2e-business/nidhiGateA.test.ts` | Owner sees only two assigned branches. Company-wide selection and third branch access fail. | Confirm legal entity, three approved branches, roles, first administrator and client provisioning |
| 02.1–02.3, versioned review | `lib/nidhi/policy.ts` evaluates signed rule outcomes. `lib/nidhi/policyStore.ts` stores immutable proposals, separate approvals and branch-scoped, idempotent decisions. MySQL triggers guard these records. | Synthetic tests cover current and missing approvals, stale and wrong-scope facts, self-approval, unsigned rules, concurrent overlapping approvals, duplicate decisions, and attempted SQL mutations | Verify real signatures and legal entity documentation, evaluate authoritative rule inputs, and re-evaluate inside future financial transactions with an aggregate capacity lock |
| 02.4–02.6, live enforcement and approvals | Appointed reviewers reach a scoped web register. Only the checker can approve with same-origin JSON and an evidence hash. Draft submission uses the guarded offline service. | Playwright showed maker denial and a separate checker approval backed by EnvKit MySQL. Approved synthetic assessments still return `executionAllowed: false`. See the [policy register](nidhi-policy-review.png). | Live signature and appointment verification, business exception and notification flows, production activation controls, and signed client approvals |

## Approval register

All entries are pending. The client company secretary must determine legal applicability for the specific entity. Current official references include the [2022 Gazette amendment](https://www.mca.gov.in/bin/dms/getdocument?mds=LTZyclKMNK0LX6JwM%252BaPeA%253D%253D&type=open) and [MCA advisory](https://www.pib.gov.in/PressReleaseIframePage.aspx?PRID=2314436&lang=2&reg=48). Synthetic fixture rule results model a signed assessment and carry no statutory parameter values.

| Rules | Owner and evidence needed | Tests still needed before activation | Blocked capability |
|---|---|---|---|
| N01–N03 | Company secretary. CIN, declaration and entity history, membership and share applicability. | Eligibility and legacy exception cases | New business, membership and shares |
| N04, N07–N08 | Company secretary and CA. Audited deposits, net owned funds, reserve positions, profitability and interpretation of band boundaries. | Below, equal and above limits, stale snapshots and cross-branch capacity concurrency | Deposit acceptance and lending |
| N05–N06, N10 | Company secretary and CA. Effective rate schedules, tenor and premature closure, deceased-holder settlement and approved pricing examples. | Boundary dates, approved historic snapshots and exact monetary examples | Deposit publication, renewal, early closure and loan pricing |
| N09, N13 | Company secretary, CA and management. Eligible security, exposure, repayment, nominee and recovery controls. | Security and exposure boundaries, verified obligations and accounting consequences | Funded secured loans, payout, repayment and recovery |
| N11 | Company secretary. Branch approvals and written field collection applicability. | Approved operating locations and field staff permissions | Field deposit acceptance |
| N12 and cross-cutting | CA, company secretary and management. Dividend, provisioning, filings, tax, cash, data retention and KYC applicability. | Approved thresholds, reconciliations, maker-checker and statutory outputs | Dividend, live import and compliance operations |

## Reproducing the synthetic checks

Set `DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox`, `NIDHI_TENANT_ID=synthetic-company` and `NIDHI_ORIGIN` to the exact loopback server origin. Set `DATABASE_URL` to a new local database named `nidhi_sandbox_*`. Use dedicated disposable signing and encryption keys. Load the schema with `prisma db push --skip-generate` against that empty database. Run `npm run test:e2e-nidhi-gate-a` once per empty database. The test creates its own synthetic records and refuses to seed a database with tenant records. Start Next with an explicit loopback hostname if testing HTTP. Use separate provisioning and least-privilege application credentials for a longer-lived demo.

For the policy integration test, load the pre-policy schema into a separate empty sandbox database and apply `20261203170000_nidhi_policy_governance/migration.sql` using MySQL. The SQL installs immutability triggers that `db push` alone cannot create. Run `prisma generate` from the current schema and `npm run test:e2e-nidhi-policy`. The test creates synthetic maker and checker accounts and supplies their deployment-owned IDs. Offline governance functions stay closed unless both `NIDHI_POLICY_MAKER_ID` and `NIDHI_POLICY_CHECKER_ID` name different authorized identities.

## Test record

| Check | Result |
|---|---|
| `npm run test:calc` before and after changes | Exit 0, 185/185 each |
| `npm run test:nidhi-gate-a` | Exit 0, four tests |
| `npm run test:e2e-nidhi-gate-a` | Exit 0, one integrated scenario, disposable MySQL 8.4. The test harness uses the repository's server-only shim. |
| Policy migration and `npm run test:e2e-nidhi-policy` | Exit 0. Applied additive migration to the previous schema on a disposable EnvKit MySQL 8.4 instance. Prisma reported no schema differences. One integration scenario passed, including parallel approvals and decisions and MySQL immutability checks. |
| `npm run test:security`, `npm run test:branch-scoping`, `npm run test:portal-routing`, `npm run test:proxy-public` | Exit 0 |
| `npm run typecheck`, `npm run i18n:check`, `npm run db:validate`, targeted ESLint and whitespace checks | Exit 0 |
| Next.js 16.3 loopback HTTP smoke | Seven expected responses. Anonymous loan read returned 401. Loan origination, legacy chits, cron, webhook, web session and web approval requests returned 404. |
| Next.js web workspace browser smoke | Credentials sign-in, authorized branch switch, scoped loan list, invalid `all` branch denial, private session payload, 320 px fit, sign-out and re-authentication redirect passed. The initial HTTP smoke above predates dedicated web session endpoints. |
| Flutter workspace widget and router tests | 8 tests passed under Flutter 3.44.0. Targeted Flutter analysis found no issues. The widget renders against synthetic Dio responses. API reads and isolation are separately exercised on EnvKit MySQL. |
| Policy review browser smoke | Maker can read the register, cannot see the approval action, and receives 403 on direct approval. The appointed checker approved an eligible future synthetic version and the refreshed register showed the persisted outcome. A cross-origin approval request received 403. |
| Full release and device UAT | Pending. The corrected integration scripts cover retained microlending and NidhiCore. Production provisioning and signed device UAT still require release authorization. |

## PR #4 merge review

Tested implementation commit `c99c7e1d0f8ae0edc59961fc6226536a2d67772e` on 4 December 2026.

| Command | Result |
|---|---|
| `npm run test:nidhi-gate-a` | Four tests passed. Ledger post, reversal, outbox and reconciliation requests returned 404 under the sandbox route gate. The ledger transaction entry point rejected both legacy and production-mode contexts. |
| `npm run test:e2e-nidhi-gate-a` and `npm run test:e2e-nidhi-policy` | One passed in each suite on separate EnvKit MySQL 8.4.4 databases. The route suite verified scoped staff reads and zero financial writes. The policy suite verified separate reviewers, immutable decisions and concurrency. |
| `npm run play:policy` and `npm run play:policy:check` | Regeneration retained only the microlending workspace and `portfolio.read`. The policy version and approval evidence stayed unchanged. Reviewed the Flutter 3.44.0 lockfile resolution and the generated policy. |
| `flutter test`, `flutter test --dart-define=PLAY_RELEASE=true test/play_staff_app_test.dart`, and `flutter analyze --no-fatal-infos` | 86 Flutter tests and four Play-profile tests passed. Analysis exited zero with informational findings. |
| `npm run test:play-staff:db` and `python tests/play_bundle_verifier_test.py` | Four passed in each suite. |
| `E2E_BASE_URL=http://127.0.0.1:33180 npm run test:mobile-parity-api` | 38 static route contracts, 12 audit cases and three HTTP checks passed. The loopback server used a clean export of the tested commit and disposable MySQL. |

Independent Developer 2 review is required before merge. The protected signed Play and real-device Nidhi rollout are separate release checks.
