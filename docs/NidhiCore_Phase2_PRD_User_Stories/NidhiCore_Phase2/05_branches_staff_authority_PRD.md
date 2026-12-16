# 05. Branches & staff authority — PRD

**Phase 2 | P0 | 15 December 2026**  
**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` · Proposed requirements; not freshly tested.

## 1. Objective and baseline
Create a governed organization structure, not an unrestricted branch-creation form. Each location must have a clear legal/operational status and an authorized staff roster. Each action must respect its effective grant and financial limits. The original handbook records Head Office present, WP16 reported organization/approval tests and WP25 handover/session work; prior overwritten attribution requires original evidence. Do not assume all branch limits or local role assignments have passed. See [original chapter](source_baseline/05_branches_and_staff_authority.md).

**Existing navigation:** Company & Branches → Branches / Governance; Staff & Authority → Staff Directory / Authority Grants / Audit History; Approvals & Exceptions. **Proposed entry:** Company Setup → Branches & Staff Authority.

**Dependencies:** Phase 1 verified legal entity and registered office; regulatory applicability source and current evaluation; audited history, filing and permission evidence as applicable; distinct named setup actors. For a newly incorporated company, allow planning but do not authorize extra branches solely because the client intends multi-branch operations.

## 2. Screen-level UI/UX
| Screen | Layout and data | Actions and permissions |
|---|---|---|
| P2-S03 — Branch register | Top metrics: registered office, active branches, planned, held, servicing-only, closed. Search by code, name, district, state, status; columns code, location, type, legal evaluation, effective date, operational readiness, owner. Detail displays evidence, staff and obligations. | Maker: Plan branch; Checker: inspect pending activation; view history; branch-specific setup link. No delete for referenced branch. |
| P2-S04 — Branch eligibility wizard | Steps: location/type, applicable rule and history, permission/filing evidence, review. Side panel shows registered office state/district, branch count, exact rule version and evaluation. Autosave per step. | Maker/CS enters evidence once; preview legal evaluation; submit exact revision. Checker cannot edit fields. Show missing profit history, missing filings, location or permission reason. |
| P2-S05 — Branch lifecycle & limits | Branch summary, approval timeline, current/proposed limit grid and current utilization. Closure tab has obligations, servicing plan, notices and evidence. | Maker: propose limits, activation, relocation, servicing-only/closure; Checker: approve/return/reject; view effective history. Activation and legal closure actions independently authorized. |
| P2-S06 — Staff directory & invitation | Staff name, app role, effective authority summary, assigned branches, status and last activity; invitation drawer with contact, expiry and branch/role selection. | Staff admin invites, requests edits/suspension; no visible credentials, no arbitrary password assignment. Viewer sees masked summary. |
| P2-S07 — Authority grants, review & handover | Staff detail includes action matrix by branch, effective dates, maker/checker/executor scope, amount limits, reviewer, reason; pending tasks and assignee history; permission preview. | Authorized admin proposes grant/revoke/reassign; Checker reviews high-risk grants; emergency suspension enforced immediately with audit; authorized reactivation separately reviewed. |

Common UX: one header, breadcrumbs, environment and business date, visible next actor, current revision and effective date. Read-only explanation for unauthorized users, no loan-related errors on staff pages. Avoid horizontal scrolling for main actions; use a detail panel for technical audit. Review exact diff and evidence before enabling decision. Returned drafts open the exact failed step. No raw policy decision IDs to be copied.

### Example branch detail
| Field | Example (synthetic) |
|---|---|
| Location | Planned Coimbatore branch (fictional) |
| Legal eligibility | Unresolved — company has no eligible three-year audited history |
| Financial authority | Not active |
| Next action | Obtain applicable eligibility evidence when available |
| Allowed now | Draft planning and non-financial setup |

## 3. Inputs and validation
| Field group | Requirements and validation |
|---|---|
| Branch identity | Stable branch ID; normalized unique code per company; name, registered office versus additional branch, address, district, state, PIN, contact; derive parent from authorized scope. Do not count registered office as an additional branch. |
| Legal profile | Reference effective Phase 1 identity/cohort and rule bundle; show declaration/operating status. No local override. |
| Profit and filings | Audited financial-year references, net profit after tax, consecutive period checks, filing type, period, reference, filed date and evidence. New company without history shows unresolved/fail as applicable; no default true. |
| Permission | Required/Not required/Unresolved from reviewed rule; permission ID, authority, exact location, effective conditions, supporting document, review and validity. Track opening intimation obligation and due date. |
| Operational state | Planned, pending, approved future, active, servicing-only/suspended, closed; actual opening date separate from proposed date and approval date. Changes require reason, evidence and impact review. |
| Branch limits | Operation and channel, unit/currency, per transaction and cumulative period caps, date window, amount basis (gross/principal etc.), reserved/posted basis, role limit, effective dates, approval and source. Nonnegative exact decimals; distinguish missing from explicit disabled/zero. |
| Staff account | Named user, unique login/contact per existing boundary, role, branches, invitation expiry, status; credentials via secure activation. No shared accounts. |
| Authority grant | Actor, operation kind, branch/company scope, maker/checker/executor capability, limits, effective dates, incompatibility rules, reason and evidence. Cannot grant beyond delegator authority; no self-approval. |
| Handover/revocation | Request ID, original actors, new assignee, reason, effective time, eligible scope; invalidate sessions/permission caches; no overwrite of original attribution. |
| Closure | Board plan, permission and notice evidence, actual dates, deposit repayment and loan recovery plan, remaining obligations, cash/bank/vault handoff and approved servicing route. |

## 4. Controlled workflow
```mermaid
flowchart TD
 A["Register office or plan branch"] --> B["Evaluate Phase 1, location, profit history and permissions"]
 B --> C{"Eligible and supported?"}
 C -->|No| R["Keep planned or held; show corrective action"]
 R --> B
 C -->|Yes| D["Independent activation and effective limits"]
 D --> E["Invite staff and propose scoped authority"]
 E --> F{"Independent authority review and effective date valid?"}
 F -->|No| E
 F -->|Yes| G["Verify staff sessions and branch operations"]
 G --> H["Branch-specific readiness; handoff to accounting"]
```

## 5. Step-by-step operating and verification instructions
| Step | Actor and action | Expected result / verification |
|---|---|---|
| 1 | Admin opens Company & Branches, checks legal profile and registered office; select Plan branch only for expansion. | One legal entity, one designated registered office; planned branch not selectable for financial posting. |
| 2 | Maker selects state/district and evidence; evaluate branch rule. | Eligibility breakdown, missing prerequisites and actual branch count; inspect source revision. |
| 3 | CS attaches applicable filing/permission records; submit activation revision. | One immutable submitted task linked to exact planned branch. |
| 4 | Checker opens review, compares address, legal status, evidence, effective date and notes; approve or return. | Independent review, not automatically active before effective date. Verify direct API denies nonactive branch. |
| 5 | Maker proposes operation-specific limits and cash controls; Checker reviews. | Effective caps; utilized/reserved/headroom shown with basis; verify boundary and concurrency. |
| 6 | Staff admin invites Maker and Checker as distinct named users; assigns authorized branch and app role. | Invitation used once; correct scoped branch list. |
| 7 | Authority admin proposes specific grants; independent reviewer approves; sign in separately. | Only appropriate operations shown; backend denies unauthorized calls; no superadmin bypass. |
| 8 | Supervisor reassigns an existing pending task; revoke departing user. | Assignee changes without requester/reviewer changes; old session denied. |
| 9 | Governance officer tests branch suspension/closure in separate fixture; track filing obligations. | New business held; lawful servicing remains routed; closure evidence and balance checks preserved. |
| 10 | Auditor exports register and authority evidence, opens Phase 2 readiness. | Branch-specific blockers and approved versions match source; handoff to section 06. |

## 6. Business rules
- **P2-05-BR01:** Under the ordinary Rule 10 framework, branch expansion is conditional on a continuous three-financial-year net profit after tax history and current filings; geographic scope and branch count determine the applicable permissions. Reference Phase 1 reviewed law, not a hardcoded universal boolean. New companies may be unable to expand immediately.
- **P2-05-BR02:** Ordinary rule permits up to three branches in the registered-office district subject to other conditions. A fourth or an outside-district branch requires prior Regional Director permission; out-of-state expansion is ordinarily barred. Model actual filed/permission evidence, official conditions and opening intimation deadline; use the reviewed effective rule. Do not conflate registered office and branch count. Never simulate official permission in production.
- **P2-05-BR03:** Closure follows applicable board plan, prior approval and notification requirements. Store deadlines and evidence (ordinary amended Rule 10(6) includes advance application, publication/notice and post-closure intimation). A local status toggle does not satisfy legal closure. Preserve existing contracts, repayments and history; no hard delete.
- **P2-05-BR04:** Financial action authority is the intersection of tenant/company scope, effective branch, app permissions, active financial grant, approved branch/actor limits, operation-specific rules and effective date. No cross-branch access unless explicitly authorized. Company-wide views require a separate permission; company-wide financial caps remain aggregated.
- **P2-05-BR05:** Effective cap is the strictest applicable approved limit for its exact basis. Reserve capacity atomically for authorized commitments where applicable; count posted use once, release reservation on authorized terminal state. Do not reset cumulative usage on session renewal or business-date manipulation. A transaction at cap is allowed only if all other checks pass.
- **P2-05-BR06:** Maker cannot approve own request. Reviewer independence is by actual actor ID, not role label or alternate session. Reassignment changes assignee, never originator. Revocation must apply to existing sessions and pending actions; recheck before commit.
- **P2-05-BR07:** Staff absence, expired grants and missing independent reviewer show a hold, not default approval. Emergency suspension must prevent risk immediately; restoration requires appropriate review. Audit read access and exports according to scope.

## 7. Backend and integration contract
Reuse company/staff/organization lifecycle, authority, workflow and session services. Review actual schema before migration. The following are logical aggregates, not new parallel stores:
| Aggregate | Required associations and constraints |
|---|---|
| Branch / branch revision | company ID, stable branch ID/code, type, address history, legal eligibility result, source bundle, opening and closure obligations, approval/effective history. Unique normalized code and registered-office designation. |
| Branch limit revision | exact branch + operation/channel/basis, caps, effective interval, reviewer, policy version, version lock. No conflicting effective intervals. |
| Staff assignment / grant | staff actor, app role, company/branch scopes, operation capability, effective intervals, limits, granting and review evidence. Revocation version/security epoch. |
| Work reassignment | workflow ID, original requester/reviewer retained, assignee history and reason; scope/authority validation. |
| Limit utilization | canonical operation/commitment reference, amount, date bucket, status, reversal/release reference; uniqueness per counted event, locks at branch/actor/company where relevant. |

Proposed commands (map to existing routes): plan branch, evaluate eligibility, submit activation, review revision, propose limits, invite staff, propose grant, revoke/suspend, reassign work, initiate closure and finalize. Queries: scoped branch register, effective grant view, limit utilization, pending obligations, reviewer inbox and setup projection. At execution, derive scope from authenticated actor and canonical transaction, not request body. Fail with typed business reason; no protected record change on reject. Commit review and status/audit atomically. Test stale approvals, concurrent limits, cross-tenant IDs and old sessions. Integrate approval deep links and preserve branch context when returning to setup.

## 8. Acceptance and handoff
See [05 user stories](05_branches_staff_authority_User_Stories.md) (12 stories, 24 criteria). Original checks 05-01 through 05-03 are mapped in the crosswalk. Required output: verified registered office, lawful status of each planned/active branch, effective role/grant references, limits, current assignees and obligations. Optional unavailable branches must not be forced active to satisfy readiness. Section 06 uses only authorized applicable scopes. No production authorization.

## 9. References
- [Company governance](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerOrgGovernanceTab.tsx) · [Staff UI](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/staff/CustomerStaffClient.tsx) · [WP16 evidence](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md) — pinned references from original handbook, not newly audited.
- [Rule 10 amendment-aware text](https://ca2013.com/rule/rule-10-nidhi-rules-2014-2/) and [consolidated Rules 2014 as amended](https://www.aubsp.com/nidhi-rules/) — verify authoritative amended Gazette clauses and company-specific applicability with CS before publication. No independent statutory certification claimed.
