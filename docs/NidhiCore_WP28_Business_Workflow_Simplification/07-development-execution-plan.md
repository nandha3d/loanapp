# 07 — Implementation plan and two-developer allocation

## Phase sequence

| Phase | Developer 1: backend / financial integrity | Developer 2: UI / customer workflows | Joint exit |
|---|---|---|---|
| WP28-A baseline | Pin head, map every target, permission and domain command; establish regression tests | Inventory all manual hashes, IDs, technical labels and stages; capture maker/checker journeys | Agree workflow inventory and unchanged financial invariants |
| WP28-B common foundation | Fact collector, evidence adapter, revision and request orchestration, idempotency | Shared compliance panel, evidence uploader, status and inbox components | Member draft → evidence → independent review proven; no fake actor |
| WP28-C onboarding | Candidate/KYC, admission, share and nominee adapters | Guided members, shares, approval details | Member + share E2E with actual evidence and posting checks |
| WP28-D deposits | Product/quote/apply/approve/fund, RD and savings adapters | FD/RD forms, settlement stages, maturity, product setup | Funded FD and RD receipt with ledger reconciliation |
| WP28-E secured lending | Collateral, quote/sanction/fund, reschedule/closure adapters | Guided lending and custody review | Gold/FD-backed/property permitted journeys and negative checks |
| WP28-F cash/accounting | Collections, reversals, teller, bank match, voucher/close | Cash and accounting UI, contextual check/receipt links | Collection, day close, bank reconciliation, balanced ledger |
| WP28-G governance | Policy sources, safe fixtures, statutory inputs, audit/portal scope | Advanced policy management, readable reports, portal requests | Missing/invalid evidence shown honestly, no policy overlap |
| WP28-H release | Migrations, rollback, security, hosted deployment checks | All locales/viewports, full user journey and training | Pinned CI and signed sandbox GO/NO-GO |

Work in small feature branches/PRs, merge reviewed changes into existing integration branch. Do not split common contract ownership without agreement. Developer 1 owns canonical domain integrity and tests; Developer 2 owns rendered interaction and browser tests; both review permissions, state transitions, error handling and cross-module reconciliation. No merge if CI fails. No delivery date assumed; estimate after baseline and dependency inventory.

## Definition of done for each phase

- Actual code, migrations if needed, UI bindings, i18n keys and server validation; no mock success or Markdown-only completion.
- New acceptance IDs and affected original IDs linked to specific tests, exact tested commit and run artifacts; open external gates explicitly retained.
- Positive and negative rendered journeys, canonical financial assertions, screenshot evidence with synthetic data only.
- Update user manual, release matrix and defect register. Demonstrate no regression to existing advanced path.

## Decisions requiring approval

Single checker-action refactor vs compatibility maker finalization; optional savings/member/native app scope; synthetic eligible company fixture; document scanning provider and evidence retention; approved legal source catalogue; company-wide checker grants; deployment and interactive demo authorization. Default to safe compatibility path and leave uncertain controls blocked. Do not wait to implement unaffected work.
