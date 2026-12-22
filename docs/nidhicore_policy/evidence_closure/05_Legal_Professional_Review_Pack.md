# Deliverable 5 — Legal Counsel Professional Review Pack

**Status:** **PENDING EXTERNAL LEGAL SIGN-OFF** (no genuine Legal Counsel signature recorded; sandbox user `nidhi_legal` is marked `SYNTHETIC` and blocked in production mode).  
**Authorized Reviewer Role:** `legal_reviewer` (`BAR_COUNCIL` verified credential required in production).  
**Prohibited Actions (Enforced in Code):** Upload regulatory source (`Maker` only), financial verification (`CA` only), statutory verification (`CS` only), internal policy approval (`Checker` only), policy activation (`Owner/Admin` only), override statutory restriction (`NO`), modify historical decisions (`NO`).

## 1. Scope of Legal Review (`LEGAL_INTERPRETATION`)

1. **Statutory Interpretation & Disputed/Boundary Clauses:**
   - Review `reviewDomain: 'LEGAL_INTERPRETATION'` on applicability profiles and regulatory source artifacts where legal interpretation beyond secretarial verification is required (e.g., deemed Nidhi rules, prohibition boundaries under Rule 6, deceased/disputed claim transmission, minor/guardian exceptions).
2. **Existing-Obligation Servicing vs Restricted New Business:**
   - Validate legal basis for `existingObligationCommands` (`repayLoan`, `closeDeposit`, `payInterest`, `recoverLoan`, `collectMixedReceipt`, `correctFinancialEvent`) while new origination is restricted or company status is `RESTRICTED_SERVICING_ONLY`.
3. **Member Disclosures, Consent & Privacy (`N13`):**
   - Review legal adequacy of the 5 disclosure template categories (`application`, `certificate`, `disclosures`, `receipt`, `terms`), nominee/death claim wording, legal-hold retention rules, and grievance escalation disclosures.
4. **Proposed Authority Matrix & Segregation of Duties Legal Check:**
   - Review whether the proposed 6-role governance split (`Owner/Admin`, `Maker`, `Checker`, `CA`, `CS`, `Legal`) satisfies applicable corporate governance and statutory delegation requirements.

## 2. Sign-Off Checklist (To Be Completed by External Legal Counsel)

| Item | Artifact / Revision | Check | Reviewer Decision (`APPROVE / RETURN / REJECT`) | Bar Council Enrolment Ref | Date |
|---|---|---|---|---|---|
| `LEG-01` | `SRC-ACT` s.406 & Rule 6 prohibitions | Confirm prohibited-command set and enforcement scope | PENDING | _Required externally_ | _Pending_ |
| `LEG-02` | `N02` / `N06` / `N13` legal exceptions | Confirm minor/guardian, death claim & unclaimed maturity workflow | PENDING | _Required externally_ | _Pending_ |
| `LEG-03` | Existing-obligation servicing policy | Confirm lawful servicing boundaries when restricted/suspended | PENDING | _Required externally_ | _Pending_ |
| `LEG-04` | 5 Disclosure Template Categories | Confirm legal enforceability of member consent & receipts | PENDING | _Required externally_ | _Pending_ |
| `LEG-05` | Authority Matrix (`06_Proposed_Owner_Authority_Matrix.md`) | Review delegation & segregation-of-duties wording | PENDING | _Required externally_ | _Pending_ |

## 3. Sandbox Access Reference
- Synthetic sandbox account: `nidhi_legal` (stored only in gitignored `nidhi-sandbox-credentials.txt`, `credentialStatus: SYNTHETIC`).
