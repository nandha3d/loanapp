# Phase 3 — Financial Policies & Configuration

**NidhiCore Finance · Product requirements and acceptance plan · 15 December 2026**  
**Branch:** `integration/nidhi-v4-customer-product`  
**Verified remote head:** `ed08103a4d3b426580383de2ca8766031a3a3755` (commit dated 14 December 2026)  
**Delivery status:** implementation specification, not deployed software. All 92 acceptance criteria NOT RUN; production remains NO-GO.

## 1. Executive summary
Phase 3 turns verified company facts and operational infrastructure into independently approved, reusable financial policies. It covers company-wide deposit limits, withholding tax, premature closure and maturity policies, and customer disclosures/documents. Phase 4 creates actual FD, RD, savings and lending schemes using these references. The existing FD/RD module already supplies several product and servicing capabilities; extend those, not a parallel financial engine.

The original onboarding handbook chapters 08, 09A, 09B and 09C are reproduced in `source_baseline/`. This package expands them using the Phase 1 and Phase 2 master requirements and the previous FD/RD specification. The branch head and selected relevant source excerpts were retrieved anew; screen contracts, data models and tests in this package are proposals. The client's workbook inputs discussed in the prior FD/RD specification are examples requiring confirmation, not approved terms.

## 2. Scope and phase dependencies
| In scope | Out of scope / dependency |
|---|---|
| Versioned company deposit policy, rate/tenure/amount limits, company capacity and branch restrictions | Phase 1 owns legal eligibility, audited NOF, reserve inputs; do not duplicate them |
| Tax rules, classification, aggregation, effective law, deduction and reporting/reconciliation interfaces | No live tax portal filing, remittance integration or unverified tax defaults |
| Premature closure, maturity, renewal, exception and calculation policy; account quote integration | Phase 4 completes product-specific opening and servicing; no new parallel ledger |
| Customer disclosure library, exact acceptance, issue and reissue controls | No fabricated signatures, legal approvals, or live member communication |
| Central setup navigation, granular readiness, migration, verification and phase handoff | Production launch remains Phase 5/external approval; no live payments |



Phase 1 supplies the applicable legal and financial facts and Rule 14 evaluation. Phase 2 supplies authorized staff, branch scope, canonical accounting, settlement and membership/share rules. Both are specifications until verified. Allow draft preparation in parallel, but require actual upstream evidence for the relevant publication or execution gate. Do not declare Phase 1 or 2 complete based on delivery of PRDs.

## 3. Master workflow
```mermaid
flowchart TD
 A["Phase 1 legal/financial facts + Phase 2 infrastructure"] --> B["08 Deposit policy and limits"]
 B --> C["09A Tax · 09B Closure · 09C Disclosures"]
 C --> D{"Applicable policies approved & evaluated?"}
 D -->|Yes| E["Phase 3 setup handoff"]
 E --> G["Phase 4 scheme configuration"]
 D -->|No| F["Return / resolve blocker"]
 F --> B
```


The four editors can be prepared in parallel after upstream dependencies resolve. Independent reviews bind exact revisions. A rejected or returned policy remains inactive. The phase readiness projector reads effective canonical configuration, not form submission counts. The phase handoff provides an input manifest, not permission to accept deposits.

## 4. Role and action matrix
| Role | Permitted responsibilities | Boundary |
|---|---|---|
| Company administrator | Coordinate policy setup, view statuses, assign authorized staff | Administrator status alone is not approval authority |
| Finance Maker | Draft company limits and tax/closure rules, submit evidence, run simulations | No self-approval; no fake external evidence or settlements |
| Compliance / CS Maker | Review statutory applicability, propose disclosure policy and exception requirements | No official declaration or professional sign-off invented by software |
| CA / external professional | Provide reviewed financial/tax opinion and evidence | External evidence label; not assumed app role |
| Checker | Review exact submitted versions, compare, return, reject, approve | Distinct actor, effective scope, approved authority; no silent payload changes |
| Authorized executor / accountant | Execute authorized financial commands, reconcile journals and remittances | No approval bypass or direct balance editing |
| Auditor / viewer | Inspect evidence, history and scoped exports | Read-only; protected data masked |



## 5. Information architecture and UI/UX
**Proposed route:** Company & Branches → Company Setup → Phase 3. Retain shortcuts from Deposits & Maturity and Accounting & Tally. Links open the exact owning record, preserving company, branch, language, business date and safe return path. Query parameters do not grant access. One canonical task list; no manual decision IDs, duplicate compliance forms or unbound uploads.

| Screen | Purpose |
|---|---|
| P3-S01 | Financial policy readiness and setup |
| P3-S02 | Independent review inbox, effective version history and handoff |
| P3-S03 | Deposit policy overview |
| P3-S04 | Policy limits wizard |
| P3-S05 | Capacity and diagnostics |
| P3-S06 | Independent limits review |
| P3-S07 | Tax policy catalogue |
| P3-S08 | Tax rules & declarations editor |
| P3-S09 | Tax simulator and independent review |
| P3-S10 | Tax control and reconciliation |
| P3-S11 | Closure & maturity catalogue |
| P3-S12 | Closure rule editor |
| P3-S13 | Settlement simulator & approval |
| P3-S14 | Account closure/renewal handoff |
| P3-S15 | Document template library |
| P3-S16 | Template editor and independent review |
| P3-S17 | Member acceptance and document evidence |
| P3-S18 | Issued document archive |



### P3-S01 — Financial policy readiness
One heading, sandbox banner and business date. Display four cards with configuration/review status, separate evaluation, evidence validity, effective dates, actual blocker, current responsible role and a direct action. Show company capacity and reserve as different inputs. Show tax coverage by product/payee category, closure and disclosures individually; an approved policy count is never enough. Show draftable versus publishable versus transaction-ready versus production-authorized separately. If the user cannot act, display the responsible role and permitted request/view action. On refresh, state comes from the server. The dashboard is responsive at 1440, 1024, 768 and 360px, with stacked cards and no whole-page horizontal overflow. Use existing design tokens and all six application locales.

### P3-S02 — Review and handoff
Tabs: My tasks, Awaiting review, Returned, Approved future, Effective, History. Counts use the same authorized query as displayed rows. Detail shows type, exact record and revision, submitter, reviewer, evidence, actual before/after diff, source/effective period, diagnostics and impacted schemes. Reviewer must not edit submitted payload. Meaningful notes required for decision; reasons on return or rejection. Deep links resolve exact version and stale actions become read-only. Handoff shows unresolved prerequisites and acceptance register results. Export actual results; never manufacture test evidence.

## 6. Shared lifecycle, data and API contracts
| Layer | States / invariant |
|---|---|
| Policy revision | Draft → Submitted → Returned/rejected OR Approved → Scheduled/effective → Superseded/retired. Submitted payload immutable; returned creates controlled revision. |
| Evaluation | Not evaluated / Pass / Fail / Unresolved / Not applicable (reviewed reason); separate from approval. |
| Evidence | Staged / scan pending / valid / invalid / rejected / superseded; exact purpose and subject, verified identity and effective period. |
| Quote / disclosure | Draft / valid / stale / accepted / executed / cancelled; bound to exact terms and revision. |
| Financial event | Authorized → executed / failed / reversed; unique idempotency key and immutable ledger event. |
| Readiness | Missing / Draft / Pending review / Future / Active with evaluation / Held / Not applicable; never use record existence alone. |



Logical API contract (map to existing commands, do not create redundant routes):

```text
PolicyReadModel = {
  companyId, branchScope, policyKind, revisionId, status,
  effectiveFrom, effectiveThrough, applicability, sourceRefs,
  evidenceRefs, validationResults, reviewer, nextAction, allowedActions
}
PolicyEvaluation = {
  companyId, businessDate, policyKind, recordRef, outcome,
  observedValue, requiredValue, reasonCodes, sourceRefs,
  responsibleRole, nextRoute, sandboxOnly, productionAuthorized: false
}
```

- Read by company/type/date/applicability, catalogue and detail, validate draft, simulate, submit and independently review; include expected revision and operation-specific idempotency key for mutations. Use server-selected effective references and immutable payloads. Re-evaluate on publication, relevant upstream change, business-date change and financial command.
- Data store: inventory actual policy revisions, canonical limits, withholding policy, scheme/contract snapshots, evidence/document services and workflow records. Add only missing fields/relations. Unique company/kind/version, defined date intervals and applicability constraints; index company/payee/tax year and source/event references; enforce DB integrity and transaction locking for exposure and posting. Do not rename canonical financial subject IDs arbitrarily.
- Tax law is evaluated at applicable triggering event, while contractual interest/closure terms are preserved subject to mandatory law. New publication must not reprice old contracts, rewrite prior approvals, or manufacture previously missing evidence. Historic reads must remain reproducible.
- Preserve all ledger postings, receipts, member profile, nominee, 15 allotted shares and existing certificate from manual sandbox journey. Use a separate migrated synthetic fixture for repeat and negative cases. No actual PAN/Aadhaar or real bank data in client demo.

## 7. Regulatory and tax guardrails (review gates)
The applicable statutory version is selected by the Phase 1/WP29 regulatory engine using company applicability and business date. Nidhi Rules, 2014 and amendments are the governing foundation; do not indiscriminately apply NBFC public-deposit directions to a Nidhi company. The ordinary Nidhi deposit multiplier, FD/RD tenure limits and premature closure conditions are described in the original FD/RD specification. Implement these only using applicable, reviewed source clauses and dated inputs. The ordinary 20× NOF ceiling is company-wide; reserve calculation is a distinct evaluation. RBI's published public-deposit rate ceiling is relevant through Rule 13's cross-reference, not a universal permission to accept deposits. The RBI FAQ currently describes 12.5% p.a.; source/date and applicability must be professionally reviewed, not hardcoded as a permanent cap.

Tax transition is a specific Phase 3 requirement: Income Tax Department guidance says the 1961 Act governs an applicable interest credit/payment trigger before 1 April 2026; the 2025 Act governs relevant events from that date, with non-salary TDS provisions in section 393 and corresponding table items. For interest credited 31 March and paid in April, retain the old regime and avoid a second deduction. Determine exact payee category, applicable thresholds, rate, exemption/declaration, filing and remittance rules with CA-approved evidence; this document does not certify any tax rate for this company.

Reference links consulted or carried forward (orientation, not comprehensive legal certification):
- [Nidhi Rules reference text](https://www.legitquest.com/act/nidhi-rules-2014/9BBB) — rules 7, 11, 12, 13, 14; compare with official Gazette versions.
- [MCA/PIB 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48).
- [Official Gazette 2024 amendment](https://egazette.gov.in/WriteReadData/2024/255487.pdf) — official document reference; full PDF not reviewed in this turn.
- [RBI FAQ](https://www.rbi.org.in/scripts/FAQView.aspx?Id=92) and [RBI direction](https://rbi.org.in/scripts/BS_ViewMasDirections.aspx?id=12958) — verify current operative direction, amendments and Rule 13 cross-reference. Draft amendments are not operative law.
- [Income Tax Department — TDS compliance and transition](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/tds-compliance) — checked 15 December 2026.
- [Income Tax Department — TDS rates under 2025 Act](https://www.incometaxindia.gov.in/hi/w/tds-rates) — reference for CA review, not automatic defaults.

Regulatory library must archive exact official source bytes, clause references, effective dates, applicability, reviewer and digest. Missing or conflicting sources remain unresolved. No claim that all current amendments or client tax circumstances have been independently verified.

## 8. Readiness decision matrix
| Condition | Configuration state | Business execution behavior |
|---|---|---|
| No approved current company limits | Missing / Pending | Draft allowed; no applicable scheme publication or acceptance |
| Statutory inputs approved but reserve fails | Held | No false compliance; apply command-specific restrictions, not blanket freeze of lawful servicing |
| No effective tax policy covering payee/event | Unresolved | Hold applicable execution; allow explicitly approved synthetic no-withholding only in sandbox |
| Closure terms missing or invalid | Held | No new scheme publication without required terms; preserve existing obligations and route exceptions |
| Disclosure version missing or consent stale | Held | No opening/funding with invalid required acceptance; existing archival reads allowed |
| All applicable configuration effective | Ready for Phase 4 | Product and transaction checks still required; production authorization false |



## 9. Implementation sequence and integration ownership
| Work package | Deliverables | Gate |
|---|---|---|
| P3-A / 08 | Company policy limits, capacity projection, atomic execution checks, effective version resolution | 08 criteria and no false readiness |
| P3-B / 09A | Tax rule matrix, resolver, credit/payment linkage, aggregation, reconciliation and transition tests | 09A criteria; CA review evidence or explicit sandbox scope |
| P3-C / 09B | Closure catalogue, boundaries, claims, quote and maturity/renewal linkage | 09B criteria; signed calculation vectors |
| P3-D / 09C | Document library, accepted artifact, issue/reissue and security | 09C criteria; verified template requirements |
| P3-E / shared | Centralized setup, inbox, readiness and migration/acceptance | 00 criteria and handoff; no open critical defects |



Implement shared schema and interfaces first with one migration owner; then parallel module work only after contracts agreed. Do not introduce competing policy or posting services. Code review each package, run targeted tests and baseline-to-tip migration checks, then integrated browser journeys. Record actual build SHA, tests, screenshot and financial reconciliation evidence. If a prerequisite from Phase 1/2 is absent, record and resolve in its canonical owner rather than fake a green check.

## 10. End-to-end verification scripts
| Journey | Actual steps to execute | Evidence and expected output |
|---|---|---|
| J1 Limits | Maker loads reviewed fixture, proposes limits; Checker returns invalid proposal, approves corrected version; advance business date; attempt competing cross-branch funding | Effective version correct; capacity never exceeded; no duplicate postings |
| J2 Tax | Configure historical and current tax rules, multiple accounts/payee/branches, credit/payment boundary, approved exception and remittance | Correct tax event and regime, gross = net + tax, no duplicate liability; balanced journal |
| J3 Closure | Approved monthly payout FD and RD with missed instalment; before/on/after lock-in and no-interest boundaries, lien, valid exceptional claim, maturity and renewal | Independent signed vectors; quote trace; blocked cases unchanged; exactly one valid payout |
| J4 Documents | Publish V1 terms, member acknowledges exact rendering, change terms before execution, obtain fresh consent, issue certificate, publish V2, retrieve V1 and test unauthorized download | Exact artifacts preserved; no invalid consent; unique certificate and sandbox watermark |
| J5 Readiness | Remove each applicable prerequisite independently; compare dashboard, review inbox, product readiness and direct API; resolve through correct workspace | No false pass; correct role/route; no access or financial bypass |
| J6 Migration | Clone legacy fixture with existing 15 shares/certificate, old contracts, placeholder tax references, pending revisions; migrate twice | Reconciliation report, unambiguous mapping, quarantined conflicts, preserved ledger/evidence, rollback rehearsal |

Use independent authenticated Maker and Checker accounts, not one session with role switch. Test direct API attacks and concurrency, date boundaries and stale authorization. Run typecheck, lint, i18n, calculation tests, existing Nidhi gate suites and migrated DB integration, plus rendered desktop/mobile browser tests. Exact existing commands must be confirmed in package.json at implementation time. Capture screenshots, API/DB assertions and journal amounts per criterion. No passing CI alone can substitute for requirement acceptance. Every criterion begins NOT RUN.

## 11. Client decisions required before actual activation
- Approved internal liability/rate/tenure limits, current audited NOF, exposure and reservation interpretation, branch sublimits and company capacity monitoring.
- FD 10.25% and RD 9/10/11% workbook rates: annual basis, approved calculation, tenure and publication dates. Confirm client terms fit applicable ceiling and internal policy.
- Tax regime, threshold basis and payee classification, aggregation scope, declaration/certificate validity, PAN handling, remittance and reporting requirements from CA.
- Workbook premature-closure chart meaning, signed elapsed-rate schedule, ordinary versus exceptional treatment, previous interest and tax recovery, renewal and unclaimed maturity procedure.
- Required document templates, language approval, member acceptance method and signing authority, retention and permitted access. Obtain actual approved documents securely; never use real proofs in sandbox.

## 12. Phase 4 handoff / exit gate
Provide entity and effective rule bundle references, approved deposit policy revision/cap/limits, verified capacity and reserve evaluation, applicable tax policy matrix and supported scope, closure versions, disclosure/template versions, reviewed ledger and bank configuration, independent review references, acceptance results and unresolved exceptions. Each scheme must resolve exact applicable records and pin its contractual versions. Drafts may continue where safe; activation/funding gates remain separately enforced.

Acceptance: all applicable P3 criteria passed with evidence or explicitly blocked with owner and release decision; no unresolved critical financial/security defect; source and professional sign-off documented for real policies; production remains disabled. Phase 3 completion does not itself grant permission to accept deposits or lend.
