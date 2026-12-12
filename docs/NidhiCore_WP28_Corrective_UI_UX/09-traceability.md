# Traceability and regression register

The baseline copies are the original requirement set, not the latest remote acceptance evidence. Preserve all IDs and existing historical test results. Update the actual repository registers from test execution; never overwrite verified history with these blank copies. 43 stories, 86 original WP28 criteria and crosswalk for 129 earlier requirements/258 earlier criteria. The eight workflow files reproduce all 86 expected results exactly and add screen-level guidance. Add the 24 corrective regression cases below, not new duplicate product stories. No case has been executed here.

| Test | Defect | Scenario | Required result |
|---|---|---|---|
| WP28-COR-01 | WP28-F01 | All ordinary rendered forms | Scan visible required controls in every workflow/state; no raw decision ID, hash, request key, command or rule selector; complete business task without advanced UI. |
| WP28-COR-02 | WP28-F02 | Contextual FD application | Create quote and submit from same business screen; no visit to Maker Policy Decision; one linked pending account and task. |
| WP28-COR-03 | WP28-F03 | Automatic authorization | Independent review prepares next allowed stage; no manual finalize click or forged maker identity; non-ALLOW does not become Authorized. |
| WP28-COR-04 | WP28-F04 | Business labels | Search and inspect task and policy decision; localized business labels, readable member/account refs; raw IDs only advanced. |
| WP28-COR-05 | WP28-F05 | Policy document | Upload actual synthetic bytes, compare server SHA-256, no fake default, reviewed catalogue only; checker sees exact file and revision. |
| WP28-COR-06 | WP28-F05 | Statutory proposal | No prefilled fake CA hash or signature; missing facts unavailable; independent company-scope review and actual snapshot. |
| WP28-COR-07 | WP28-F06 | Fixture repair | Run dry run then twice on isolated legacy synthetic clone; placeholder provenance explicit, approved policy hashes unchanged, no duplicate rows or lost transactions. |
| WP28-COR-08 | WP28-F07 | Drawer DOM | Inspect pending policy and decision on five viewport sizes; one dialog/scroll owner, each section rendered once, focus restore, no clipped action. |
| WP28-COR-09 | WP28-F08 | Historical attribution | Legacy unknown stays unknown; handover changes assignee only; actual maker/checker immutable. |
| WP28-COR-10 | WP28-F09 | Exact authorization | Two same-subject requests with different amount/date/stage; attempt swapped workflow ID, decision or settlement; reject without posting. |
| WP28-COR-11 | WP28-F09 | Stale and revoked | Expire policy/quote, revoke grant or change facts after review; fail closed and require new review. |
| WP28-COR-12 | WP28-F09 | Concurrency | Two independent checkers race approve/return; one valid state transition; no conflicting verification or duplicate decision. |
| WP28-COR-13 | WP28-F09 | Idempotent posting | Replay same execution after lost response and concurrent call; exactly one canonical event and balanced journal; different payload rejected. |
| WP28-COR-14 | WP28-F09 | Unresolved checks | Submit missing mandatory proof or failed rule; checker cannot override hard blocker; no blanket PASS or N/A. |
| WP28-COR-15 | WP28-F09 | Return/revision | Return request; edit amount and resubmit; old authorization cannot execute; new revision and history retained. |
| WP28-COR-16 | WP28-F09 | Scope and read only | Direct API and browser attempts from viewer/other tenant/branch/member denied; financial mutation count unchanged. |
| WP28-COR-17 | WP28-F10 | Member journey | Maker creates candidate, verified KYC, approved membership and shares via real UI; no technical fields; canonical member and allotment. |
| WP28-COR-18 | WP28-F10 | FD journey | Quote ₹10,000 if approved scheme permits; account approval separate from actual funding; matching settlement and one contribution/journal/certificate. |
| WP28-COR-19 | WP28-F10 | Loan journey | Appraisal, quote, sanction, disbursement, repayment and release using allowed synthetic records; correct stage and ledger; no premature release. |
| WP28-COR-20 | WP28-F10 | RD and savings | RD opening/installment/settlement via real UI; savings if approved, otherwise clearly unavailable; reconciliation. |
| WP28-COR-21 | WP28-F10 | Teller and bank | Open, collect, match bank/cheque, vault transfer, count and close; correct variance and cash ledger; replay and period lock checks. |
| WP28-COR-22 | WP28-F10 | Accounting and reporting | Approved voucher, accrual/close/recovery and scoped reports; exact ledger and historical totals; actual scheduled work. |
| WP28-COR-23 | WP28-F10 | All locales and accessibility | Six locales, keyboard, viewport and error/empty/loading states; no technical English fallback or viewport overflow. |
| WP28-COR-24 | WP28-F10 | Release evidence | All 86 WP28 criteria and impacted original criteria exact assertions, pinned SHA/run; hosted image/migration, backup/rollback and authorized release; no production enablement. |

Use `corrective-regression-tests.csv` for execution. Every test result must identify actual test/assertion, observed result, exact revision, CI run/artifact, actor and date. External approval-dependent cases remain open or explicitly excluded from the restricted release, never silently passed. For each story link affected original requirements using baseline crosswalk, then inspect exact original criteria and rerun impacted cases. Do not infer all earlier criteria passed from a module-level check.
