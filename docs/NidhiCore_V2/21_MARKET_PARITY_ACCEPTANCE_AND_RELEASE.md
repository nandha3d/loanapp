# 21 — Market-parity acceptance pack and go-live evidence

Dependencies: all P0 gates A–I, optional gates only if included. Use this alongside 14, not as replacement. Benchmark V1–V8; scenarios are proposed NidhiCore tests, not results of vendor testing.

## End-to-end synthetic pilot scenarios

| ID | Scenario | Expected evidence |
|---|---|---|
| MP01 | Member onboarding, mobile change/shared phone, shares | One CIF, correct folio and equity, immutable certificate; member eligibility enforced |
| MP02 | ₹100000 12-month FD at 10.25% simple monthly payout | Approved contract and accrual schedule, aggregate gross ₹10250, exact final residual, correct GL |
| MP03 | ₹100 daily RD and ₹1000 monthly RD | Two separate schedules, missed/advance contributions, legal tenure and ledger-based balances |
| MP04 | Secured gold loan, part repayment and redemption | Approved rate and LTV/tenure, valuation, custody, declining principal, signed release |
| MP05 | FD-backed loan and attempted deposit closure with lien | Approved exposure, maturity and lien policy, no unauthorized release |
| MP06 | Same visit collects ₹100 + ₹1000 + ₹2500 loan | One ₹3600 receipt and three allocations, exact GL and agent cash; field deposit only synthetic until approved |
| MP07 | Agent offline sync and cash handover | Replay-safe, pending receipt honest, handover moves cash only, final receipt traceable |
| MP08 | Teller receives cash, cheque clears/bounces, drawer count | Expected cash, physical count, discrepancy approval, separate cheque evidence |
| MP09 | FD early closure at 2/4/8 months and death case | Block/zero/approved elapsed-rate rules; signed exception and prior-interest adjustments |
| MP10 | Matured FD, renewal, unknown bank response and failed payout | No duplicate settlement, liability remains until confirmed, renewal link, reconciled bank evidence |
| MP11 | Bulk monthly interest 5000 accounts | Reproducible batch, gross/tax/net exact, retries and partial failures controlled |
| MP12 | Day close and attempted backdated post | Locked close snapshot, no bypass via web/API/import/cron/mobile, approved correction |
| MP13 | Director approvals and branch reports | Maker-checker and scope, GL ties to report/export, stale policy visible |
| MP14 | Migration of opening balances across 3 branches | 5500 members and actual account counts reconciled to approved Tally extracts, no unexplained difference |
| MP15 | Forbidden unsecured loan, public deposit, incentive and legacy routes | Fail-closed server, jobs, APIs and mobile; no hidden alternate path |
| MP16 | Payment callbacks, crash, concurrent retries and reversal | Exactly-once logical outcome, balanced journals, original history preserved |
| MP17 | Tally ledger/voucher import and bank file round trip | Correct mapping, signed import receipt, bank response and exception reconciliation |
| MP18 | Optional e-NACH, member portal and savings | Only test enabled scope; permissions/consent/interest rules verified; disabled otherwise |

## Test method and definition of done

1. Use seeded synthetic 3 branches with distinct roles, 5500 member rows and 10000 daily due items as a load test (client counts unverified; actual accounts may differ). Include multiple accounts per member, shared phones, historical arrears, maturity/claims, failed bank and legacy exceptions. No real PAN/Aadhaar/bank data in tests, logs or screenshots. Pin test data and commit. CA produces independent expected ledger and interest fixtures; do not derive expected numbers with code under test.
2. Run per-phase baseline tests from package.json (`npm run test:calc`, `test:money-core`, `test:security`, `test:accounting-scope`, `test:mobile-parity-api`, `test:portal-routing`, `typecheck`, `i18n:check`, `db:validate`, lint/build, Flutter analyze/test); inspect actual scripts in latest branch. Add Nidhi regression suites for policy, deposit math, posting, collections, teller, payouts and scope; integrate into CI. No skipping failing tests. Capture command, exit code, SHA, duration, database/provider environment and artifacts. Do not mark a feature done based on UI screenshots alone.
3. Test each financial action via web and authorized Flutter, direct v1 API, scheduled job and import where relevant. Check journal balance, subledger to GL, idempotency, negative authorization, state transition, reversal, audit and report projection. Test role-specific availability, i18n en/ta/hi/te/kn/ml, mobile device/weak network and accessibility. Load test against disposable DB with approved performance budget; agree p95 targets and batch deadlines with client before claiming SLA.
4. Record evidence in `docs/nidhicore/evidence/` (no private member data): scenario ID, requirement/source ID, commit, command, fixture, expected/actual, result PASS/FAIL/BLOCKED/NOT_APPLICABLE, evidence path, reviewer, remediation. P0 gate: zero unapproved critical/high-risk issues, no unexplained ledger difference, all mandatory cases PASS, optional disabled paths verified. BLOCKED does not equal PASS. Obtain client CA/CS legal/financial sign-off and independent security review; no software self-certification.
5. Pilot rollout: private synthetic demo; signed commercial scope; isolated staging; migration rehearsal and backup restoration; one branch controlled cutover with signed balances; daily parallel reconciliation for client-agreed period; expand to other branches only after acceptance. Recovery plan for post-cutover real funds includes stop new writes, preserve transactions and reconcile, not restore over live transactions. Keep legacy Tally/ledger read-only historical reference per policy.

## Required decision owners

Client director: scope/pricing and operating workflow. CS/legal: legal status, member eligibility, field deposit channel, product rules and document/report applicability. CA: interest/rounding/accounting, TDS/cash, opening balances and reconciliation. Bank/provider: actual templates, settlement and mandate approval. Developers: tests, isolation, permissions, security, backup and runbooks. Do not infer any sign-off from demo approval.
