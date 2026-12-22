# 14 — Operational readiness & release handoff PRD

**Phase 5 | Proposed implementation specification | Sandbox only**

## 1. Goal
Deliver one authoritative readiness decision and explainable release workflow. A company can be partially configured, held for financial origination, and permitted to service certain existing accounts; UI and API must agree. A sandbox readiness decision must never flip production financial execution automatically.

## 2. Field-level contract (P5-S01–04)
Select company, branch or authorized all-branches scope, business date (server calendar), environment and build identity. Readiness lists separate gate groups for:

| Gate | Evidence and evaluated result | Owner and next action |
|---|---|---|
| Entity / statutory applicability | Effective legal profile, operating status, reviewed bundle and source version | Compliance / legal profile review |
| Audited financial inputs / NOF | Approved current statement and calculation, reference period, actual input dependencies | Finance / approved input task |
| Reserve | Actual eligibility/availability and required reserve vs qualifying amount, source/date, deficiency; separate from deposit cap | Finance / reconciliation |
| Branch/staff | Effective branch, scoped privileges and maker/checker separation; no inferred authority | Admin / staff authority review |
| Bank/COA/period/teller | Verified bank route, required posting mapping, open period; teller/vault session and limits for cash operation | Finance / teller or accounting |
| Member and shares | Versioned member/share policy, specific member status where command checks eligibility | Membership / share setup |
| Deposit limits/capacity | Effective limits applicable to product, current posted/reserved exposure and headroom | Finance / deposit limits |
| Tax | Applicable effective payee/event/category coverage, reviewed evidence; separate result from closure/document | Finance/CA / tax |
| Closure/maturity | Applicable approved rule set, exact term refs and supported execution | Product/Compliance |
| Disclosures | Approved current template and accepted exact rendering required for intent | Document officer |
| Products | FD, RD, savings, secured lending independently: active reviewed version and scope, supported calculation, gate result by operation | Product owner / scheme catalogue |
| Lending/custody | Approved collateral categories/terms, valuation and scope, exposure and custody checks | Lending reviewer |
| Operations and release | Test coverage, exceptions, reconciliations, migration, actual environment/build, role sign-offs, provider readiness | QA/Finance/Release owner |

Each row displays actual observed vs required values, source, revision, evaluated time, applicability, status (not binary existence), blocked action and reason code, next role/link, expiry if any. Access control enforced at link and command; do not expose private details to an unauthorized viewer. An administrator can view scoped aggregate, but cannot approve financial item unless separately authorized. A failed reserve evaluation with approved inputs remains failed; a tax-only approval cannot imply closure/doc pass. Stale policy mismatch holds affected product/command even if scheme is approved. N/A requires documented reason applicable to exact scope and independent review; unresolved is not N/A.

## 3. Workflow
Maker selects readiness and runs read-only evaluation; no financial events. Open direct remediation in owning Phase 1–4 workspace with exact subject. Save draft and submit; Checker independently reviews immutable payload, return/reject reason or approve. Re-evaluate on relevant change, date rollover, rule revision, actual balance and authority change; no stale optimistic or cached green. The same server evaluator checks direct action at execution; a dashboard snapshot is not permanent approval.

Blocker queue (P5-S03): stable code, company/product/operation/subject and dependencies, detectedAt, affected service, severity, owner, responsible role, evidence and actual expected/observed values. States open → assigned/in review → remedied awaiting evaluation → resolved or reopened; do not close from a comment alone. Group duplicate manifestations of same underlying issue without hiding independently affected operations. Review waivers only for nonmandatory UAT scope; never waive financial integrity/security/statutory operation guards. Export scoped actual blockers and history.

Evidence manifest (P5-S02/S05): pinned source refs, approval workflow, build SHA, migration version/hash, environment, date, fixtures, credential mode, UAT results, direct links, reviewer and timestamp. Accept test evidence only when matching criterion and actual assertions; UI screenshot may corroborate screen, not ledger correctness. Validate file digest/storage and access; superseding release invalidates stale decision; re-review targeted impact and applicable regressions. QA status history immutable (new retest iteration); cannot backdate a pass. Link each of the 23 P4 carryovers from report; inspect original register vs reported passes, especially RD comparator mismatch. For inherited test closure retain original ID, run actual exact assertion and independently review outcome.

## 4. Release workflow (P5-S04)
1. Draft scoped manifest: enabled product/branch/operation list, unsupported/excluded reason, Phase 1–4 revisions, readiness snapshots, current build and migrated DB identity, QA register and P4 status, reconciliations, outstanding defects, runbook.
2. Run server validation; show separate sandbox product capability, UAT and production readiness. Reject if mandatory prerequisites for selected scope absent. Draft allowed even held. Independent release approver must see exact scope/evidence and reason.
3. Approve scope-limited sandbox release only if required criteria and gates met; record actors, timestamp and immutable digest. Revoke or supersede on scope/manifest changes, critical incident, policy/authority expiry or deployment change. View difference and rerun affected verification.
4. Production assessment is a separate workflow and default NOT AUTHORIZED. An actual production deployment requires current professionally reviewed applicable statutory/financial/tax decisions, approved provider integration, real credential and account governance, security assessment, operational monitoring, incident/rollback plan, migrated database/reconciliation, independently witnessed tests and production release authority. No synthetic fixture, fake bank line, demo consent or sandbox screenshot proves those. No app UI shortcut may simply enable productionFinancialExecution; follow shared safety contract. No production action requested by this specification.
5. Verify local vs hosted evidence by trusted deployed build/migration/config identity plus actual smoke test for current deploy scope; label local-only, hosted unverified, mismatched or validated. Never copy an earlier screenshot as release evidence. Hosted demo also sandbox-only, isolated synthetic data, no live credentials.

## 5. Backend contract
Proposed `ReadinessEvaluation`: scope, operation, gateKey, applicability, state, reason, observed/required, source/version/evidence refs, effectiveFrom/Through, evaluatedAt, responsibleRole, owningRoute, permittedAction. Server derives auth and current business date; cache only read projection with version/invalidation; execution performs canonical recheck. Proposed manifest: id/version, environment/deployment/migration, scope[], input snapshots, criterion run refs, blockers[], reconciliation refs, decision, submitter, approver, approvedAt, expiresAt/revokedReason, digest. Query company/category/product and operation; permitted data only. Mutations expected revision and exact independent approval; deny replay mismatch. Use existing Phase 4 readiness service and prior policy evaluator, workflow and audit where available; inspect `lib/nidhi/deposits/policyRevisions.ts`, `DepositSetupWorkspace.tsx`, reported `lib/nidhi/phase4Setup.ts`, `app/api/nidhi/customer/phase4/route.ts` current tip before changes. Do not create duplicate readiness computation.

## 6. Operational support
Support triage sees correlation IDs, last durable event state, affected amount/account (masked appropriately), impact, safe recovery route and owner. Redact identity, credentials and raw secrets. Alert on stale/unknown settlements, failed posting/outbox, unreconciled balances, gate invalidation, batch failures and production mode mismatch. Define alert recipients and SLA with owner; no unsupported performance promise. Restore rehearsal in isolated DB, verify event totals, and preserve report/evidence; rollback must not erase financial history or repeat payouts. Changes to config or provider mode logged and independently controlled.

## 7. Chapter acceptance
Run J01 readiness and change/revocation, J02 release and build parity plus sandbox isolation/fault J03, J12 recovery and report quality; tie to handbook 14-01–03. Readiness and release tests must prove negatives through direct APIs and actual business conditions, not only disabled buttons. No PASS claimed here. See companion stories and inherited register.
