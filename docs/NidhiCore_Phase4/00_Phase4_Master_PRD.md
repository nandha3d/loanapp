# Phase 4 — Financial Product Schemes & Account Lifecycle

**NidhiCore Finance | Product requirements and acceptance plan | 16 December 2026**

**Target branch:** `integration/nidhi-v4-customer-product`  
**Historical source audit:** `ed08103a4d3b426580383de2ca8766031a3a3755` (15 December handbook). This is a carried-forward baseline, not a fresh branch inspection.  
**Release:** Sandbox only. Production NO-GO. Requirements and tests proposed; all acceptance criteria NOT RUN.

## 1. Objective and deliverables

Turn approved company configuration into usable financial schemes. An eligible member can hold independent fixed deposits (FDs), recurring deposits (RDs), savings accounts where enabled, and secured loans. Staff configure reusable terms, obtain independent approval, generate authoritative quotes, execute controlled settlement, service the resulting contracts and reconcile them to one canonical ledger. Phase 4 is not simply a product master CRUD screen.

| Chapter | Product | Definition of delivered capability |
|---|---|---|
| 10 | Fixed deposits | Published rates and payout options; quote, approval, funding, account and certificate, interest, maturity, closure and renewal |
| 11 | Recurring deposits | Approved contribution/calculation policy, chart reconciliation, account and schedule, collections, missed/partial handling, settlement |
| 12 | Savings | Approved scheme, eligible opening, cleared/available balances, receipts, withdrawal, interest, holds and closure |
| 13 | Secured lending | Approved lending terms and schemes, eligible collateral, valuation, sanction, disbursement, repayments, custody and release |
| 00 | Shared | Readiness, cross-product exposure, exact task identity, authorization, settlement, documents, reporting, migration, Phase 5 evidence |

Out of scope: live financial execution, real KYC data, production legal/tax certification, unapproved loan/security types, unsecured lending, speculative new calculation modes and Phase 5 company-wide release or operational UAT sign-off. Phase 4 specifies product-level lifecycle and acceptance; Phase 5 chapters 14–15 own overall release readiness and daily end-to-end verification. Do not treat this PRD as a license to activate live operations.

## 2. Dependencies and traceability

| Upstream owner | Required inputs | Gate |
|---|---|---|
| Phase 1: 01–04 | Company and applicable statutory bundle, dated financial/NOF and reserve evaluation | Actual reviewed facts; block affected new business if unresolved or failed |
| Phase 2: 05–07 | Branch scope, staff roles and authority, bank/teller, posting mappings and open period, member eligibility, qualifying share policy | Valid actor and member, exact settlement route and accounting mapping |
| Phase 3: 08, 09A–C | Effective company deposit limits/capacity, tax coverage, closure/maturity policy, approved template and consent policy | Match kind, company, branch, date, payee/event and operation; no fallback placeholders |
| Phase 4 chapter 13 | Reviewed lending terms and applicable lending rule configuration | Approved collateral categories, valuation/custody, pricing and exposure limits before loan scheme publication |
| Phase 5: 14–15 | Consumes Phase 4 evidence and open blockers | Integrated journeys, independent reconciliation and separate release decision |

Allow drafts with explicitly identified gaps; never publish a scheme with invalid required terms or approve/fund a contract against a stale quote. Each financial execution evaluates command-specific law and eligibility, and checks actual balances and authority. Preserve legal obligations of existing accounts even when new origination is held; route unsupported servicing to a controlled exception, not an arbitrary freeze.

## 3. Existing capability and corrective approach

The supplied handbook and earlier FD/RD implementation specification are the evidence baseline. They report existing FD/RD scheme builder, canonical quote/allocation/settlement services, member drawers, loan scheme/collateral functions and earlier evidence reports. FD/RD active counts were missing in the local screenshot; savings setup and complete staff servicing were not established; a prior member lacked eligible collateral. Earlier source review identified wrong-kind fallback, stale quote/consent risk, placeholder policy/evidence hashes, unsupported configuration modes, and savings quick drawer controls. These are regression targets, not claims that today's tip still has each defect. Inspect current schema, service commands, routes, authorization and tests before editing; reuse existing implementation. Preserve subsequent fixes; report confirmed, changed and unresolved defects separately.

Primary sources: the supplied Company Onboarding Markdown zip (chapters reproduced in source_baseline), Phase 3 package and NidhiCore FD/RD UI UX Backend Implementation specification. The latter contains anonymized workbook findings and older source excerpts; use the workbook cases as comparison fixtures, never as approved contractual terms. No fresh GitHub checkout, workbook audit, statutory research or test execution occurred for this package.

## 4. Roles and boundaries

| Role | Allowed actions | Not allowed |
|---|---|---|
| Setup administrator | Coordinate configuration, view readiness, assign scoped tasks | Role label alone cannot grant financial approval |
| Product Maker | Draft schemes, simulate calculations, reconcile chart, submit versions | Self-approve or change submitted terms |
| Finance/Compliance reviewer | Verify policy fit, evidence, accounting mapping, reviewed calculations | Invent statutory approval or waive mandatory constraints |
| Member service Maker | Choose eligible member and exact product, quote and capture agreement, submit service request | Mark funds cleared or fabricate signatures |
| Checker | Approve, reject or return exact independent request within authority | Edit approved immutable payload or reuse another task |
| Teller/settlement executor | Confirm allowed payment evidence and execute authorized commands | Receipt without valid funding; direct journal/balance editing |
| Collateral officer/valuer/custodian | Record valuation, custody and release evidence within assigned authority | Approve own valuation when independent review required; release encumbered assets |
| Accountant / auditor | Reconcile, review events and run controlled correction requests; read authorized evidence | Backdate around closed periods; erase postings |

All server calls bind authenticated company, branch, operation, subject and current authority. Approval and financial execution are distinct even if assigned to the same permitted Checker; apply separate action-specific requirements. Use separate authenticated Maker/Checker sessions for evidence.

## 5. Information architecture and UI UX

Proposed navigation: Company & Branches → Company Setup → Phase 4; management shortcuts from Deposits & Maturity → Schemes & Settings, and Secured Lending → Lending Terms / Loan Schemes. Daily work stays in existing Deposits & Maturity and Secured Lending sections. Member 360 opens an exact kind/member/branch context. Do not duplicate policy forms from Phase 3.

| Screen ID | Screen | Required content and action |
|---|---|---|
| P4-S01 | Product readiness | Four product cards with configuration, effective version, eligible branch, originations/servicing state and next action; separate production status |
| P4-S02 | Scheme catalogue | Filter kind, branch, effective date, active/future/retired/draft; compare and clone to new revision |
| P4-S03 | Scheme builder | Basics → amounts/tenure → rates/calculation → payment/calendar → settlement/eligibility → documents → preview; conditional FD/RD fields |
| P4-S04 | RD chart reconciliation | File/staging batch, cells, source vs calculated amount, variance, decision and audit |
| P4-S05 | Independent scheme review | Exact submitted version, diff, limits and evidence, sample quote, approval/return/reject |
| P4-S06 | Member 360 product actions | Exact member/branch; eligible schemes and blockers; existing accounts individually listed |
| P4-S07 | FD opening wizard | Amount/term, server quote and cash flows, nominee/instruction, verified account and exact disclosures |
| P4-S08 | RD opening wizard | Instalment/term, due dates, scheduled vs actual value, acceptance and submission |
| P4-S09 | Application / review detail | Exact application, pinned quote, decision and pending-funding state, authorized next action |
| P4-S10 | Funding / settlement | Intent, direction, bank/teller and exact evidence, confirm/post, result/reconcile unknown |
| P4-S11 | FD Account 360 | Principal/interest/paid/tax, contractual snapshot, payout schedule, receipt and certificate |
| P4-S12 | RD Account 360 | Due rows, actual allocations, arrears, paid principal, projected and actual maturity |
| P4-S13 | RD Collections | Due/overdue filters, exact allocation preview, receipt, partial/late status and reversal |
| P4-S14 | Accrual and payout centre | Scheduled vs accrued vs paid, gross/tax/net, approval and reconciliation |
| P4-S15 | Maturity / closure / renewal | Eligibility, quote breakdown, claim/lien, settlement destination, review and execution |
| P4-S16 | Documents | Issued certificates/passbooks/agreements/statements, exact contract, secure view/print/reissue |
| P4-S17 | Savings schemes | Enablement, rate/balance limits, eligibility, interest/withdrawal rules, approval/version |
| P4-S18 | Savings opening | Member and approved terms, reviewed consent, optional initial receipt via posting workflow |
| P4-S19 | Savings Account 360 | Posted/cleared/available/held, statement, interest, receipt/withdrawal/freeze/close controls |
| P4-S20 | Savings transaction review | Balance and authority recheck, exact evidence, action and correction history |
| P4-S21 | Lending terms / scheme builder | Collateral type, policy refs, max exposure, pricing, LTV, tenure and repayment strategy |
| P4-S22 | Collateral registry / valuation | Ownership, type, valuation source/date, custody, liens, insurance/expiry if applicable |
| P4-S23 | Loan application / quote | Member, scheme, requested amount, approved valuation, exposure, schedule and disclosures |
| P4-S24 | Sanction & disbursement | Separate decisions, actual bank instruction/evidence, posting and resulting loan number |
| P4-S25 | Loan Account 360 | Principal, interest, dues, allocations, receipts, repayment schedule and security links |
| P4-S26 | Repayment / foreclosure | Exact allocation and quotation, outstanding, approved settlement and correction |
| P4-S27 | Custody / release / recoveries | Outstanding liens, release eligibility, custody handoff, reviewed exception workflows |
| P4-S28 | Reports / handoff | Registers, as-of controls, reconciliation, test status, build and unresolved blockers |

Use existing app design tokens and locale infrastructure. Currency and rate values show units and precision; do not label annual percentage as monthly rate. Make status, amount, business date, exact subject and next action visible. Guidance and blocked actions identify actual reasons and owner. Pagination and searchable scoped catalogues; no technical IDs exposed in normal forms. Responsive layouts at 1440, 1024, 768, 360 px, keyboard navigation, labeled inputs, accessible status text, no whole-page horizontal scrolling. Confirm supported app locales at implementation. Financial previews explicitly say estimate versus contractual projection versus posted amount. Never show success until server confirms durable state.

## 6. Authoritative lifecycle and financial contract

| Entity | Proposed domain states; map to canonical persisted states |
|---|---|
| Scheme revision | Draft → Submitted → Returned/rejected or Approved → Scheduled/effective → Superseded/retired |
| Application | Draft → Submitted → Returned/rejected or Approved → Pending funding/disbursement → Active (only after authorized posting, or approved zero-opening savings) |
| Quote / agreement | Valid → stale / accepted → executed; quote bound to exact member, branch, terms, inputs, hash and expiry |
| Financial event | Staged → independently confirmed → reserved/authorized → posted; failed/unknown → reconcile; reversed by linked controlled event |
| Deposit | Pending funding → active → closure/matured → settlement authorized → paid/closed, renewed or unclaimed |
| RD schedule | Scheduled due items; actual allocation separate: unpaid/part-paid/paid/overdue; linked reversal recomputes balances |
| Savings | Open/active → restricted/frozen → closure pending → closed; uncleared and held amounts separate |
| Loan | Draft → appraisal → sanction review → sanctioned pending disbursement → active → settled/closed; collections/arrears and collateral states separate |
| Collateral | Proposed → verified/valued → held/encumbered → eligible for release → released, or authorized enforcement |

Submission snapshots cannot be silently edited. New revisions do not alter approved historic contracts; mandatory law changes are explicit command-specific reviews and adjustments. Approvals do not themselves post money. A receipt is one uniquely linked posted event; schedules are not actual receipts. Use canonical ledger event references, never duplicate journals. A failed or unknown bank outcome must remain unresolved pending reconciliation, not be retried as a new transfer.

## 7. Server, data and API contracts

These are logical contracts, not an instruction to add a competing schema. Confirm Prisma models, existing API routes, event services and workflow owner at current tip. Map each proposed field and action to canonical implementation, adding only missing components.

| Record | Required fields/invariants |
|---|---|
| Scheme / revision | company, kind, stable code, revision, branch scope, effective interval, terms schema/version, evidence and policy references; approved payload immutable; non-overlapping valid windows |
| Quote | company/member/branch, scheme + revision, operation, normalized monetary/term inputs, business date, engine + policy references, schedule and digest, expiry and warnings; server generated |
| Contract | stable account/loan number, application, accepted quote and disclosure rendering, exact contractual terms, member/nominee/collateral as applicable; independent history |
| Workflow request | exact subject type/id/revision/operation, maker and authorized checker, status/decision/reason, event refs; one live request per intent |
| Settlement intent | subject, operation, direction, expected amount/currency, funding destination/source, unique evidence line, status, approval, posting key; cannot be reused |
| Schedule/allocations | contractual due rows/index/date; posted allocation events and reversals separate; principal/interest/tax split per approved ordering |
| Capacity / exposure | canonical posted liability, reservation/consumption, member and collateral exposure as applicable; transactionally reconciled across branches |
| Collateral | category, verified ownership/reference, valuation source/time, eligible value, custody, unique encumbrance, release/enforcement refs |
| Financial event | operation key, account, business date, amounts, journal entry and receipt, calculation trace, reversal lineage |
| Document | subject, purpose, template/rendering digest, consent, issue/reissue lineage, actor and authorized storage; demo watermark |

Logical read models: readiness by kind and operation; list schemes at company/branch/date; quote eligibility; application/account projection and next authorized action; exact review inbox; statements and reports. Logical mutations: save/validate draft, submit, decide, publish/retire, quote, accept, apply, approve opening/sanction, stage/confirm/consume settlement, post receipts/accrual/payout, quote/execute closure or renewal, custody and release, reverse/correct. Prefer existing deposits route `/api/nidhi/customer/deposits` and current lending/membership/settlement services; command names in module specs are intent labels, not verified new endpoints.

```json
{
  "subjectType": "DEPOSIT_APPLICATION",
  "subjectId": "app-fixture-01",
  "expectedRevision": 2,
  "schemeVersionId": "fd-fixture-v1",
  "businessDate": "2026-12-16",
  "operation": "CONFIRM_FUNDING",
  "idempotencyKey": "fixture-request-01",
  "quoteRef": "quote-fixture-01",
  "settlementIntentRef": "intent-fixture-01"
}
```

Server derives tenant/actor from authentication, validates scope and effective grants, expected revision and canonical payload digest; conflicting replay with same key denied, identical authorized replay returns original result without new mutation. Lock company capacity and affected account/member/encumbrance/settlement records in consistent order; recheck effective policy, authority, source evidence and balances in authoritative transaction. Enforce uniqueness at DB, handle serialization retries and safe recovery. Use transactional outbox for async issuance/notifications; never claim bank settlement from a browser callback alone.

Money: fixed decimal, INR posted at paise, explicit rounding stages and residual treatment; rates decimal percentage points with basis, no binary float. Dates use configured business calendar and audited UTC event times; intervals half-open, business displayed through date. Calculate by tested versioned engine; store exact method and cash flows. Receipts and journal debit/credit balance; reconciliation report compares subledger totals to GL, bank/teller and tax payable. Never erase or directly alter prior events; correct with authorized linked reversal/adjustment and retain history.

## 8. Readiness decision matrix

| Scenario | Draft | Publish new scheme | New execution | Existing servicing |
|---|---|---|---|---|
| Missing required Phase 1–3 input | Yes, marked blocker | No | No for affected operation | Command-specific assessment |
| Scheme valid but future or retired | Yes successor | Approved future only | No new account on unavailable version | Preserve historic contracts |
| Current policy invalidates a candidate | Yes | No | Re-evaluate and hold affected request | Review applicable law; no silent repricing |
| Eligible member, approved contract, no confirmed funds | Yes | Independent | Pending funding only | No posted receipt/activation |
| Product type disabled / unsupported calculation | Yes if planning allowed | No | No | Authorized legacy servicing only |
| All relevant gates satisfied | Yes | Effective | Authorized sandbox command only | Per contract/current applicable law |

Resolve real outcomes, not approved-row counts. Use precise reason codes, responsible role and actual remediation route. Readiness and direct commands use same authoritative evaluator. No new product becomes available based on creation date alone. For savings/lending not enabled or not applicable, record reviewed scope and reason rather than falsely passing a missing configuration.

## 9. Implementation plan

| Work package | Scope | Dependencies / exit gate |
|---|---|---|
| P4-A | Inventory, shared contracts, readiness, versioning, data migration and fixtures | Reconcile current source with Phase 1–3; shared schema owner; no duplicate ledger/API |
| P4-B | FD scheme and opening, accrual, servicing | Phase 3 revisions; signed sandbox vectors; chapter 10 tests |
| P4-C | RD chart, due schedule, allocation, maturity | Shared versioning/funding; canonical schedule; chapter 11 tests |
| P4-D | Savings scheme and staff lifecycle | Eligibility, receipt/withdrawal and balance controls; chapter 12 tests |
| P4-E | Lending term/scheme, collateral, sanction, repayment/release | Reviewed applicable rule bundle and custody policy; chapter 13 tests |
| P4-F | Cross-product concurrency, migration, role journeys, reconciliation and handoff | All applicable criteria witnessed; open defects classified; Phase 5 package |

Start with existing route/service inventory and failing tests for confirmed defects. Implement shared schema and boundaries before parallel module work. Each PR contains executable tests, migration and rollback evidence, screenshots if UI changed, calculation traces and journal proof. Verify actual package scripts; do not invent test commands or report CI results without running. Use disposable migrated sandbox with independent actor sessions, fixed business dates and synthetic member/bank/collateral records.

## 10. Mandatory end-to-end test journeys

| Journey | Steps | Evidence required |
|---|---|---|
| J1 FD origination to maturity | Create allowed scheme, return and approve successor, quote, independent review, exact funding, receipt/certificate, payout, normal maturity | Quote trace, approval and journal; no duplicate principal/interest |
| J2 RD import and collection | Import 39 chart cells, review variances, approved scheme, first instalment, next due, late/partial/missed and reverse; maturity | Reconciled chart, due/actual allocation history, receipt and payout match |
| J3 Savings | Publish enabled scheme, eligible open, receipt pending then clear, concurrent withdrawals, interest credit, authorized hold/release, close | Available balance trace, no overdraw or duplicate events, statement and GL |
| J4 Lending | Approved terms and scheme, collateral ownership/valuation/custody, quote/sanction, confirmed disbursement, partial repayments, full settlement and release | Exposure/LTV and pricing trace, exact bank evidence, outstanding and custody audit |
| J5 Multiple accounts | Same member two FDs plus RD and savings; attempt reuse of payment/approval; cross-branch capacity competition and foreign read | Exact independent IDs and histories; one capacity check, no leaks or repeat posts |
| J6 Revisions and servicing | Future/retire scheme, change company limits, stale quote, revoke staff scope; service old account | Availability correct, historical contract preserved, denied API attempts |
| J7 Migration and recovery | Clone baseline including existing 15-share transaction and legacy docs, dry-run, apply, replay, restore rehearsal, simulate unknown bank and document failure | Reconciliation counts/amounts, orphan queue, intact history, safe recovery |
| J8 Phase 5 handoff | Inspect each product readiness, scoped evidence, UAT register; disable one product and simulate a critical blocker | No false Ready or production GO; actual owner and corrective route |

Test calculations with independently reviewed golden vectors and boundary cases. Validate direct API and concurrency, business-date edges, stale approvals, invalid content, redacted exports and rendering at supported sizes. For every test record actual result, build SHA, branch, business date, tester, reviewer, evidence and defect. A reported earlier pass cannot be treated as this release's acceptance.

## 11. Client decisions and release constraints

Confirm FD annual rate and monthly-payout meaning, amount bands, day count/rounding, compounding and payout dates; RD collection timing, penalties, missed contributions and chart method; savings enablement, interest basis, cap treatment, withdrawal channels and account restrictions; secured categories, valuation validity/haircut, LTV/exposure, pricing and spread, repayment allocation and enforcement process. Confirm accounting mapping, bank/teller evidence, closure/claim/renewal and applicable tax policy, documents and languages with authorized professionals. Exact legal constraints, current law, tax treatment and exception applicability must come from reviewed effective Phase 1/WP29 and Phase 3 rules; this PRD is not new legal or financial advice. Never adopt workbook rates or terms automatically.

## 12. Definition of done and Phase 5 handoff

Provide exact product/version and linked upstream policy manifest, effective scope, reviewed calculation vectors, demo accounts with independent approvals/settlements, receipts/documents, reconciled journals and subledgers, capacity/exposure results, migration/recovery evidence, all applicable criteria and test outcomes, build and blockers. All P0 criteria for an enabled product must pass with evidence before sandbox capability is marked ready. Pending/failed items remain held; reviewed exclusions must state scope and reason. No open critical security, integrity or financial defect. Production authorization remains false; Phase 5 verifies integrated company operations and release criteria separately.
