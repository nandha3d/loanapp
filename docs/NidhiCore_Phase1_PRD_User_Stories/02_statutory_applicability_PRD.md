# 02. Statutory applicability & regulatory policy — PRD

**NidhiCore Finance | Phase 1 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed requirements, not freshly executed.

## 1. Business objective and current gap
Determine which legally reviewed rules apply to the company and business date, and make transaction decisions explainable. Internal N01–N13 identifiers are compatibility groups, not statutory rule numbers.

**Existing baseline:** WP29 regulatory library and applicability UI exist. Prior review identified hardcoded affirmative flags, incomplete financial fields and placeholder evidence risks.

**Prerequisites and dependencies:** 01 approved identity; legal instruments and cohort evidence. Financial inputs from 03 can be pending during initial applicability drafting; final operational eligibility depends on approved 03 and 04.

**Navigation:** Compliance & Reports → Regulatory Library → Company Applicability → Policy review / Policy comparison / Policy evidence review. Proposed setup links directly into these screens.

## 2. Target screens and interaction design
| Screen ID | Screen | Behavior and layout |
|---|---|---|
| P1-S04 | Regulatory Library | Search by instrument, clause and effective period; View archived source / Open official source; source status and checksum, no fabricated URL. |
| P1-S05 | Company Applicability wizard | Identity and cohort, declaration and evidence, legal conditions, financial links and review; unknowns block only affected gates. |
| P1-S06 | Policy version and comparison | List current/future/expired versions, source citations, comparison to previous and command applicability; create proposed revision. |
| P1-S07 | Independent statutory review | Immutable submitted evidence, missing clauses, professional-review indicator, approve/return/reject; inspect per-command trace with source and observed/required facts. |

Use a persistent case header with company, version, review status and business date. Provide a visible next-action panel, role-aware buttons, inline validation, saved-draft confirmation, status history, evidence preview, responsive layout and a return path. The existing approval/evidence record is authoritative; do not re-enter submitted values in the Checker screen.

## 3. Field and validation requirements
| Field | Type / validation / purpose | Owner |
|---|---|---|
| Legal entity reference | Read-only approved entity ID from 01; human-readable legal name | System |
| Incorporation cohort | Derived from date and reviewed applicable instruments, with explanation | System / CS |
| Declaration / NDH-4 / Gazette | Status, reference, dates, proof and applicability; unknown distinct from no | Maker / CS |
| Commencement / fit-and-proper / profit criteria | Evidence-backed yes/no/unknown/not applicable where relevant; no preselected true | CS |
| Regulatory source | Instrument identifier, notification, clause, effective dates, official locator, archived bytes and checksum | Legal reviewer |
| External interest ceiling | Value, unit, effective period and authoritative source; missing/stale blocks affected checks | Finance / legal |
| Policy version | Code, applicable entity/cohort, source bundle, effective window, review notes | Maker |
| Clause mapping | Actual legal citation and version, applicability predicate, outcome and evidence requirement | Legal reviewer |
| Professional review | Review status, reviewer reference, signed evidence and scope; simulation distinct from external sign-off | CA/CS/legal |

## 4. Workflow and flowchart
```mermaid
flowchart TD
    A["Inspect regulatory sources"] --> B["Derive cohort and conditions"]
    B --> C["Submit applicability and policy revisions"]
    C --> D{"Independent legal / policy review: acceptable?"}
    D -->|Return / unresolved| R["Show reason and corrective action"]
    R --> B
    D -->|Approved / supported| E["Select effective approved policy"]
    E --> F["Reconcile pending financial dependencies"]
```

## 5. Step-by-step operator workflow
| Step | Role | Action | Expected result |
|---|---|---|---|
| 1 | CS / legal | Open Regulatory Library. Review applicable instruments, clause references, effective periods and archived source integrity. | Verified sources available; invalid or discovery-only URLs not authoritative. |
| 2 | Maker | Open Company Applicability and link approved company identity. Enter actual declaration, Gazette and conditional legal evidence; leave unknown fields unresolved. | Draft identifies provisional cohort and missing inputs. |
| 3 | Maker | Link dated financial profile and external rate source; submit applicability for independent review. | Pending immutable revision; incomplete financial dependency visible. |
| 4 | Checker / legal | Inspect actual evidence and applicability rationale; approve supported revision or return. Record external review separately. | Approved configuration is not legal authorization by itself. |
| 5 | Maker | In Policy review propose version tied to source bundle and effective dates. Inspect comparison and action-specific clause mapping. | No overlap or unsupported mandatory clause activation. |
| 6 | Checker | Approve policy revision with notes/evidence; inspect current versus future versions and recorded decisions. | Effective version selected as of business date, future approval not current. |
| 7 | Operator | Run a synthetic member/deposit action preview; inspect outcome and reason trace. | Applicable checks evaluated; irrelevant checks N/A with rationale; unresolved mandatory checks block. |

## 6. Business rules and exceptions
- **P1-02-BR01:** Legal hierarchy is statutory clause → company policy → product; company configuration can tighten but not relax applicable statutory bounds.
- **P1-02-BR02:** Source documents must retain authoritative citation and archived content; a hash verifies integrity, not truth or signature. Broken external URL can coexist with verified archive and locator; missing authority is unresolved.
- **P1-02-BR03:** Do not treat a policy called 2014 or 2022 as automatically current: resolve amendments, applicability and effective dates from reviewed clause bundle.
- **P1-02-BR04:** At most one effective approved policy for a scope/date; future and expired versions are not active. Historical decisions retain exact version and facts.
- **P1-02-BR05:** Different commands have different applicable clauses; no universal all-pass or manual override of mandatory failed rules. Unknown is not pass.
- **P1-02-BR06:** Sandbox simulation review cannot become professional approval, and no real authorization may be inferred from synthetic source or declaration.

## 7. Backend, integration and data contract
- **P1-02-BE01:** Reuse WP29 source library, clause catalogue, `NidhiRegulatorySourceArtifact`, `NidhiStatutoryClauseRevision`, `NidhiRegulatoryBundle`, `NidhiCompanyApplicabilityProfile`, `NidhiComplianceEvaluationSnapshot`, policy evidence and existing workflow engine.
- **P1-02-BE02:** Extend `CompanyApplicabilityPanel` to accept evidence-backed conditional flags and reference canonical financial snapshot; remove hardcoded production-capable affirmative flags and dummy hashes.
- **P1-02-BE03:** Use `proposeApplicabilityProfile` / `approveApplicabilityProfile` and policy version commands through existing regulatory/compliance APIs; add validation rather than parallel endpoint.
- **P1-02-BE04:** Resolve source bundle and applicability by tenant, entity and business date; evaluate at submit/review/execute; snapshot command, subject, inputs, applicable clauses, outcomes, evidence and rule version.
- **P1-02-BE05:** Block stale payloads and unauthorized publication with transaction locks, version checks and independent reviewer verification. Retain historical source and provenance annotations.
- **P1-02-BE06:** Any legal update invalidates current readiness projection and re-evaluates new origination; existing approved contracts and prior decisions remain unchanged.


Use the shared state, security, data migration and error-handling requirements in [master PRD](00_Phase1_Master_PRD.md). Proposed logical error responses include the relevant missing field/evidence, state conflict, actor permission, source revision and corrective action. Never expose raw server traces or allow client-calculated readiness to authorize writes.

## 8. User stories and acceptance coverage
| Story | User | Capability | Priority |
|---|---|---|---|
| P1-02-US01 | Legal reviewer | inspect official and archived sources | P0 |
| P1-02-US02 | Maker | derive applicability from company identity | P0 |
| P1-02-US03 | Company secretary | record evidence for legal condition flags | P0 |
| P1-02-US04 | Finance reviewer | record the external rate source | P0 |
| P1-02-US05 | Maker | propose a versioned company policy | P0 |
| P1-02-US06 | Independent Checker | review applicability and policy | P0 |
| P1-02-US07 | Compliance officer | inspect command-specific decisions | P0 |
| P1-02-US08 | Legal reviewer | manage future and expired versions | P0 |
| P1-02-US09 | Release owner | separate synthetic from professional review | P0 |

See [02 user stories](02_statutory_applicability_User_Stories.md) for detailed positive and negative acceptance criteria. Each is unexecuted. Carry over original handbook checks 02-01, 02-02, 02-03 as explicit verification crosswalks, not newly passed tests.

## 9. Exit gate and handoff
Complete all applicable story criteria for this section and record actual results. The independent reviewer must be identifiable, the effective revision and its evidence accessible, and all unresolved facts shown as blockers. The next section receives canonical record references, not duplicate manual inputs. A valid truthful review may still produce a failed statutory evaluation; do not call that ready. No sandbox approval authorizes actual deposits, lending or production.

## 10. Source references
- [components/nidhi/regulatory/CompanyApplicabilityPanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/components/nidhi/regulatory/CompanyApplicabilityPanel.tsx)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx)
- [docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.

Source chapter: [original handbook](source_baseline/02_statutory_applicability_and_regulatory_policy.md). No new regulatory research or live test execution is asserted.
