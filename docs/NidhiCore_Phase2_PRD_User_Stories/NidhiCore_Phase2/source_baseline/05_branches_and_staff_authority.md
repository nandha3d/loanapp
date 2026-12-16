# 05. Branches & staff authority

**NidhiCore Finance | Company setup & operations | 15 December 2026**

**Baseline:** `ed08103a4d3b426580383de2ca8766031a3a3755` on `integration/nidhi-v4-customer-product`

**Current evidence:** SOURCE CONFIRMED | Head Office present; other branch/authority checks pending

## 1. Purpose
Create a governed multi-branch structure and give each staff member the least authority needed. Application role (admin/superadmin) is not identical to Maker, Checker or financial execution authority.

## 2. Prerequisites and input documents
Branch code/name/address/district/state, branch eligibility and required permissions, staff identity and contact, branch assignment, authority scope, effective dates, amount limits and approval reason.

**Current navigation:** Company & Branches → Branches / Governance; Staff & Authority → Staff Directory / Authority Grants / Audit History; Approvals & Exceptions.

## 3. Target workflow / flowchart
The diagram represents the intended controlled workflow, not proof that every stage has passed.

```mermaid
flowchart TD
    A["Propose planned branch"] --> B["Review activation criteria"]
    B --> C["Invite staff + grant scope"]
    C --> D{"Independent controls OK?"}
    D -->|Yes| E["Activate scoped branch"]
    D -->|No| F["Resolve or return for correction"]
    F --> B
```

## 4. Step-by-step operator workflow

### Step 1 — Authorized admin / Maker
In Company Governance, propose planned branch with code, address and district/state. Use governed activation rather than assuming Create Branch authorizes operations.

**Expected result:** Planned branch with eligibility record.

### Step 2 — Checker
Review profit/filing/permission and location conditions; approve activation only if permitted. Propose/review branch maker and cash limits.

**Expected result:** Active branch and effective limits.

### Step 3 — Staff admin
Invite named user; assign application role and branch. Grant time-limited financial authority with reason. Independently approve restricted role assignment where required.

**Expected result:** Maker and Checker are distinct users.

### Step 4 — Owner / Checker
Sign in with each user; confirm correct branch list and actions; test revocation and handover.

**Expected result:** Original requester/reviewer history preserved.

## 5. Verification checklist (execute and record)
These are proposed acceptance checks. None has been newly executed during this documentation review. Record actual result, evidence link, tester, date, branch and build before marking PASS.

| ID | Test action | Expected result | Actual / evidence |
|---|---|---|---|
| 05-01 | Test branch A user opening branch B records or granting own authority. | Access denied; no cross-branch data. | NOT RUN — enter evidence |
| 05-02 | Exceed branch maker or cash limit and try self-approval. | Financial execution rejected. | NOT RUN — enter evidence |
| 05-03 | Reassign pending task; revoke sessions; try old session. | Original actor preserved; assignee changes; revoked session denied. | NOT RUN — enter evidence |

## 6. Current implementation verification and gaps
WP16 reported 4/4 migrated tests for organization, approval and membership; subsequent WP25 corrected handover attribution. Historical overwritten attribution requires source records. Verify latest local role assignments and company-level eligibility; no new branch was created in this review.

## 7. Exit gate and handoff
Complete the checklist for the current environment; retain the approved version, evidence and independent reviewer history. Resolve blockers or document the hold. Synthetic approvals never authorize real financial execution.

**Verification record:** Tester: ___ / Reviewer: ___ / Build: ___ / Branch: ___ / Date: ___ / Result: ___ / Evidence: ___

## 8. References
- [app/nidhi/app/company/CustomerOrgGovernanceTab.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/company/CustomerOrgGovernanceTab.tsx)
- [app/nidhi/app/staff/CustomerStaffClient.tsx](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/app/nidhi/app/staff/CustomerStaffClient.tsx)
- [docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md](https://github.com/nandha3d/loanapp/blob/ed08103a4d3b426580383de2ca8766031a3a3755/docs/nidhicore-complete-release/evidence/WP16_ORG_SEC_MEM.md)
- Regulatory context: [MCA 2022 amendment explainer](https://www.pib.gov.in/Pressreleaseshare.aspx?PRID=1818298&lang=2&reg=48); [Nidhi Rules and amendments collection](https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf); [2024 amendment text](https://gazettetracker.com/g/CG-DL-E-17072024-255487). These are orientation references, not a complete current legal opinion. Applicable effective provisions and later changes require professional confirmation.
