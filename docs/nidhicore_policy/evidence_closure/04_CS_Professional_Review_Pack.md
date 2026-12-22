# Deliverable 4 — Company Secretary (CS) Professional Review Pack

**Status:** **PENDING EXTERNAL CS SIGN-OFF** (no genuine CS signature recorded; sandbox user `nidhi_cs` is marked `SYNTHETIC` and blocked in production mode).  
**Authorized Reviewer Role:** `company_secretary` (`ICSI` verified credential required in production).  
**Prohibited Actions (Enforced in Code):** Upload regulatory source (`Maker` only), financial verification (`CA` only), legal interpretation (`Legal` only), internal policy approval (`Checker` only), policy activation (`Owner/Admin` only), override statutory restriction (`NO`), modify historical decisions (`NO`).

## 1. Scope of CS Review (`STATUTORY_VERIFICATION`)

1. **Archived & Pending Statutory Sources:**
   - `SRC-2014` (`cmxybbrh20000gntirsrhlb63`, rev 1, **5,293,873 bytes**, SHA-256 `30d8c89eaeff8a00f90766cb7cf073227267f182050107aa28532f42166cbe81`) — **ARCHIVED, `PENDING_REVIEW`**. Verify principal rules text & page locators.
   - `SRC-ACT` (Companies Act 2013 s.406) — legacy URL redirects to `indiacode.gov.in/` root; owner candidate URL returns SPA shell. Requires authoritative archived text/PDF uploaded by Maker.
   - `SRC-2019`, `SRC-2020A`, `SRC-2022` (`mca.gov.in` HTTP 403 WAF), `SRC-2020B`, `SRC-2023`, `SRC-2024` (`egazette.gov.in` TLS chain error) — pending Maker upload of genuine Gazette/MCA PDFs.
2. **Company Applicability & Cohort (`P1-S04`):**
   - Incorporation date, cohort (`PRE_2014`, `COHORT_2014_2019`, `COHORT_2019_2022`, `POST_2022`), Rule 3B declaration/NDH-4 status, Rule 4(5) naming compliance, commencement verification, fit-and-proper status.
3. **Statutory Bundle Publication (`PUBLISHED_PROFESSIONAL`):**
   - Confirm exact clause-to-artifact binding, page locators, half-open `[from, to)` effective windows, and cohort applicability across all `N01`–`N13` families.
4. **Statutory Forms & Registers (`N12` / `N13`):**
   - NDH-1 through NDH-5 filing timelines, register maintenance, branch opening/closure approvals (`Rule 10`), and share nominal/holding rules (`Rule 7`/`8`).

## 2. Sign-Off Checklist (To Be Completed by External Practicing CS)

| Item | Artifact / Revision | Check | Reviewer Decision (`APPROVE / RETURN / REJECT`) | ICSI Membership / COP Ref | Date |
|---|---|---|---|---|---|
| `CS-01` | `SRC-2014` (`cmxybbrh20000gntirsrhlb63`) | Verify PDF authenticity, completeness & exact rule/page locators | PENDING | _Required externally_ | _Pending_ |
| `CS-02` | `SRC-ACT` (s.406) | Verify exact Act 18 of 2013 text & commencement dates once archived | PENDING | _Required externally_ | _Pending_ |
| `CS-03` | `SRC-2019..2024` amendments | Verify Gazette notifications & supersession chain once uploaded | PENDING | _Required externally_ | _Pending_ |
| `CS-04` | `NidhiCompanyApplicabilityProfile` | Certify cohort, NDH-4, Rule 3B/4(5) status (`STATUTORY_VERIFICATION`) | PENDING | _Required externally_ | _Pending_ |
| `CS-05` | `NidhiRegulatoryBundle` (`PUBLISHED_PROFESSIONAL`) | Publish complete reviewed clause manifest binding verified artifacts | PENDING | _Required externally_ | _Pending_ |

## 3. Sandbox Access Reference
- Synthetic sandbox account: `nidhi_cs` (stored only in gitignored `nidhi-sandbox-credentials.txt`, `credentialStatus: SYNTHETIC`).
