# Deliverable 6 — Proposed Owner Authority Matrix

**Status:** **PROPOSED — PENDING OWNER & COMPANY AUTHORIZATION**  
Do not treat this matrix as legally confirmed until formally approved by the company owner / board resolution and reviewed by CA, CS, and Legal professionals.

## 1. Exact Core Activity Matrix (Aligned to Uploaded Specification & Code)

| Activity | Owner/Admin (`superadmin`) | Maker (`maker`) | Checker (`checker`) | CA (`chartered_accountant`) | CS (`company_secretary`) | Legal (`legal_reviewer`) | Code Enforcement |
|---|---|---|---|---|---|---|---|
| Manage user permissions | **Yes** (no self-grant) | — | — | — | — | — | `authority.ts` (`canManageStaffPermissions`) |
| Prepare policy draft | — | **Yes** | — | — | — | — | `policyStore.ts` (`proposeSandboxPolicyVersion`) |
| Upload regulatory source | — | **Yes** | — | — | — | — | `authority.ts` (`isMakerOnly`, `canUploadDocument`) |
| Financial verification | — | — | — | **Yes** | — | — | `sourceLibrary.ts`, `phase1Setup.ts` (`NIDHI_CA_AUTHORITY_REQUIRED`) |
| Statutory verification | — | — | — | — | **Yes** | — | `sourceLibrary.ts`, `bundleService.ts`, `phase1Setup.ts` (`NIDHI_CS_AUTHORITY_REQUIRED`) |
| Legal interpretation | — | — | — | — | — | **Yes** | `sourceLibrary.ts`, `phase1Setup.ts` (`reviewDomain: 'LEGAL_INTERPRETATION'`, `NIDHI_LEGAL_AUTHORITY_REQUIRED`) |
| Approve internal policy | — | — | **Yes** (no self-approval) | — | — | — | `policyStore.ts` (`approveSandboxPolicyVersion`) |
| Authorize policy activation | **Yes\*** | — | — | — | — | — | `policyStore.ts` (`activateSandboxPolicyVersion`, `NIDHI_OWNER_ACTIVATION_REQUIRED`) |
| Override statutory restriction | **No** | **No** | **No** | **No** | **No** | **No** | `NIDHI_PROFESSIONAL_OVERRIDE_FORBIDDEN` |
| Modify historical decisions | **No** | **No** | **No** | **No** | **No** | **No** | MySQL `BEFORE UPDATE/DELETE` immutability triggers |

\* Subject to required professional reviews, independent Checker approval, and applicable company authorization. System administration (`superadmin`) never automatically confers statutory or professional authority (`confersStatutoryAuthority: false`).

## 2. Extended CRUD / Lifecycle Permission Matrix

| Capability | Owner/Admin | Maker | Checker | CA | CS | Legal | Teller (`agent`) | Read-Only Viewer |
|---|---|---|---|---|---|---|---|---|
| Read sources / policies / decisions | Yes | Yes | Yes | Yes | Yes | Yes | Scoped | Yes |
| Create / edit draft policy & inputs | — | Yes | — | — | — | — | — | — |
| Submit workflow / source for review | — | Yes | — | — | — | — | — | — |
| Return / reject pending review | — | — | Yes (internal) | Yes (financial) | Yes (statutory) | Yes (legal) | — | — |
| Publish professional bundle | — | — | — | — | Yes (`PUBLISHED_PROFESSIONAL`) | — | — | — |
| Activate approved policy | Yes\* | — | — | — | — | — | — | — |
| Execute teller/collection operations | — | — | — | — | — | — | Yes (scoped) | — |
| Export scoped audit / registers | Yes (entity\*\*) | Branch | Branch | Scoped | Scoped | Scoped | — | Masked |
| Revoke policy version | — | — | Yes | — | — | — | — | — |
| Revoke / supersede source artifact | — | — | Delegated (advisory only) | Yes (financial) | Yes (statutory) | Yes (legal) | — | — |

\*\* Entity-level exports additionally require active entity-wide checker authority per `NIDHI-29`.

## 3. Segregation-of-Duties Conflicts Blocked in Code
1. **Maker ≠ Checker:** Same principal cannot hold both `maker` and `checker` (`NIDHI-22`).
2. **Curator ≠ Reviewer:** `curatorId === actor.userId` or `makerId === actor.userId` throws `NIDHI_SELF_REVIEW_PROHIBITED` / `NIDHI_POLICY_SELF_APPROVAL`.
3. **No Self-Grant:** `superadmin` cannot grant roles or professional designations to self (`NIDHI_SELF_GRANT_FORBIDDEN`).
4. **No Role Forgery:** Supplying conflicting `reviewerRole` on API throws `NIDHI_FORGED_REVIEWER_ROLE_REJECTED`.
5. **No Synthetic Production Bypass:** `credentialStatus: 'SYNTHETIC'` is rejected whenever `NIDHI_PRODUCTION_FINANCIAL_EXECUTION=true`.

## 4. Formal Authorization Block (Pending)
- **Owner / Managing Director Sign-off:** `PENDING`
- **Board Resolution Reference:** `PENDING`
- **CA / CS / Legal Concurrence:** `PENDING`
