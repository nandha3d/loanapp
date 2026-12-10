# Full NidhiCore completion — master PRD and release scope

**Baseline:** 10 Dec 2026, integration head `d63679d7783c584ee67fd0490bbf566d096d817c`; [passed integration CI](https://github.com/nandha3d/loanapp/actions/runs/48071684591). Carried forward from the preceding verified review, not a fresh GitHub check. No tests or deployment performed for this extension.

## Owner decision and objective

Complete the full agreed Nidhi product, not just a read-only preview. Retain all local sandbox boundaries; introduce an isolated hosted sandbox for clients. Deliver validated interactive demo journeys for all in-scope modules. Do not hide core unfinished work indefinitely. Keep actual financial operations disabled until separate production acceptance. Savings and member-facing web/mobile were optional/deferred in the baseline; include their full development backlog but obtain explicit scope, legal and commercial approval before marking them mandatory or offering them to prospects.

## Release sequence

| Gate | Decision and exit |
|---|---|
| D0 client preview | Hosted private HTTPS, named time-limited viewer, synthetic data, server-side read-only, no real payment egress; use original 02–06 documents. Can release independently if all D0 tests pass. |
| D1 complete interactive core sandbox | All accepted core module requirements implemented or verified, B01–B16 plus negative/ledger tests, no live data/payment paths, synthetic reset, role separation and owner QA sign-off. Release this as the complete core demo. |
| D2 optional expansion | Savings and member portal/app if explicitly approved; same isolation, tests and separate scoped acceptance. No optional module implied ready. |
| UAT | Client-approved product rules, test cases and signed acceptance; use isolated pilot environment, not unrestricted financial execution. |
| PROD | Separate legal/accounting, live provider, migration, security/recovery, customer acceptance and explicit capability approval. Not authorised here. |

## Module documents and traceability

Every original backlog row appears exactly once in `completion-traceability.csv` and its module document; existing original IDs preserved. All 258 original acceptance-test IDs and expected results are recovered from the original test register and listed in the module documents and `original-acceptance-tests.csv`. Execute them and attach evidence before final close; consult the original detailed PRDs for context and any additional conditions. Current classifications are conservative planning judgments: present is not passed, unverified is not absent, and optional is not mandatory. Do not use counts as a development-completion percentage.

- [ORG — Organisation & branches](modules/org-completion.md) — Both, CORE
- [SEC — Identity, roles & approvals](modules/sec-completion.md) — Dev 1, D0/CORE
- [MEM — Membership, KYC & nominees](modules/mem-completion.md) — Dev 2, CORE
- [SHR — Shares & dividends](modules/shr-completion.md) — Both, CORE
- [PRD — Financial product configuration](modules/prd-completion.md) — Both, CORE
- [FD — Fixed deposits](modules/fd-completion.md) — Both, CORE
- [RD — Recurring deposits](modules/rd-completion.md) — Both, CORE
- [SAV — Member savings deposits](modules/sav-completion.md) — Both, OPTIONAL
- [LON — Secured loan origination & servicing](modules/lon-completion.md) — Both, CORE
- [COL — Collateral valuation, pledge & custody](modules/col-completion.md) — Both, CORE
- [PAY — Collections, receipts & payments](modules/pay-completion.md) — Both, CORE
- [TEL — Cashier, vault & day closing](modules/tel-completion.md) — Both, CORE
- [GL — General ledger & financial accounting](modules/gl-completion.md) — Dev 1, CORE
- [INT — Interest, schedules & tax](modules/int-completion.md) — Dev 1, CORE
- [REG — Regulatory controls & statutory compliance](modules/reg-completion.md) — Dev 1, CORE
- [REC — Arrears, classification & recovery](modules/rec-completion.md) — Both, CORE
- [BNK — Banking & reconciliation](modules/bnk-completion.md) — Dev 1, CORE
- [DOC — Documents, templates & notifications](modules/doc-completion.md) — Dev 2, CORE
- [RPT — Reports, dashboards & exports](modules/rpt-completion.md) — Both, CORE
- [PORT — Member portal & branch employee experience](modules/port-completion.md) — Dev 2, OPTIONAL/CORE
- [AUD — Audit, security & privacy](modules/aud-completion.md) — Dev 1, D0/CORE
- [PLT — Platform, integrations & reliability](modules/plt-completion.md) — Dev 1, D0/CORE

## Definition of done

Every original acceptance criterion has an evidence link or signed scope exclusion. No unresolved critical/high security, financial correctness or legal eligibility defects. Exact-head CI plus hosted browser testing and independent expected-value reconciliation. All remaining controls visible in a professional client interface or explicitly blocked with a clear reason. Product owner, QA and applicable domain reviewers sign release record.
