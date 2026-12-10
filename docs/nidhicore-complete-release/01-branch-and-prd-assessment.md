# Branch and PRD implementation assessment

**As of 10 December 2026 IST** | **Status: read-only review, not production approval**

## Current branch evidence

- [Integration head d63679d](https://github.com/nandha3d/loanapp/commit/d63679d7783c584ee67fd0490bbf566d096d817c): merge PR #32 fixes and V4.2 UI redesign, 8 December 2026 13:34:42 UTC (19:04:42 IST). Same tree as acceptance commit `aea6d126`.
- [Exact-head push CI run 48071684591](https://github.com/nandha3d/loanapp/actions/runs/48071684591): completed, success. `verify / play-checks` succeeded, including backend/policy checks, scoped staff operations, migrated MySQL scenarios, browser evidence upload, production web build and Flutter checks. APK and Play bundle jobs were skipped. Build success is not hosted customer runtime approval.
- [V4.2 evidence](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4/evidence/V4_2_UI_REDESIGN_EVIDENCE.md): reported 185 calculation tests, 6 journal tests, 17 gate tests, type checking, six locales and 13 customer routes tested across eight widths with 55 captures and no horizontal overflow. These are team-recorded results, not reruns by this review.
- [V4.1 readiness](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4/evidence/V4_1_FINAL_CUSTOMER_READINESS.md): earlier corrective-head no-go for merge, UAT, hosting and production. Merge/CI status has since changed; UAT/hosting/production gates are not automatically closed.
- [Release status](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4_Customer_Product/CUSTOMER_UI_GO_NO_GO.md) and [browser workflow report](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4_Customer_Product/BROWSER_WORKFLOW_TEST_REPORT.md) retain explicit open gates. Some entries are historical and predate the final merge; preserve evidence and reconcile the decision record instead of treating old status text as current CI.

## Why hosted demo is not yet ready

[edition.ts L69–104](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/lib/nidhi/edition.ts#L69-L104) requires `DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox`, a valid tenant, loopback `NIDHI_ORIGIN` and loopback MySQL with a `nidhi_sandbox_*` schema. `getNidhiCustomerProfile` requires `NIDHI_CUSTOMER_WORKSPACE=local_demo` and `NODE_ENV=development` or `test`. Thus the customer shell is not currently an approved public HTTPS deployment, even if `next build` passes. Do not run a public development server, spoof loopback, remove checks or use real financial data to work around this.

[WP04 runbook](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4_Customer_Product/WP04_DEVELOPER_PROVISIONING.md) confirms hosted requests stay draft. Local first-admin bootstrap and invitation are proven; local Mailpit and synthetic-only email are deliberate boundaries. See [demoBootstrap.ts](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/lib/nidhi/demoBootstrap.ts), [prepare script](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/scripts/prepare-nidhi-customer-demo.ts) and [local delivery](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/lib/nidhi/localInvitationDelivery.ts).

## Comparison against our PRD baseline

These are conservative module-level findings carried forward from the earlier static review and checked against the latest readiness and [UI/API action matrix](https://github.com/nandha3d/loanapp/blob/d63679d7783c584ee67fd0490bbf566d096d817c/docs/NidhiCore_V4_Customer_Product/UI_API_TRACEABILITY_MATRIX.md). Present means source/evidence exists, not that all acceptance criteria pass. Partial or unknown is not equivalent to absent. Demo availability assumes the hosted gates and individual workflow validation pass.

| PRD | Current scope / evidence | Remaining or unverified | Demo recommendation |
|---|---|---|---|
| ORG | Company profile, branch management and scoped context | Legal activation and closure, interbranch lifecycle | Show fictional offices; no activation |
| SEC | Staff, local invite, MFA, role/authority and sessions | Hosted invitations, demo role and full lifecycle denial tests | Mandatory hosted access gate |
| MEM | Member application and rendered approval, nominee bindings | Full duplicate/nominee/exit/claims cases | Seeded member detail; approved simulation only |
| SHR | Terms, subscription, allotment, certificate, transfer, dividend bindings | Redemption and exceptional transmission; complete rendered flow | Show registers and sample certificate |
| PRD | Versioned deposit/loan terms and quote | Initial deposit product creation UI and signed terms | Seed schemes, show approved examples |
| FD | Application/funding/settlement/renewal bindings | End-to-end rendered maturity, deceased/disputed claim | Show accounts and sandbox quotes |
| RD | Quote, rendered receipt, allocation, correction bindings | Full reversal/correction and maturity browser proof | Show schedule; test receipt before interactive release |
| SAV | Optional, separately scoped | Not in current core delivery | Not available |
| LON | Secured gold/property/FD-lien terms, quote, sanction, funding, settlement | Full B08–B09 rendered lifecycle | Show seeded loans; no real disbursements |
| COL | Canonical collateral records and FD liens | Appraisal onboarding, physical packet/vault/revaluation/recovery flow evidence incomplete | Read-only sample collateral |
| PAY | Collection/receipt/reversal and cheque commands | Full browser proof; real settlement providers not approved | Simulated receipts only |
| TEL | Session, cheque, close variance/reopen bindings | Vault/drawer posting legs and agent handover | Show seeded session; no external collections |
| GL | Double-entry ledger, read-only journals, period controls | Signed P&L/balance sheet mappings, manual vouchers/carry-forward proof | Show trial balance; label incomplete reports |
| INT | Calculation suite, accrual and withholding | Client CA reference vectors and signed policies | Use clearly labelled synthetic rates |
| REG | Rule versions, evidence, statutory inputs and NDH-3 | All rule sources/objective checks and negative contracts; filing lifecycle | Show sample compliance, no claim of certification |
| REC | Some NPA/overdue evidence | Historical classification, recovery/provisioning lifecycle | Sample view only; hide unverified controls |
| BNK | Synthetic statement import, split, return, payout commands | Live bank formats/providers, complete rendered batch | Synthetic bank lines only |
| DOC | Receipt/certificate templates and print | Template administration, notification delivery and retention evidence | Watermarked sample documents |
| RPT | Scoped CSV reports, formula protection, as-of semantics for some | Historical overdue/NPA/collateral, deposit statements, catalogue reconciliation | Show current reports only where validated |
| PORT | Customer staff workspace; limited staff mobile scope | Member portal and standing instructions optional/deferred | Staff-facing web preview only |
| AUD | Policy and financial audit trails, authorization checks | Hosted audit, privacy/security operations proof | Internal logs; no privileged access for prospects |
| PLT | CI, synthetic migrations, local provisioning | Hosted release pipeline, isolation, recovery, monitoring, access lifecycle | Mandatory hosting gate |

## Decisions

- **Local guided demo: GO within existing approved local synthetic workflow.** Use operator-controlled environment; do not send local administrator credentials externally.
- **Hosted self-service read-only demo: NO-GO until all D0 gates in the test checklist pass.** No dependency on full financial UAT or optional modules if these are hidden/disabled and clearly disclosed.
- **Hosted interactive simulated demo: NO-GO until D0 and D1 gates pass.** Explicitly select each supported journey and demonstrate negative controls. Do not conflate API presence with browser acceptance.
- **Formal customer UAT: NO-GO pending approved hosting, pilot roles, complete required journeys, signed acceptance and unresolved issues.**
- **Live financial execution: NO-GO.** Preserve existing production-disabled invariant; separate legal, accounting, banking/Tally, migration, security/recovery and owner approvals. No fixed production date.

No new remote code, local deployment or tests were executed. The prior PRD's 129 stories/258 criteria were not individually rerun or reclassified. All new hosted-profile names, roles and timelines in this pack are proposed, not existing features.
