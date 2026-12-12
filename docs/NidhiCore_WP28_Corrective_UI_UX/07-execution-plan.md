# Engineering execution — WP28 corrective phase

Do not start a new financial engine or a parallel frontend. Pin HEAD, compare `3898a8db`, check current CI and existing deployment evidence. Assign two owners as proposed below; both review security/finance changes. No dates promised.

| Sequence | Dev 1 — domain/backend | Dev 2 — UI/UX | Joint merge gate |
|---|---|---|---|
| C0 | Inventory exact routes/targets, approvals, tests, runtime flags | Capture ordinary user journeys and all raw controls | Baseline issue and screen map |
| C1 | Exact stage binding, atomic review, ALLOW-only authorization, idempotent execution | Shared form components, statuses, task drawer, role navigation | One true draft-to-review-to-execution integration proof |
| C2 | Member/KYC/nominee/share canonical adapters | Member wizard, member 360, share requests | Rendered member + shares journey |
| C3 | Deposit quote/apply/open/fund/RD/settle adapters | FD/RD/savings guided forms and lifecycle actions | FD funding and RD receipt; negative cases + ledger |
| C4 | Loan/collateral quote, sanction, disbursement, repayment/closure | Loan wizard, collateral/custody and reschedule UI | Loan and repayment end-to-end |
| C5 | Teller, bank, voucher, recovery adapters and posting bindings | Cash counter, reconciliation, report drill-down | Day close and financial reconciliation |
| C6 | Governance source/evidence and demo repair, permissions/member portal | Simplified admin forms, six locale labels, portal UI | No fake approvals or placeholder refs in new records |
| C7 | All migrated DB/security/regression suites; build and deploy gates | Rendered browser journeys, accessibility, training docs | 86 original + 24 corrective tests and affected baseline acceptance |

## Required files / change inventory

`app/nidhi/app/{members,shares,deposits,lending,collections,teller,accounting,approvals,compliance,staff,company}/` plus actual portal routes, shared `components/nidhi/workflow/`, `CustomerPolicyDecisionPanel.tsx`, `CustomerGovernanceOpsPanel.tsx`, `CustomerCollateralCustodyPanel.tsx`, `CustomerBankGovernancePanel.tsx`; customer API routes and canonical services in `lib/nidhi/`, financial ledger, `prisma/` as needed; `i18n/{en,ta,hi,te,kn,ml}.ts`; seed/provision scripts, tests and actual CI workflow. Inspect exact tree rather than guessing filenames. Remove ordinary legacy raw controls from rendered routes, not merely hide in CSS. Keep advanced audit inspection only under permission. Update `SESSION_MEMORY.md`/engineering docs per repo convention.

## Evidence for each merge

Show old vs new screenshots, actual click sequence, precise test assertions, expected/actual, commit SHA, CI run/artifact, financial event and journal linkage (synthetic), scope and error tests. Open defects remain open. No broad 'implemented' labels based on code count, static grep or a generic passing CI. Do not deploy before required owner and security approvals.
