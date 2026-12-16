# Phase 1 — Company foundation & statutory configuration

**NidhiCore Finance | Product requirements and acceptance plan | 15 December 2026**  
**Branch:** `integration/nidhi-v4-customer-product`  
**Reference baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed corrective implementation; production NO-GO. Not a legal opinion or a new test execution.

## 1. Executive summary
Phase 1 gives a newly onboarded Nidhi company one guided route to establish its legal identity, determine statutory applicability, review financial inputs and evaluate the required reserve. It replaces disconnected forms, defaulted regulatory flags and green indicators based only on record existence with clear actions and independently reviewed, versioned evidence. It must work for a new multi-branch company and for the existing synthetic tenant without destroying the member lifecycle work already delivered.

This package expands the four Phase 1 chapters in the previous Company Onboarding Handbook. Their source findings are the baseline; the proposed screens, state contract, user stories and acceptance checks are new design requirements. Existing UI names are distinguished from proposed setup screens. Do not assume that a new API, model or screen described here exists already.

## 2. Scope and boundaries

| In scope | Out of scope / dependency |
|---|---|
| Company profile, legal evidence and operating eligibility | Incorporating a real company or obtaining government authorization on behalf of the client |
| Applicability, source library, policy version and command-specific decisions | Independent legal certification or automatic publication of unreviewed law |
| Audited financial inputs, NOF, capacity and reconciliation | Creating artificial audited accounts or posting opening balances without evidence |
| Rule 14 calendar, reserve evidence and evaluated outcome | Moving real funds into investments; bank/teller setup and opening balances belong to Phase 2 |
| Central setup UI, approval workflow, readiness and regression checks | Full branch/staff, accounting, member/share, product and financial operations redesign (later phases) |

## 3. Users and responsibility
| Role | Responsibilities | Restrictions |
|---|---|---|
| Owner / administrator | Provision company, assign authorized setup users, view progress | No implicit legal or financial approval from administrator role |
| Maker | Create drafts, attach evidence, submit revisions and correct returned items | Cannot approve own request or change approved snapshot |
| Checker | Review exact submitted revision; approve, return or reject with notes | Cannot rewrite submitted data or bypass mandatory gates |
| Finance / CA | Provide and reconcile statement, NOF, ledger and reserve evidence | CA certification is external evidence, not a generic application role |
| CS / legal | Determine legal cohort, review sources, declaration and applicable exceptions | Simulation review is not professional sign-off |
| Auditor / viewer | Read authorized versions, decisions, sources and exports | Read-only and scope-limited; no cross-tenant documents |

Finance, CA, CS and legal labels indicate business responsibilities. Map them to existing grants; do not create new login privileges merely because a label exists. Bootstrap at least two independent authorized reviewers before approval. If missing, allow draft-only setup and show the Phase 2 dependency.

## 4. Integrated flow and dependency resolution
```mermaid
flowchart TD
    A["Provision tenant and reviewers"] --> B["01 Legal identity"]
    B --> C["02 Provisional applicability"]
    C --> D{"03 Financial inputs & NOF: acceptable?"}
    D -->|Return / unresolved| R["Show reason and corrective action"]
    R --> B
    D -->|Approved / supported| E["02 Final applicability and 04 reserve"]
    E --> F["Phase 1 readiness / Phase 2 handoff"]
```

Sections 02 and 03 are interdependent, not a strictly irreversible sequence. Start 02 with legal/cohort facts and a reviewed source bundle, then prepare 03 using the applicable formula; complete the financial links and final eligibility evaluation after 03 approval. Section 04 needs historical ledger and calendar evidence, which may depend on Phase 2. A missing prerequisite is a named dependency, not a reason to invent figures. The user can navigate between unlocked drafts without bypassing final gates.

## 5. Proposed setup UI and navigation
**Entry:** Company & Branches → Company Setup → Phase 1. Keep existing Compliance & Reports, Company Profile and governance routes as canonical workspaces; the setup hub is an orchestrator, not a second data store.

```text
Company Setup                                    [Sandbox / Production]
Company: <registered name>     Business date: <date>     Phase 1: 2/4
┌─────────────────────────────────────────────────────────────────┐
│ 01 Legal identity                 Reviewed        [View]        │
│ 02 Statutory applicability        Needs evidence  [Continue]    │
│ 03 Audited financial inputs       Awaiting review [Open task]   │
│ 04 Rule 14 reserve                Shortfall       [Resolve]     │
└─────────────────────────────────────────────────────────────────┘
Next action: Finance to reconcile reserve evidence
Phase 1 result: Action required     Production: NOT AUTHORIZED
```

Each card displays input approval status separately from evaluation result, missing facts, observed vs required, business date, effective version, assigned role and one next action. Show a direct route or a clear request-for-assistance message for users without permission. Preserve selected tenant, branch context, language, theme and return destination; company-wide figures must not change when branch selector changes. No raw hash, decision ID or API error as the primary user instruction. Technical evidence is available in a secondary details panel. Use existing purple/neutral design tokens, keyboard-accessible navigation, visible focus, text labels with status color, 320 px and desktop layouts, existing supported locales and INR/date formatting.

## 6. Shared workflow and state contract
Proposed semantic states must map to existing canonical enums and services. Do not add a competing workflow state machine.
| Dimension | States / behavior |
|---|---|
| Revision workflow | DRAFT → SUBMITTED → APPROVED; RETURNED → new editable revision → SUBMITTED; REJECTED terminal for that revision; approved history retained / superseded |
| Effectivity | Future, effective, expired, superseded; approval alone does not imply effective |
| Evidence | Missing, pending review, verified, invalid, expired, synthetic; document integrity separate from factual/professional review |
| Evaluation | Not evaluated, pass, fail, unresolved, not applicable with reason; approved input can coexist with fail |
| Operational readiness | Not started, action required, waiting on review, held, ready for next phase; deterministic projection, not manually set |
| Release authorization | Synthetic setup readiness, product readiness, actual statutory compliance and production authorization remain separate |

Actions: Save draft; Submit; Inspect; Return with reason; Reject with reason; Approve with review notes; Start revision; View history. Submitted versions are immutable; return creates editable successor preserving prior submitted payload. Approval rechecks authority, reviewer != maker, current version, dependencies, effective dates and payload integrity. If a prerequisite changes between review and execution, re-evaluate and return a typed hold. No auto-approval or hidden financial posting.

## 7. Shared backend requirements
- Reuse canonical company, regulatory, statutory input, approval, evidence and ledger services. Inventory actual Prisma schema, constraints and handlers before implementing migrations. The setup dashboard reads derived projections, never persists a competing `ready=true` flag.
- All records carry tenant and app scope; branch grants govern access but company-wide finance aggregates all entitled branches in the company. Enforce scope at every query, mutation and download, not just the browser.
- Store immutable revision payload, maker, assignee, independent reviewer, timestamps, effective dates, reason, evidence references and policy/calculation version. Preserve requester history on reassignment.
- Use canonical transactional locks, optimistic version checks, idempotency keys, uniqueness constraints and audit events. Repeated submission/approval and concurrent updates must have deterministic outcomes. No journal entries for company setup approvals.
- Evidence upload: existing encrypted storage, approved file types/size policy, malware scanning, server-computed SHA-256, access-controlled preview/download, no secrets or PII in logs, no fabricated digest. Bind evidence to purpose, entity and revision; SHA-256 alone is not a signature or certification.
- Readiness projection should return per-item `approvalStatus`, `evaluationStatus`, `effectiveAt`, `sourceRevision`, `observed`, `required`, `blockers[]`, `responsibleRole`, `nextAction`, `evaluatedAt`, `environment` and `dependencyIds[]` (proposed logical response fields; adapt to existing DTO). Recompute on business date, evidence, policy, financial or ledger revision; invalidate stale cache.
- Use canonical business date and exact decimal/paise for monetary amounts. Validate the applicable cohort, financial formula and statutory rate against reviewed sources. Do not use system wall clock for financial reference periods.
- Test server-side origination gates separately from the UI: a user cannot bypass failed prerequisites by calling an API. Allow only independently authorized servicing permitted by the applicable controls; do not block lawful repayment solely because origination is held.

## 8. Migration and rollout
1. Take verified backup of disposable synthetic database; identify tenant and build. Inventory existing profile, source bundles, statutory inputs, member, share and ledger references.
2. Add only needed schema/indices and migrate baseline-to-tip. Legacy incomplete evidence stays imported/unverified; do not rewrite approved data or assign guessed reviewer identities. Resolve duplicates through explicit correction, not destructive merges.
3. Preserve existing member, verified nominee, 15 shares and certificate where present; compare identifiers, balances, ledger fingerprints and audit counts before and after.
4. Deploy feature behind existing sandbox environment controls. Run unit, API, DB and browser acceptance; review readiness projections and negative tests. Rehearse rollback or forward fix without losing approved records.
5. Owner approves hosted sandbox release separately after parity and smoke evidence. Production execution remains disabled until all external and engineering gates are satisfied.

## 9. Synthetic UAT data and expected calculations
| Fixture | Value / expected behavior |
|---|---|
| Company | PH1 Training Nidhi (fictional); use a registered synthetic identifier in isolated tenant, not an actual CIN |
| Business date | 15 December 2026; reference month October 2026 under baseline ordinary reserve rule |
| NOF positive | ₹15 lakh equity + ₹30 lakh eligible free reserves − ₹0 losses − ₹0 intangibles = ₹45 lakh |
| NOF deduction | Same figures, ₹2 lakh losses and ₹1 lakh intangibles → ₹42 lakh |
| Illustrative ceiling | ₹45 lakh × 20 = ₹9 crore; current liability ₹50 lakh → ₹8.5 crore statutory headroom before tighter limits |
| Reserve pass scenario | Reference-date deposits ₹50 lakh; illustrative 10% → ₹5 lakh; verified eligible reserve ₹6 lakh → ₹1 lakh surplus |
| Reserve fail scenario | Same deposits; ₹3 lakh eligible → ₹2 lakh shortfall despite approved truthful input |
| Zero / missing | Complete ledger with zero outstanding differs from missing ledger; latter unresolved |
| Date / scope | Calendar fixture specifies last working day; test expired, future and wrong company records |

These examples reproduce/extend handbook fixtures for calculation tests, not real client financial facts. A seeded fixture must be coherent with canonical ledger and approved synthetic policy. Legal formula, thresholds, applicable amendments and exception scope require professional confirmation; do not hardcode examples as live law.

## 10. Acceptance approach and exit criteria
Use a fresh isolated migrated DB with two distinct authorized staff, a read-only user, a cross-tenant user and a servicing-only company. Capture actual build/branch, environment, business date, actor, input snapshot, expected and actual results, screenshot/API response and persisted/audit assertion for each criterion. Reject false positives: record existence, CI success, or a screenshot alone does not prove statutory compliance.

Mandatory integrated journey: provision → legal identity draft and independent review → source library and applicability → financial evidence and NOF → final policy evaluation → reserve reference and investment review → readiness; repeat with shortfall, stale inputs, unauthorized action, future policy and missing professional review. Confirm all four setup cards agree with canonical enforcement and later modules. Include reload, concurrent approval, repeat submission, file access, responsive and localized copy checks. Record defects with reproduction and evidence, rerun after fix.

Phase 1 exit: all applicable P0 acceptance checks passed on exact target build; no unresolved engineering blockers; dependency holds explicitly visible; approved identity/applicability/financial evidence linked; reserve evaluated correctly. For a fully ready synthetic fixture, all four applicable setup evaluations can pass. This is not authorization for later financial operations or production. Pending professional review, real company inputs, Phase 2–5 setup and hosted deployment remain separate gates.

## 11. Source basis and implementation decisions
Source chapters 01–04 from the previous handbook are included under `source_baseline/`. The source review baseline is `ed08103a`; this package does not claim the branch has been re-fetched or local database re-tested. The older source reports WP16/WP29 evidence and readiness defects; new acceptance criteria remain NOT RUN. Proposed centralized UI, state model and logical API contract are implementation recommendations. Legal references in the source chapters are orientation references only, not a newly verified current law inventory.

## 12. Documents and delivery order
- [01 PRD — Company registration & legal information](01_company_registration_PRD.md) · [User stories](01_company_registration_User_Stories.md)
- [02 PRD — Statutory applicability & regulatory policy](02_statutory_applicability_PRD.md) · [User stories](02_statutory_applicability_User_Stories.md)
- [03 PRD — Audited financial inputs & NOF](03_audited_financial_inputs_nof_PRD.md) · [User stories](03_audited_financial_inputs_nof_User_Stories.md)
- [04 PRD — Statutory reserve verification (Rule 14)](04_statutory_reserve_rule14_PRD.md) · [User stories](04_statutory_reserve_rule14_User_Stories.md)
- [Shared user stories](00_Shared_User_Stories.md) · [Acceptance register](Phase1_Acceptance_Register.csv) · [Implementation prompt](IMPLEMENTATION_PROMPT.md)
