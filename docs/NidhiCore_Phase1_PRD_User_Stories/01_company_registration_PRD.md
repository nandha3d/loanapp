# 01. Company registration & legal information — PRD

**NidhiCore Finance | Phase 1 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755`  
**Status:** Proposed requirements, not freshly executed.

## 1. Business objective and current gap
Establish one verified legal identity per tenant, without equating incorporation or saving a profile with authority to accept deposits or lend.

**Existing baseline:** Existing basic profile and governance UI; legal evidence and guided onboarding need completion.

**Prerequisites and dependencies:** Tenant provisioned with authorized management account. Initial independent reviewer assignment is a bootstrap dependency from Phase 2; do not bypass it if staff are not yet configured.

**Navigation:** Company & Branches → Company Profile; Governance → Operating status. Proposed: Company & Branches → Company Setup → Legal identity.

## 2. Target screens and interaction design
| Screen ID | Screen | Behavior and layout |
|---|---|---|
| P1-S01 | Company Setup overview | Show legal identity, last approved revision, missing evidence, pending reviewer and next action. One primary action: Start / Continue legal setup. |
| P1-S02 | Legal identity wizard | Four steps: registration, office and contacts, directors and documents, review. Save draft and resume; field-level errors and document preview. |
| P1-S03 | Identity review & governance | Read-only submitted revision, previous vs proposed diff, evidence checklist, notes, approve/return/reject; separate operating-status action with reason and effective date. |

Use a persistent case header with company, version, review status and business date. Provide a visible next-action panel, role-aware buttons, inline validation, saved-draft confirmation, status history, evidence preview, responsive layout and a return path. The existing approval/evidence record is authoritative; do not re-enter submitted values in the Checker screen.

## 3. Field and validation requirements
| Field | Type / validation / purpose | Owner |
|---|---|---|
| Registered legal name | Text, required; match incorporation certificate; preserve exact display name | Maker / CS |
| CIN / registration number | Required for submitted identity; normalize for uniqueness; verify format for selected identifier type | Maker / CS |
| Incorporation date | Date; cannot be future; separate from commencement date | Maker |
| Registered office | Address, state, district, PIN; validate required components; retain history | Maker |
| Fiscal year / timezone | Fiscal year start and IANA timezone; changes require impact review | Admin |
| Support contact | Email and phone, validated; not a personal identifier for login | Admin |
| Directors / authorized signatories | References, roles, appointment evidence and effective dates; restricted access | CS |
| Legal documents | Incorporation certificate, MoA/AoA, registered office and authority evidence; declaration evidence may be linked to section 02 | Maker |
| Operating status | Separate from identity: planned, eligible for activation, active or servicing-only; map to existing enum | Checker |

## 4. Workflow and flowchart
```mermaid
flowchart TD
    A["Capture company identity"] --> B["Validate fields and evidence"]
    B --> C["Submit exact revision"]
    C --> D{"Independent identity review: acceptable?"}
    D -->|Return / unresolved| R["Show reason and corrective action"]
    R --> B
    D -->|Approved / supported| E["Retain verified identity"]
    E --> F["Continue to applicability; activation separate"]
```

## 5. Step-by-step operator workflow
| Step | Role | Action | Expected result |
|---|---|---|---|
| 1 | Admin | Open Company & Branches → Company Profile or proposed Company Setup entry. Confirm tenant and environment. | Correct legal entity selected; no unrelated tenant shown. |
| 2 | Maker | Enter registration fields, office, contact and fiscal details; link incorporation certificate and constitutional documents. Save draft. | Revision persists; missing fields explicitly listed. |
| 3 | Maker / CS | Compare registered details against source documents; add director/authority evidence and submit. | Immutable submitted snapshot and review task created. |
| 4 | Checker | Open identity review, inspect evidence and differences, approve or return with reason. | Approved identity or returned case; reviewer recorded separately. |
| 5 | Maker / Checker | In Governance request operating-status change only after sections 02–04 and applicable later gates allow it; independently review. | Legal identity approval alone never activates business. |
| 6 | Admin | Reload company setup and continue to statutory applicability. | Approved identity referenced by section 02; incomplete items remain visible. |

## 6. Business rules and exceptions
- **P1-01-BR01:** Registration uniqueness must be enforced by canonical backend and database within the deployment’s existing uniqueness boundary; case/whitespace normalization cannot create a second legal entity.
- **P1-01-BR02:** Legal profile changes after approval create revisions; do not mutate the old CIN, address or approval audit trail in place. Correcting an erroneous identifier requires authorized documented process.
- **P1-01-BR03:** An authorized support-contact edit must not accidentally reset legal operating status. Legal-field changes trigger downstream applicability impact assessment.
- **P1-01-BR04:** No branch-level user may edit another company. Only explicitly granted management access exposes legal records.
- **P1-01-BR05:** A company may be registered yet unauthorized to originate; servicing-only permissions are evaluated separately from new business.
- **P1-01-BR06:** No fake document or affirmative flag is accepted as proof of authorization; sandbox fixtures must be synthetic and isolated.

## 7. Backend, integration and data contract
- **P1-01-BE01:** Reuse `CustomerCompanyClient`, `CustomerOrgGovernanceTab`, `/api/nidhi/customer/company`, `orgLifecycle` and existing legal-profile revision mechanisms. Inventory actual models before adding columns.
- **P1-01-BE02:** Proposed identity revision aggregate: tenant/app scope, immutable entity ID, normalized registration identifier, revision, proposed fields, evidence links, effective date, status, maker/checker, reason, version and timestamps.
- **P1-01-BE03:** Map `updateCompanyProfile` and `proposeOperatingStatus` to existing command handlers; extend legal identity propose/review using canonical workflow if not already exposed. Do not create a second company master.
- **P1-01-BE04:** At approval lock entity and revision, enforce uniqueness and reviewer independence, store audit event and outbox/readiness invalidation atomically. No financial journal entry for a profile change.
- **P1-01-BE05:** Backfill existing profile as imported/unverified where evidence missing; preserve identity and old approvals; do not silently certify legacy records.


Use the shared state, security, data migration and error-handling requirements in [master PRD](00_Phase1_Master_PRD.md). Proposed logical error responses include the relevant missing field/evidence, state conflict, actor permission, source revision and corrective action. Never expose raw server traces or allow client-calculated readiness to authorize writes.

## 8. User stories and acceptance coverage
| Story | User | Capability | Priority |
|---|---|---|---|
| P1-01-US01 | Company administrator | start or resume a legal setup case | P0 |
| P1-01-US02 | Maker | capture validated incorporation details | P0 |
| P1-01-US03 | Maker | manage office and support information | P0 |
| P1-01-US04 | Company secretary | record directors and legal authority documents | P0 |
| P1-01-US05 | Checker | review a legal identity independently | P0 |
| P1-01-US06 | Maker | correct a returned or existing approved profile | P0 |
| P1-01-US07 | Authorized governance officer | request operating status separately | P0 |
| P1-01-US08 | Auditor | inspect identity history and tenant scope | P0 |

See [01 user stories](01_company_registration_User_Stories.md) for detailed positive and negative acceptance criteria. Each is unexecuted. Carry over original handbook checks 01-01, 01-02, 01-03 as explicit verification crosswalks, not newly passed tests.

## 9. Exit gate and handoff
Complete all applicable story criteria for this section and record actual results. The independent reviewer must be identifiable, the effective revision and its evidence accessible, and all unresolved facts shown as blockers. The next section receives canonical record references, not duplicate manual inputs. A valid truthful review may still produce a failed statutory evaluation; do not call that ready. No sandbox approval authorizes actual deposits, lending or production.

## 10. Source references
- [app/nidhi/app/company/CustomerCompanyClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerCompanyClient.tsx)
- [app/nidhi/app/company/CustomerOrgGovernanceTab.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerOrgGovernanceTab.tsx)
- [docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.

Source chapter: [original handbook](source_baseline/01_company_registration_and_legal_information.md). No new regulatory research or live test execution is asserted.
