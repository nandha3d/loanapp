# 03. Audited financial inputs & NOF — PRD

**NidhiCore Finance | Phase 1 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed requirements, not freshly executed.

## 1. Business objective and current gap
Provide one independently reviewed dated financial snapshot that reconciles company-wide audited equity, eligible reserves, deductions, NOF and deposit capacity without duplicating ledger facts.

**Existing baseline:** Statutory input form and NOF calculation exist; missing loss/intangible controls, inconsistent figures and effective-date readiness require correction.

**Prerequisites and dependencies:** 01 legal identity; 02 applicable formula and multiplier; finance evidence and ledger/opening balance data from Phase 2 where available. A newly incorporated entity without audited history remains explicitly unresolved unless a professionally reviewed permitted alternative exists.

**Navigation:** Compliance & Reports → Company Applicability and Statutory Inputs (NOF, Rule 14 & NPA). Proposed setup provides direct Financial inputs action and reconciliation view.

## 2. Target screens and interaction design
| Screen ID | Screen | Behavior and layout |
|---|---|---|
| P1-S08 | Financial inputs wizard | Statement period, capital/reserves, deductions, liability and NPA, evidence; side panel computes NOF and identifies missing values. |
| P1-S09 | Financial reconciliation | Compare profile, audited inputs and canonical ledger as-of dates; display difference, source, exclusions and reconciliation reason. |
| P1-S10 | Independent financial review | Read-only input and derived amounts, evidence preview, mismatch reasons, effective dates and approve/return/reject. |

Use a persistent case header with company, version, review status and business date. Provide a visible next-action panel, role-aware buttons, inline validation, saved-draft confirmation, status history, evidence preview, responsive layout and a return path. The existing approval/evidence record is authoritative; do not re-enter submitted values in the Checker screen.

## 3. Field and validation requirements
| Field | Type / validation / purpose | Owner |
|---|---|---|
| Financial statement date / period | Date and covered period, with effective from/to separately; no fabricated audit date | Finance |
| Paid-up equity share capital | INR, exact paise, nonnegative; company-wide audited amount | Finance |
| Eligible free reserves | INR, eligible amount with classification/reconciliation | Finance |
| Accumulated losses | INR, nonnegative deduction; mandatory explicit value or unknown | Finance |
| Intangible assets | INR, nonnegative deduction; separate from other exclusions | Finance |
| Excluded capital / other adjustments | Separate source-backed items; no double subtraction; approved formula determines eligibility | Finance |
| Audited deposits and current liability | Different as-of dates clearly labeled; company-wide ledger and reconciliation evidence | Finance / system |
| Gross NPA and provision | INR and source date; unresolved rather than arbitrary zero | Finance |
| CA/CS document / reviewer | Signed statement or approved alternative; reviewer identity, date, scope and secure evidence | Maker |
| Computed NOF / cap / headroom | Read-only server calculation; applicable multiplier and internal cap distinguished | System |

## 4. Workflow and flowchart
```mermaid
flowchart TD
    A["Collect audited evidence"] --> B["Calculate and reconcile NOF"]
    B --> C["Submit financial revision"]
    C --> D{"Independent financial review: acceptable?"}
    D -->|Return / unresolved| R["Show reason and corrective action"]
    R --> B
    D -->|Approved / supported| E["Retain approved financial snapshot"]
    E --> F["Evaluate cap / minimums; hand off to reserve"]
```

## 5. Step-by-step operator workflow
| Step | Role | Action | Expected result |
|---|---|---|---|
| 1 | Finance | Collect audited statements and signed working papers; identify eligible components and exclusions with professional reviewer. | Source and date recorded; no invented new-company audited history. |
| 2 | Maker | Open Financial Inputs; enter equity, reserves, losses, intangibles, statement dates, deposits and NPA. | Calculated values shown before submit; unknown inputs remain unresolved. |
| 3 | System / Finance | Reconcile profile values and company-wide deposit ledger at corresponding dates; show any differences. | NOF calculation and liability reconciliation trace saved. |
| 4 | Maker | Link signed supporting evidence and CA reviewer; propose statutory inputs. | Pending immutable version and review request. |
| 5 | Checker | Compare source and computed NOF, dates and scope; approve if justified or return. | Approved evidence is distinct from passing minimum/cap checks. |
| 6 | Operator | Refresh Company Applicability and compliance snapshot; inspect statutory cap and remaining capacity. | Current valid financial revision used by section 02 and later deposit limits; stale/mismatch holds visible. |

## 6. Business rules and exceptions
- **P1-03-BR01:** Use reviewed statutory formula and scope. Baseline handbook illustration: NOF = eligible paid-up equity + free reserves − accumulated losses − intangible assets. Excluded components must not be counted twice.
- **P1-03-BR02:** Use integer paise or canonical decimal; negative NOF is a real result and cannot be clamped to pass. Show zero or negative capacity as a blocker for relevant origination.
- **P1-03-BR03:** For ordinary illustrative 20× multiplier, ₹45 lakh NOF gives ₹9 crore ceiling. Applicable multiplier and thresholds must come from approved regulatory version, not editable arbitrary input.
- **P1-03-BR04:** Remaining capacity depends on current canonical company-wide liability and approved tighter limits when configured. Show audited liability and current liability separately; neither is branch-local.
- **P1-03-BR05:** Missing, stale, mismatched, future or unsigned financial evidence does not pass. Approved input and compliant result are distinct.
- **P1-03-BR06:** For a newly incorporated company, permit draft setup and clearly explain missing audited history; any alternative evidence requires professional review and explicit applicable authorization.

## 7. Backend, integration and data contract
- **P1-03-BE01:** Reuse existing statutory input records, profile financial fields, `policyRevisions.ts` NOF calculation and compliance snapshot. Define one canonical financial revision reference and reconcile legacy copies; no separate competing financial truth.
- **P1-03-BE02:** Extend fields for deductions, source periods, signed evidence and calculation version; return derived NOF, statutory ceiling, liability/headroom with source IDs and evaluated as-of date.
- **P1-03-BE03:** Reuse `proposeStatutoryInput` and `approveStatutoryInput`; validate submitted NOF against server result, require independent approval and exact evidence binding.
- **P1-03-BE04:** As-of query selects approved effective revision; ambiguous overlap/stale source produces typed blocker. Current ledger liability uses approved definition and scope; recheck capacity under transaction lock when later accepting deposits.
- **P1-03-BE05:** Preserve approved history, attach migration annotations to legacy incomplete records; never backfill missing values as zero without evidence. No ledger journal from approval itself.


Use the shared state, security, data migration and error-handling requirements in [master PRD](00_Phase1_Master_PRD.md). Proposed logical error responses include the relevant missing field/evidence, state conflict, actor permission, source revision and corrective action. Never expose raw server traces or allow client-calculated readiness to authorize writes.

## 8. User stories and acceptance coverage
| Story | User | Capability | Priority |
|---|---|---|---|
| P1-03-US01 | Finance officer | capture audited statement period and evidence | P0 |
| P1-03-US02 | Maker | record all NOF components | P0 |
| P1-03-US03 | Finance officer | reconcile NOF between profile and statutory inputs | P0 |
| P1-03-US04 | Finance officer | calculate company-wide deposit capacity | P0 |
| P1-03-US05 | Finance officer | record NPA and provision inputs | P0 |
| P1-03-US06 | Checker | approve exact financial revision | P0 |
| P1-03-US07 | Compliance officer | select valid financial revision as of a date | P0 |
| P1-03-US08 | New-company administrator | record unavailable audited history | P0 |

See [03 user stories](03_audited_financial_inputs_nof_User_Stories.md) for detailed positive and negative acceptance criteria. Each is unexecuted. Carry over original handbook checks 03-01, 03-02, 03-03 as explicit verification crosswalks, not newly passed tests.

## 9. Exit gate and handoff
Complete all applicable story criteria for this section and record actual results. The independent reviewer must be identifiable, the effective revision and its evidence accessible, and all unresolved facts shown as blockers. The next section receives canonical record references, not duplicate manual inputs. A valid truthful review may still produce a failed statutory evaluation; do not call that ready. No sandbox approval authorizes actual deposits, lending or production.

## 10. Source references
- [lib/nidhi/deposits/policyRevisions.ts#L683-L758](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/lib/nidhi/deposits/policyRevisions.ts#L683-L758)
- [app/nidhi/app/compliance/CustomerComplianceClient.tsx#L1056-L1208](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/compliance/CustomerComplianceClient.tsx#L1056-L1208)
- [components/nidhi/regulatory/CompanyApplicabilityPanel.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/components/nidhi/regulatory/CompanyApplicabilityPanel.tsx)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.

Source chapter: [original handbook](source_baseline/03_audited_financial_inputs_and_nof.md). No new regulatory research or live test execution is asserted.
