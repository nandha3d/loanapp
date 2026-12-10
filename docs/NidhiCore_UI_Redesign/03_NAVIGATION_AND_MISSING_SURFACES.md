# Navigation, information architecture and missing product surfaces

## Existing vs proposed
GitHub tree at ce178a05 has 13 customer routes (dashboard + 12 sections) under `/nidhi/app`, login/recovery and developer registry routes separately. All 14 supplied screenshots correspond to login plus these 13 customer pages. Company and Profile exist; they are not missing just because the sidebar footer obscures them in captures. The list below identifies missing/weak workflows or dedicated views, not claims of entirely absent backend modules. PR32 adds some controls; verify exact head before building. Use a route/capability manifest and preserve deep links. Use nested routes or URL-backed tabs where appropriate; do not create separate top-level pages for every transaction.

| Navigation group | Proposed subviews | Priority |
|---|---|---|
| Workspace | Dashboard, My work / pending actions | P0 |
| Members | Member directory, onboarding, member detail with KYC/nominees/documents/portfolio, exit cases | P0 |
| Shares | Applications, holdings/certificates, transfers, dividends, eligible redemption/exit | P0 |
| Deposits | FD accounts, RD accounts, product master/limits, maturity/renewal, accrual and corrections, unclaimed cases | P0 |
| Lending | Applications/quotes, active loans, collateral (FD, gold, property), disbursements, settlement/release/recovery | P0 |
| Collections | New collection, receipts, pending digital/cheques, reversals | P0 |
| Teller | My session, cash/vault/handover, cheque register, day-end and exceptions | P0 |
| Finance | Overview, chart of accounts, journal/general ledger, trial balance, periods, payout/withholding, bank statements/reconciliation, Tally | P0/P1 per existing approved scope |
| Approvals | My submissions, pending reviews, completed, exceptions; deep links to transaction | P0 |
| Compliance | Readiness, effective policies, statutory evidence, reports catalogue, report details/export | P0 |
| Management | Staff & authority, company & branches, product/policy links, audit log, activation/readiness | P0 |
| Account | Profile/security, session management, language/theme preferences | P0 |
| Developer portal (separate) | Customer registry, provisioning request detail, setup/retry, invite, license and environment status | P0 local scope |
| Optional member portal | Separate member login, own statements and service requests | Deferred, owner scope approval |

## Coverage gaps to explicitly verify
- Account/member drilldowns, searchable real evidence selector, document viewer, receipt print layouts, approval intent details, product/version setup, actual journal and general ledger drilldown, period actions, bank import and matching, vault/handover, exception recovery and audit filter are not adequately demonstrated by supplied screenshots. Some are in source or PR32; audit rather than duplicate.
- Dashboard screenshots do not show deposit liability, loan outstanding, cash balances, maturity and overdue amount, branch drilldown or role-specific work queue. Implement only from authoritative server metrics with availability and as-of; not fake values.
- Reports are visible, but current register vs historical reports must be explicitly differentiated. PR32 correction verification required. Historical reports must reconstruct balances/status as of date or restrict to today; company-level reports require explicit capability.
- Screenshot checker sees maker-required cards. Do not treat this as lack of maker functionality. Review maker, checker, teller, superadmin, read-only roles separately; separate administration from financial authority.
- Forgot/reset/invite pages, developer registry/login, setup failure/suspended/access denied/loading, receipt and certificate views not supplied. Include them in visual inventory and QA. Engineering `/nidhi` sandbox/activation workbench remains isolated, not a customer navigation destination.
- No evidence of member self-service, mandate or Flutter scope; defer rather than quietly expand. No live bank execution or hosting expansion.

## Navigation behavior
Use `lib/nidhi/customerNavigation.ts` as server-authorized navigation source; enhance WorkspaceShell to support grouped child entries, optional counts and correct active matching, not a second hardcoded sidebar. Desktop collapsible groups with persisted non-sensitive preference. Mobile drawer with scroll. All direct routes and APIs independently guarded. Keep landing path `/nidhi/app` and existing routes working; implement redirects only with approved manifest and scope. Use deep links to pending tasks and details; return to prior list/filter after completion. Do not make hidden menu the security boundary. Ensure company and profile accessible even if sidebar overflow; identity menu can link profile. Search across only entitled entities if implemented; otherwise do not add inert global search.
