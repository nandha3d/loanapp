# 04. Statutory reserve verification (Rule 14) — PRD

**NidhiCore Finance | Phase 1 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed requirements, not freshly executed.

## 1. Business objective and current gap
Determine the applicable reserve reference date, reconcile company-wide outstanding deposits and eligible unencumbered investments, and surface actual compliance rather than approval-record existence.

**Existing baseline:** Compliance snapshot exists. Prior review confirmed readiness could mark ACTIVE on approved input existence without testing reserve sufficiency.

**Prerequisites and dependencies:** 02 applicable reviewed reserve rule, 03 financial snapshot, approved working-day calendar and company-wide deposit ledger history. Bank investment evidence may depend on Phase 2 configuration.

**Navigation:** Compliance & Reports → Statutory Inputs (NOF, Rule 14 & NPA) → Rule 14 & Compliance Snapshot. Proposed direct Reserve verification action in Company Setup.

## 2. Target screens and interaction design
| Screen ID | Screen | Behavior and layout |
|---|---|---|
| P1-S11 | Reserve reference date and ledger | Show as-of date, calendar version, derived reference date, outstanding deposits by category/branch and reconciliation status. |
| P1-S12 | Eligible investment schedule | Add or link investment evidence; ownership, encumbrance and validity; show included/excluded amounts and reason. |
| P1-S13 | Reserve review & compliance result | Checker sees exact ledger snapshot, investment schedule and required/eligible values; approve evidence separately from pass/shortfall. |
| P1-S14 | Phase 1 readiness dashboard | Separate identity, applicability, NOF and reserve cards; direct next action, owner, reason, as-of date and sandbox/production distinction. |

Use a persistent case header with company, version, review status and business date. Provide a visible next-action panel, role-aware buttons, inline validation, saved-draft confirmation, status history, evidence preview, responsive layout and a return path. The existing approval/evidence record is authoritative; do not re-enter submitted values in the Checker screen.

## 3. Field and validation requirements
| Field | Type / validation / purpose | Owner |
|---|---|---|
| Evaluation business date | From canonical business clock; historical as-of read supported | System |
| Reference month / last working day | Derived from approved applicable calendar, with version and rationale; not manual default | System |
| Outstanding deposits on reference date | Company-wide as-of ledger projection with included/excluded categories and reconciliation | Finance / system |
| Reserve rate | Read-only applicable rule rate; baseline ordinary example 10% | System |
| Investment reference | Bank/post office instrument reference, institution, company ownership and evidence | Finance |
| Eligible amount | Exact INR amount from eligible investment, verified valuation/date and no-encumbrance evidence | Finance |
| Encumbrance / validity | Pledged/encumbered/expired/unknown status and period; unresolved excluded from passing result | Finance / Checker |
| Exception approval | Applicable statutory exception reference, scope and dates; no generic override | Legal reviewer |
| Required / eligible / shortfall | Read-only calculation, clear compliance result and corrective action | System |

## 4. Workflow and flowchart
```mermaid
flowchart TD
    A["Resolve calendar and reference date"] --> B["Reconcile deposit ledger and eligible investments"]
    B --> C["Submit reserve evidence"]
    C --> D{"Independent evidence review: acceptable?"}
    D -->|Return / unresolved| R["Show reason and corrective action"]
    R --> B
    D -->|Approved / supported| E["Calculate actual reserve outcome"]
    E --> F["Update readiness: pass / shortfall / unresolved"]
```

## 5. Step-by-step operator workflow
| Step | Role | Action | Expected result |
|---|---|---|---|
| 1 | Finance | Choose business date; confirm applicable calendar. For 15 December 2026, reference month is October 2026 under baseline ordinary rule. | System derives actual last working day from approved calendar, not assumed 31 October. |
| 2 | System / Finance | Load company-wide outstanding deposits on reference date and reconcile against ledger. | Exact as-of total, scope and source fingerprint available. |
| 3 | Finance | Link eligible company-owned investment evidence; record validity and encumbrance. | Eligible total computed; ineligible/unknown investments excluded with reason. |
| 4 | Maker | Propose statutory reserve evidence within canonical statutory input workflow. | Pending review with reference date and exact underlying facts. |
| 5 | Checker | Inspect calendar, source ledger, investments and supporting evidence; approve supported input or return. | Evidence approval stored; calculation may still show shortfall. |
| 6 | System | Calculate applicable required reserve, eligible total and difference; load compliance snapshot. | Compliant, shortfall or unresolved status with explicit reason. |
| 7 | Finance | Resolve shortfall or missing evidence using lawful corrective actions; submit new dated revision and re-evaluate. | New approval/evaluation; historical shortfall remains visible. |

## 6. Business rules and exceptions
- **P1-04-BR01:** Use applicable reviewed reference-date rule. Baseline ordinary rule: last working day of second preceding month; approved calendar determines working day. Missing calendar is unresolved, never substitute today.
- **P1-04-BR02:** Reserve is distinct from cash on hand, ordinary bank balance and deposit capacity; only qualifying company-owned unencumbered investments count under applicable rule.
- **P1-04-BR03:** Illustration: outstanding ₹50 lakh × 10% = ₹5 lakh required. ₹6 lakh eligible gives ₹1 lakh excess; ₹3 lakh gives ₹2 lakh shortfall.
- **P1-04-BR04:** A zero deposit balance is acceptable only when supported by complete as-of ledger evidence, not missing data.
- **P1-04-BR05:** Exclude duplicate investment references, pledged amounts and unsupported or stale evidence. Exception handling must be bounded by reviewed statutory permission, not operator override.
- **P1-04-BR06:** Approved statutory input does not imply compliant reserve. Readiness evaluates date, source, validity, sufficiency and scope; affected origination must respect canonical execution gates and preserve lawful servicing.

## 7. Backend, integration and data contract
- **P1-04-BE01:** Reuse statutory inputs, compliance snapshot and WP29 clause evaluator. Extend reserve evidence schedule using existing investment/bank evidence records where suitable; do not create duplicate banking balances.
- **P1-04-BE02:** Implement deterministic calendar reference-date resolver using approved calendar version. Persist ledger as-of snapshot/reference and investment evidence links with amounts and eligibility reasons.
- **P1-04-BE03:** Replace `statutoryInput ? ACTIVE : NEEDS_RECONCILIATION` readiness condition in `policyRevisions.ts` with actual evaluated rule result. Return observed, required, shortfall, status, source revision, next action and evaluation date.
- **P1-04-BE04:** Separate input approval from outcome: independent checker may attest truthful shortfall; it remains blocked or review-required. Evaluate on business date change, evidence revision, ledger correction and policy change; recheck affected actions server-side.
- **P1-04-BE05:** Use exact decimal/paise, applicable reviewed rounding, no double-counting across branches; maintain immutable prior evaluations and audit.


Use the shared state, security, data migration and error-handling requirements in [master PRD](00_Phase1_Master_PRD.md). Proposed logical error responses include the relevant missing field/evidence, state conflict, actor permission, source revision and corrective action. Never expose raw server traces or allow client-calculated readiness to authorize writes.

## 8. User stories and acceptance coverage
| Story | User | Capability | Priority |
|---|---|---|---|
| P1-04-US01 | Finance officer | derive the reference date | P0 |
| P1-04-US02 | Finance officer | reconcile outstanding deposits company-wide | P0 |
| P1-04-US03 | Finance officer | identify eligible unencumbered investments | P0 |
| P1-04-US04 | Checker | review exact reserve evidence | P0 |
| P1-04-US05 | Compliance officer | calculate required reserve and surplus | P0 |
| P1-04-US06 | Finance officer | correct missing or insufficient reserve evidence | P0 |
| P1-04-US07 | Compliance officer | re-evaluate across dates and policy revisions | P0 |
| P1-04-US08 | Operator | see reserve readiness in setup and execution | P0 |

See [04 user stories](04_statutory_reserve_rule14_User_Stories.md) for detailed positive and negative acceptance criteria. Each is unexecuted. Carry over original handbook checks 04-01, 04-02, 04-03 as explicit verification crosswalks, not newly passed tests.

## 9. Exit gate and handoff
Complete all applicable story criteria for this section and record actual results. The independent reviewer must be identifiable, the effective revision and its evidence accessible, and all unresolved facts shown as blockers. The next section receives canonical record references, not duplicate manual inputs. A valid truthful review may still produce a failed statutory evaluation; do not call that ready. No sandbox approval authorizes actual deposits, lending or production.

## 10. Source references
- [lib/nidhi/deposits/policyRevisions.ts#L861-L873](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L861-L873)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx#L708-L760](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx#L708-L760)
- [docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP29_COMPLETION_REPORT.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.

Source chapter: [original handbook](source_baseline/04_statutory_reserve_verification_rule_14.md). No new regulatory research or live test execution is asserted.
