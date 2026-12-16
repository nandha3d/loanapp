# Phase 2 — Company operational infrastructure

**NidhiCore Finance | Product requirements and acceptance plan | 15 December 2026**  
**Branch:** `integration/nidhi-v4-customer-product`  
**Historical review baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed implementation and verification contract. All new acceptance tests NOT RUN. Production NO-GO.

## 1. Executive summary
Phase 2 prepares a multi-branch Nidhi company's operational infrastructure after the legal and statutory foundation in Phase 1. It gives the company a guided path to establish permitted locations and staff authority, bank and ledger configuration, and legally reviewed membership/share policies. An employee must never need to find a technical hash, copy an approval ID, create a fictitious settlement or guess which module owns a prerequisite. Existing working membership, shares, payment and accounting services remain canonical.

This package expands original handbook chapters 05–07 (copies in `source_baseline/`). The Phase 1 master PRD supplies the shared legal identity, policy, audited NOF and Rule 14 inputs. Existing navigation and earlier findings below come from that handbook and the supplied sandbox screenshots; the screen IDs, state definitions, proposed contracts and tests are new requirements. No fresh repository audit or live application verification is claimed.

## 2. Scope and boundaries
| In scope | Excluded / later dependency |
|---|---|
| Registered office, planned branches, legal eligibility, activation, servicing-only/closure, branch limits | Government filings or permission issuance; no simulated authorization of real branches |
| Named staff, roles, financial grants, delegation, session revocation and handover | Payroll, HR attendance and real email/SMS delivery |
| House banks, COA, opening balances, periods, working dates, evidence, teller/vault, reconciliation | Live bank integration, live payment execution, final tax integration; product-specific accounting in later phases |
| Membership admission and share policy revisions, authorized capital, onboarding/nominee dependency, subscription/allotment integration and eligibility | Full replacement of the working member wizard; full dividends, claims, FD/RD/loan servicing redesign |
| Shared readiness, navigation, migration, security and acceptance | Phase 3 deposit limits, tax, closure/disclosures; Phase 4 scheme publication; Phase 5 daily operations and final release |

## 3. Phase 1 handoff and bootstrapping
- Provision the tenant and two independent authorized setup actors using the existing controlled provisioning process. Initial access cannot itself constitute financial authority. If only one actor exists, save drafts and show independent reviewer required; never self-approve to bootstrap.
- Consume the verified legal entity ID, registered office address/state/district, applicable source bundle and policy version, declaration/operating evaluation, audited NOF/financial inputs and reserve evaluation by canonical reference. Do not copy them into new editable master tables.
- Permit planning, draft setup and synthetic UAT where approved. Keep legal eligibility, current operational capability and actual production execution separate. A newly incorporated company may not have the required profit history to open additional branches; readiness at the registered office must not require opening an unlawful branch.
- Section 05 precedes branch-scoped financial setup; section 06 supplies settlement and ledger prerequisites for section 07. Drafts can run in parallel, but publication/financial execution must enforce dependencies. Reevaluate statutory applicability when Phase 2 changes relevant facts; no implicit change to audited NOF from a synthetic share purchase.

## 4. Roles and permissions
| Role | Allowed responsibilities | Explicit boundary |
|---|---|---|
| Owner / company administrator | Provision users, coordinate setup, view progress | No automatic reviewer or execution privilege |
| Governance Maker / CS | Propose branch lifecycle, limits, legal documents, share policy | Cannot issue official permission or approve own proposal |
| Staff administrator | Invite users, request role/branch/grant changes, handover | No unilateral privilege escalation |
| Finance Maker | Propose bank, mappings, balances, calendar, settlement evidence | Cannot confirm own evidence or invent payment |
| Checker | Independently review exact submitted revision; return/reject/approve | Effective, scoped grant and distinct actor required |
| Teller / vault custodian | Authorized cash operation and custody acknowledgement | Own drawer, valid session and amount limits; dual controls as applicable |
| Executor | Execute specifically authorized canonical financial action | No bypass of policy, evidence, value date, limits or idempotency |
| Auditor / viewer | Read approved records, history, reconciliation, permitted exports | Read-only; masked data and tenant scope |

Map these functional responsibilities to actual existing app roles and effective authority grants. Finance/CS/CA are responsibility or external professional evidence labels, not necessarily separate provisioned login types. Apply explicit server checks, not `superadmin` alone.

## 5. Master flowchart
```mermaid
flowchart TD
 A["Phase 1 references and independent setup actors"] --> B["05 Registered office, branch plan and staff grants"]
 B --> C["06 Bank, COA, periods and channel controls"]
 C --> D["07 Admission, share terms and capital controls"]
 D --> E{"Applicable configuration and evidence complete?"}
 E -->|No| F["Resolve exact blocker; return to owning workspace"]
 F --> B
 E -->|Yes| G["Phase 2 setup handoff; production still disabled"]
 G --> H["Phase 3 financial policies and limits"]
```

## 6. Information architecture and screen inventory
**Proposed:** Company & Branches → Company Setup → Phase 2. Reuse existing company, staff, accounting, shares and member workspaces as the canonical editors. Deep links include authorized tenant/company, branch, record/revision and return context; never trust query parameters as permission. A single task list resolves to the exact business record and independent review.

| Screen | Workspace | Owner / action |
|---|---|---|
| P2-S01 | Phase 2 overview and readiness | Setup administrator; Start/Continue/View blocker |
| P2-S02 | Setup task review & handoff | Checker / auditor; Inspect/Review/Export evidence |
| P2-S03–07 | Branch register, eligibility, lifecycle/limits, staff directory, authority & handover | Section 05 |
| P2-S08–13 | Bank registry, COA/opening balances, calendar/periods, statement/reconciliation, teller/vault, reports/close | Section 06 |
| P2-S14–18 | Membership/share policy, capital, policy review, onboarding integration, share transaction & eligibility | Section 07 |

### P2-S01 — Setup dashboard
One title and environment banner. Header: legal company, branch selector (company-wide summary by default for authorized users), as-of business date, Phase 1 dependency status, build/environment in details. Three section cards with separate review status, evaluation, missing prerequisites, responsible role, due date and direct action. Show registered office readiness and optional branches individually. Expand bank versus cash readiness; distinguish policy publication from transaction readiness. Never display a single green check that implies all services are available.

### P2-S02 — Task review and handoff
Queue tabs: My tasks, Awaiting review, Returned, Approved/future, Effective, History. Counts derive from the same scoped query as rows. Each row: entity, operation, revision, requester, current assignee, reviewer, due/effective date, outcome, next action. Detail drawer includes immutable payload diff, evidence preview and technical details collapsed. Required meaningful notes for decisions; precise reason on return/reject. Handoff summary links all nine original handbook checks and expanded acceptance IDs; export actual results. An old submitted revision must not remain actionable after successor completion unless it represents a distinct required action.

## 7. Shared state and backend contract
| Layer | Logical states and meaning |
|---|---|
| Configuration | Draft → Submitted → Returned/rejected OR Approved → Scheduled/effective → Superseded/retired; historical versions immutable |
| Evaluation | Not evaluated / Pass / Fail / Unresolved / Not applicable with reviewed reason; separate from approval |
| Branch | Registered office or Planned → Pending eligibility/review → Approved future → Active → Servicing-only/suspended → Closed; obligations tracked separately |
| Staff authority | Invited / Active / Suspended / Revoked; grant pending/effective/future/expired/revoked, action-specific |
| Settlement | Staged → independently confirmed → matched/reserved → consumed by canonical posting; rejection/reversal tracked, never silently reused |
| Readiness | Not started / Action required / Waiting on review / Held / Ready for next phase; scope and date explicit |

Proposed logical read model (adapt to actual schema, not a parallel table): `scope`, `environment`, `businessDate`, `recordId`, `revision`, `approvalStatus`, `evaluationStatus`, `effectiveAt`, `observed`, `required`, `blockers[]`, `responsibleRole`, `nextAction`, `dependencyIds[]`, `evaluatedAt`, `sourceRevision`, `version`. Write actions carry exact entity/transaction/revision ID, expected version, idempotency key, business date and reason. Server derives actor, tenant, scope and allowed action; reject stale or unauthorized writes before mutation. Review results and financial execution remain distinct where required.

### Transaction and data integrity
- Inventory existing Prisma models, routes, services, constraints and test scripts before changes. Reuse WP16/WP25 organization and session services, WP20 accounting/settlement, WP17/WP18 member/share services, WP28 workflow orchestration and WP29 rules. Proposed logical names are not assertions of existing endpoints.
- Scope every query/mutation/export/evidence download by tenant, company, app and applicable branch authority. Company-wide limits, capital, NOF and register are aggregated once at the legal-entity level, not multiplied by branch count. Use server-side filters and pagination.
- Bind approval to exact immutable payload, policy version, transaction target, amount/date and reviewer. Separate original requester, assignee, approver and executor. Atomic locks/optimistic versioning, unique keys and idempotent replay prevent double posting or double approval. If a prerequisite changes between review and execution, recompute and return typed hold.
- Reuse encrypted document storage, server-computed digest, file scanning, purpose binding, authenticated preview and masked export. A hash is not a signature. Never reuse unrelated evidence or leak credentials, full identity numbers or bank details into logs.
- Use exact decimal/paise and integer shares, approved business calendar/timezone and immutable effective dates. Do not use browser time or floating point for financial limits. Enforce limits at commit with concurrency-safe reservations; only release reservations on valid cancellation/expiry; no silent reset.
- Render clear business errors: missing evidence, no independent reviewer, expired grant, branch not eligible, missing mapping, period closed, payment mismatch, insufficient shares. Preserve draft and provide permitted next action; do not show raw traces. Keyboard accessible, responsive, consistent status labels and existing localization; do not reveal technical fields outside authorized details.

## 8. Readiness decision matrix
| Readiness dimension | Pass requires | Cannot imply |
|---|---|---|
| Company infrastructure | Required effective registered-office setup, staff grants, mappings and policy | Legal permission to accept deposits |
| Optional branch | Reviewed applicable branch conditions, required permission, independent activation, branch-specific infrastructure | Every planned branch must be activated |
| Bank channel | Active verified account/mapping, applicable open period, valid authority and matching settlement controls | Cash channel ready or money received |
| Cash channel | Authorized teller/vault setup; active session and balance/limits when executing | Every user may transact cash |
| Membership/share policy | Effective independently reviewed lawful terms and capital control | Member holds shares or is automatically admitted |
| Service eligibility | Exact member, approved scheme, actual holdings, KYC/nominee as required, current scope and regulatory checks | Automatic approval, funding or financial posting |
| Production | Separate engineering, financial, statutory and owner release gates | Any synthetic PASS can satisfy production |

Phase 2 handoff can record a validly unavailable optional branch/channel with a reason. An incomplete required control stays held. Do not prevent lawful servicing solely because new origination is blocked; route it through the applicable authority and regulatory decision.

## 9. Synthetic verification fixtures
| Fixture | Expected result |
|---|---|
| New company with no audited three-year profit history | Plan additional branch, but no branch activation without applicable eligibility. Registered office evaluated separately. |
| Separate eligible training-company fixture with approved history | Test same-district, outside-district, extra branch and closure rules using reviewed synthetic evidence; never assign false facts to existing company. |
| Branch A limit ₹50,000 per transaction / ₹1,00,000 daily (illustrative internal policy) | Exactly-boundary success; three concurrent ₹40,000 commitments cannot all execute against ₹1,00,000 daily headroom; define operation/direction and reservation basis. |
| Bank statement opening ₹0, credit ₹150, closing ₹150 | Staged and confirmed evidence does not post; later exact authorized receipt consumes once. |
| Balanced FD receipt ₹50,000 in controlled fixture | Dr bank, Cr FD liability (or canonical equivalent); only if Phase 3/4 fixture and execution prerequisites valid. Otherwise record dependency hold, never bypass. |
| Existing Training Member A | 15 shares, ₹10 face value, displayed ₹150 capital and CERT-1; preserve exact existing IDs where present. |
| Additional purchase of 10 shares | ₹100 received and validly allotted; 25 shares and ₹250 for isolated member fixture, not asserted as company total. |
| Admission policy requiring 1 share at ₹10 | ₹10 required before applicable final admission; no fake allotment, no blanket statutory default. |

## 10. Migration and implementation sequence
1. Capture exact latest remote/local build, schema, existing UAT baseline and source changes since historical commit. Back up disposable sandbox and reconcile balances, members, certificates, bank evidence and actor IDs.
2. Implement shared scope/readiness/approval projection and navigation; establish independent staff bootstrap; migrate existing grants without privilege expansion.
3. Complete section 05 branch governance, limits, staff, handover and revocation. Then section 06 banks, mappings, periods and channel controls; then section 07 versioned policy/capital and member integration.
4. Adopt additive migrations where necessary; legacy records without evidence stay imported/unverified. Preserve prior legal/financial history and unknown attribution; no destructive resets, no guessed reviewer, no auto-approval. Reconcile duplicate tasks only with exact lineage.
5. Run unit, API authorization, migrated DB, concurrency and browser journeys using distinct authorized users. Record actual status per criterion (PASS / FAIL / BLOCKED / NOT RUN); no inferred PASS from CI.
6. Verify local and separately hosted sandbox deployment, environment labels, secrets handling, smoke tests, backup/restore and rollback/forward fix. Keep real payments, real data and production execution disabled.

## 11. Acceptance and completion
The three PRDs and shared stories contain 42 stories, 84 individually tracked acceptance criteria, 18 screen specifications and four flowcharts. The nine original handbook checks are mapped in the crosswalk. All tests begin NOT RUN. Negative tests must assert unchanged protected records and journal counts; financial positives assert subledger, settlement, workflow and journal consistency. Record exact build, environment, business date, tester, reviewer, evidence and defect link.

Phase 2 is complete for the declared environment only when mandatory configuration is effective, branch and staff gates enforced, settlement and ledger reconciled, membership/share policy legally reviewed, existing history preserved and all applicable acceptance criteria evidenced. Optional features can be held with explicit scope; unresolved required criteria remain open. Phase 3 receives canonical IDs, effective versions, readiness blockers and evidence links, not duplicated manual inputs. Production remains NO-GO until final gates are satisfied.

## 12. References and legal boundary
Source: [original 05](source_baseline/05_branches_and_staff_authority.md), [06](source_baseline/06_bank_accounts_and_accounting_configuration.md), [07](source_baseline/07_membership_and_share_policy.md); previous Phase 1 PRD; supplied sandbox screenshots. The earlier handbook cites pinned implementation files and reported WP results; this package does not independently re-run them.

Regulatory orientation checked 15 December 2026: [MCA/PIB 2022 declaration explanation](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48), [Rule 10 amendment-aware reference](https://ca2013.com/rule/rule-10-nidhi-rules-2014-2/), [Nidhi Rules 7, 8, 10 (consolidated reference)](https://www.aubsp.com/nidhi-rules/), [Companies Act section 2(55)](https://ca2013.com/section-255-member/), [section 88](https://ca2013.com/register-of-members-etc/). These references guide requirements, not a comprehensive legal opinion. Before implementation publication, archive authoritative Gazette text with amendments, exact clause/effective dates, company cohort and CS/CA review in the Phase 1 source library; unresolved interpretation remains a hold. Company policies cannot weaken applicable law.
