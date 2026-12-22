# Deliverable 13 — Live Browser Role Verification Log (7 Sandbox Accounts)

> **MANDATORY NOTICE — SYNTHETIC SANDBOX BROWSER WALKTHROUGH ONLY**  
> This log records an agent-driven live Chrome walkthrough executed on `http://localhost:3000` against **`nidhi_sandbox_local`** using the 7 **synthetic** sandbox accounts (`credentialStatus: SYNTHETIC` for CA/CS/Legal).  
> It is **NOT** genuine external CA, CS, or Legal certification, **NOT** an automated CI Playwright suite PASS (`09_Playwright_Test_Execution_Report.md` remains `NOT RUN`), and **NOT** production authorization.  
> **`NIDHI_PRODUCTION_FINANCIAL_EXECUTION` remains `false`. Overall release decision remains `NO-GO` for production financial execution and legal/regulatory reliance.**

- **Date:** 22 December 2026
- **Environment:** Local Next.js dev server (`http://localhost:3000`, `nidhi_sandbox_local` database)
- **Base Commit:** `57d4a6f7` on `integration/nidhi-v4-customer-product` (plus local uncommitted authority-matrix tightening edits)
- **Overall Console / Network Health:** **`0` console errors**, **`0` HTTP `>= 400` responses** across all 7 role sessions.
- **State Preserved:** `SRC-2014` (`cmxybbrh20000gntirsrhlb63`) was **NOT** approved, returned, or rejected using synthetic `nidhi_cs` — it remains **`ARCHIVED_BYTES_VERIFIED` / `PENDING_REVIEW`**.
- **Mutations Executed (Sandbox Only):**
  1. `nidhi_cs` clicked `Download Archived Source PDF` on `SRC-2014` (read/export `GET` — logged `nidhi_regulatory_source_retrieved` audit entry).
  2. `nidhi_superadmin` clicked `Authorize activation` on `NIDHI-SANDBOX-V1` with explicit sandbox note `"SANDBOX UI VERIFICATION ONLY - confers no statutory authority"` (`POST /api/nidhi/customer/governance`, HTTP `200`, `confersStatutoryAuthority: false` — persisted across reload).
- **Screen Recordings (Conversation Artifacts):**
  - [recording.mp4](file:///C:/Users/vigne/.gemini/antigravity/brain/1671d99c-ccec-41b6-b3ab-88cf136888d8/recording.mp4) — Login screen probe
  - [recording_2.mp4](file:///C:/Users/vigne/.gemini/antigravity/brain/1671d99c-ccec-41b6-b3ab-88cf136888d8/recording_2.mp4) — Round 1 (`nidhi_maker`, `nidhi_ca`)
  - [recording_3.mp4](file:///C:/Users/vigne/.gemini/antigravity/brain/1671d99c-ccec-41b6-b3ab-88cf136888d8/recording_3.mp4) — Round 2 (`nidhi_cs`, `nidhi_legal`, `nidhi_checker`)
  - [recording_4.mp4](file:///C:/Users/vigne/.gemini/antigravity/brain/1671d99c-ccec-41b6-b3ab-88cf136888d8/recording_4.mp4) — Round 3 (`nidhi_superadmin`, `nidhi_teller`)

---

## 1. Summary Matrix — All 7 Sandbox Roles Tested

| # | Username | DB Role / Operational Grant / Prof. Designation | Mode | Key Routes Verified | Key Authority & UI Result | Console / HTTP Errors |
|---|---|---|---|---|---|---|
| 1 | `nidhi_maker` | `admin` / `Maker` / None | Read-only | `/nidhi/app`, `/nidhi/app/compliance` (`policies`, `regulatoryLibrary`, decisions) | `Propose policy version` & Upload/Retrieve/Submit **enabled**. Approve/Reject/Activate/Revoke **hidden**. All 13 `example.invalid` N01–N13 links **inert** with `Unverified / Legacy Link`. `LN-TRIAL-001` separates `Value Date` vs `Evaluated At`. | `0` / `0` |
| 2 | `nidhi_ca` | `admin` / None / `chartered_accountant` (`SYNTH-ICAI-001`) | Read-only | `/nidhi/app/compliance`, `/nidhi/app/company/setup?phase=1` | Upload/Retrieve/Submit **hidden**. Approve/Return/Reject **hidden** on `SRC-2014` (`LEGAL`) & `SRC-RBI` (`PENDING_ARCHIVE`). Policy actions **hidden**. Phase 1 `P1-S08` shows `Rev 2` (`CA-AUDIT-FY26-REV2`, NOF `₹2000000.00`) & `Rev 1` read-only. | `0` / `0` |
| 3 | `nidhi_cs` | `admin` / None / `company_secretary` (`SYNTH-ICSI-001`) | Read + PDF download | `/nidhi/app/compliance?tab=regulatoryLibrary` | Upload/Retrieve/Submit **hidden**. `SRC-2014` `Download Archived Source PDF` verified HTTP **`200`**, `application/pdf`, `attachment; filename="SRC-2014-r1.pdf"`, **`5,293,873` bytes** (audit logged). `Professional review` tab shows `Remarks`, `Approve (Certified)`, `Return for correction`, `Reject` (no `Simulation Review`; disabled until 5+ chars). Not submitted. | `0` / `0` |
| 4 | `nidhi_legal` | `admin` / None / `legal_reviewer` (`SYNTH-BAR-001`) | Read-only | `/nidhi/app/compliance?tab=regulatoryLibrary`, `policies` | Upload/Retrieve/Submit **hidden**. `SRC-2014`, `SRC-RBI`, and `NIDHI-SANDBOX-V1` strictly read-only. *(Gap noted: no Legal Interpretation UI action box yet.)* | `0` / `0` |
| 5 | `nidhi_checker` | `superadmin` / `Checker` / None | Read-only | `/nidhi/app/compliance` (snapshot, `regulatoryLibrary`, `policies`, `statutory`, evidence) | Sees entity-wide snapshot (`Review required`: `< 200` members `17`, NPA/Provision derived discrepancy notices; Rule 14 ref `2026-10-30`, required `299640.00`, eligible `500000.00`, shortfall `0.00`). `SRC-2014` strictly read-only. Policy evidence `10` (all `Verified`); Statutory Inputs `2` (read-only). Sees `Revoke policy version` & `Authorize activation` *(because sandbox account carries `role: superadmin`)*. | `0` / `0` |
| 6 | `nidhi_superadmin` | `superadmin` / None / None | **1 sandbox activation** | `/nidhi/app/staff`, `/nidhi/app/compliance` (`regulatoryLibrary`, `policies`) | Staff Directory shows all `7` users & `Professional Designations 3` (`SYNTHETIC`). `SRC-2014` Upload & Approve/Return/Reject **all hidden**. On `NIDHI-SANDBOX-V1`, `Revoke` hidden; **`Authorize activation` executed (`HTTP 200`)** and persisted across reload; activation form disappeared. | `0` / `0` |
| 7 | `nidhi_teller` | `agent` / `Teller` / None | Read-only | `/nidhi/app/staff`, `/nidhi/app/company/setup?phase=1`, `/nidhi/app/compliance`, `/nidhi/app/teller` | Sidebar hides `Company Setup`, `Company & Branches`, `Staff & Authority` (`Compliance & Reports` & `Scenario Studio` remain visible). `/nidhi/app/staff` blocked (`"Superadmin role is required to open administration controls."`). `/nidhi/app/teller` renders cleanly (`Status: OPEN`, `0.00`, read-only without Maker grant). | `0` / `0` |

> Credentials are intentionally omitted from this file. Local sandbox credentials remain strictly in gitignored `nidhi-sandbox-credentials.txt`.

---

## 2. Role-by-Role Observed Details

### 2.1 `nidhi_maker` (Maker)
- **Login & Sidebar:** Lands at `/nidhi/app` (`Nidhi Sandbox Maker`, label `Administrator`, badge `Maker`).
- **Compliance Snapshot:** Displays `"Entity-wide statutory compliance snapshot requires Superadmin Checker authority."`. Tab counts: `Regulatory Library 13`, `Policy review 2`, `Policy evidence review 10`, `Statutory Inputs (NOF, Rule 14 & NPA) 2`, `Historical Provenance 0`, `Statutory & Operational Report Catalogue 15`.
- **Policy Drawer (`NIDHI-SANDBOX-V1`):** Shows `Approved`, `Effective: ACTIVE`, `Eligibility: SOURCE_UNVERIFIED` (`2026-12-06 – 2027-12-07`), synthetic notice (`"Synthetic sandbox training policy — not professionally verified legal evidence."`), and `Statutory Citations & Control Families (N01–N13)`. All 13 `https://example.invalid/nidhi-rules-2014` URLs render **inert** with `Unverified / Legacy Link`. Approve/Reject/Activate/Revoke controls are absent.
- **Recorded Decision (`LN-TRIAL-001`):** Displays separate `Value Date` (`2026-12-22`) and `Evaluated At` (`2026-12-22T05:00:41.751Z`).
- **Regulatory Library (`SRC-2014`):** Shows `ARCHIVED_BYTES_VERIFIED`, `PENDING_REVIEW`, SHA-256 `30d8c89e...cbe81`, `Download Archived Source PDF`, and Upload/Retrieve/Submit controls enabled (no approve/reject/certify).

### 2.2 `nidhi_ca` (Chartered Accountant — Synthetic)
- **Regulatory Library (`SRC-2014`, `SRC-RBI`):** Upload/Retrieve/Submit **hidden**; Approve/Return/Reject **hidden** on `SRC-2014` (`LEGAL`) and `SRC-RBI` (`PENDING_ARCHIVE`).
- **Policy Review (`NIDHI-SANDBOX-V1`):** `Propose policy version`, `Export CSV`, Approve, Reject, Activate, and Revoke are **all hidden** (drawer shows `Close` only).
- **Phase 1 Financials (`P1-S08`):** `/nidhi/app/company/setup?phase=1` loads HTTP `200` read-only (`"Read-only access: modifications require Maker or Checker authority."`), showing `Rev 2` (`APPROVED`, `CA-AUDIT-FY26-REV2`, NOF `₹2000000.00`, Deposit cap `20x ₹40000000.00`, Liability `₹2996400.00`, Remaining Headroom `₹22003600.00`) and `Rev 1`.
- **Statutory Inputs tab mismatch:** `/nidhi/app/compliance?tab=statutory` shows `"No statutory inputs submitted."` despite `Rev 2` and `Rev 1` existing in `P1-S08` (logged as Defect `#3`).

### 2.3 `nidhi_cs` (Company Secretary — Synthetic)
- **Regulatory Library (`SRC-2014`):** Upload/Retrieve/Submit **hidden**.
- **PDF Download Verification:** Clicking `Download Archived Source PDF` returned HTTP **`200`**, `Content-Type: application/pdf`, `Content-Disposition: attachment; filename="SRC-2014-r1.pdf"`, **`5,293,873` bytes**, and persisted `nidhi_regulatory_source_retrieved` in MySQL `AuditLog` (verified in Section 3 below).
- **Professional Review Tab:** Renders `Remarks`, `Approve (Certified)`, `Return for correction`, and `Reject` (disabled until 5+ characters entered; no `Simulation Review` option). Left untouched so `SRC-2014` remains `PENDING_REVIEW`.
- **`SRC-RBI` & `NIDHI-SANDBOX-V1`:** Strictly read-only.

### 2.4 `nidhi_legal` (Legal Reviewer — Synthetic)
- **Regulatory Library (`SRC-2014`, `SRC-RBI`) & Policy Review (`NIDHI-SANDBOX-V1`):** Upload/Retrieve/Submit **hidden**; Approve/Return/Reject/Activate/Revoke **hidden**. Strictly read-only (no Legal Interpretation / supporting-review submission box wired yet — logged as Defect `#2`).

### 2.5 `nidhi_checker` (Checker — Sandbox Account Also Holds `role: superadmin`)
- **Entity-Wide Compliance Snapshot:** Loads entity-wide indicators (`Review required`: `< 200` members `17`, `STATUTORY_NPA_DERIVED_DISCREPANCY`, `STATUTORY_PROVISION_DERIVED_DISCREPANCY`; Rule 14 ref `2026-10-30`, required `299640.00`, eligible `500000.00`, shortfall `0.00`).
- **Regulatory Library (`SRC-2014`):** Strictly read-only (no Upload, no Approve/Sim/Return/Reject).
- **Policy Review:** `NIDHI-SANDBOX-V1` exposes `Revoke policy version` and `Authorize activation` (the latter because `nidhi_checker` has `role: 'superadmin'` in `nidhi_sandbox_local` — logged as Defect `#5`). `NIDHI-TRIAL-HIST-2025` exposes `Revoke policy version` even though `EXPIRED` (logged as Defect `#4`).
- **Evidence & Statutory Inputs:** `Policy evidence review 10` (all `Verified`, read-only drawer); `Statutory Inputs 2` (`CA-AUDIT-FY26-REV2` `2026-12-21` `Approved`, `CA-CERT-SANDBOX-01` `2026-12-15` `Approved`, actions `None`).

### 2.6 `nidhi_superadmin` (Owner/Admin)
- **Staff & Authority (`/nidhi/app/staff`):** Shows `Staff Directory 7` (all `Active`) and `Professional Designations 3` (`@nidhi_legal` `BAR_COUNCIL` `SYNTH-BAR-001`, `@nidhi_cs` `ICSI` `SYNTH-ICSI-001`, `@nidhi_ca` `ICAI` `SYNTH-ICAI-001`, all marked `SYNTHETIC`). Nothing modified or granted.
- **Regulatory Library (`SRC-2014`):** Upload/Retrieve/Submit **AND** Approve/Return/Reject are **all hidden**.
- **Sandbox Policy Activation (`NIDHI-SANDBOX-V1`):** `Revoke policy version` hidden. Submitted `Authorize activation` with note `"SANDBOX UI VERIFICATION ONLY - confers no statutory authority"` (`POST /api/nidhi/customer/governance`, HTTP `200`). After full page reload, the activation banner (`Activated by Owner/Admin: Nidhi Sandbox Superadmin (2026-12-22)`) and Approval History entry (`ACTIVATED · Nidhi Sandbox Superadmin · 2026-12-22 07:19:12`) persisted and the activation form disappeared.

### 2.7 `nidhi_teller` (Field Agent / Teller)
- **Sidebar Scoping:** `Company Setup`, `Company & Branches`, and `Staff & Authority` are **hidden**. `Compliance & Reports` and `Scenario Studio (Sandbox)` remain visible.
- **Direct URL Checks:**
  - `/nidhi/app/staff` — HTTP `200`, blocked with alert `"Superadmin role is required to open administration controls."`.
  - `/nidhi/app/company/setup?phase=1` — HTTP `200`, renders read-only Phase 1 overview (CIN `U65999TN2017PLN001234`, NOF `₹2000000.00`, headroom `₹22003600.00`, Rule 14 reserve values) with `"Read-only access: modifications require Maker or Checker authority."` inside wizard (logged as Defect `#6`).
  - `/nidhi/app/compliance` — HTTP `200`, shows snapshot denial notice, `Policy evidence review 0`, `Statutory Inputs 0`.
  - `/nidhi/app/teller` — HTTP `200`, `Status: OPEN`, `Drawer balance: 0.00`, Session History (`2026-12-22`, `2026-12-21` `OPEN`), read-only without Maker financial grant.

---

## 3. Persisted MySQL Evidence (`nidhi_sandbox_local`, Verified Read-Only)

### 3.1 `SRC-2014` Remains Uncertified (`PENDING_REVIEW`)
```json
{
  "id": "cmxybbrh20000gntirsrhlb63",
  "sourceCode": "SRC-2014",
  "revision": 1,
  "verificationState": "ARCHIVED_BYTES_VERIFIED",
  "reviewState": "PENDING_REVIEW",
  "reviewerId": null,
  "reviewerRole": null,
  "reviewedAt": null,
  "byteLength": 5293873,
  "checksumSha256": "30d8c89eaeff8a00f90766cb7cf073227267f182050107aa28532f42166cbe81",
  "contentType": "application/pdf",
  "httpStatus": 200,
  "retrievedAt": "2026-12-22T06:18:21.528Z"
}
```

### 3.2 New `AuditLog` Rows Created During Browser Walkthrough

| AuditLog ID | Action | Entity | Actor (User ID) | Timestamp (UTC) | Persisted Payload |
|---|---|---|---|---|---|
| `cmxyd3z54000p6iwktvuuw0k3` | `nidhi_regulatory_source_retrieved` | `NidhiRegulatorySourceArtifact` / `cmxybbrh20000gntirsrhlb63` | `nidhi_cs` (`cmxyanmsz00054txm00eq9040`) | `2026-12-22T07:08:17.704Z` | `{"sourceCode":"SRC-2014","checksumSha256":"30d8c89eaeff8a00f90766cb7cf073227267f182050107aa28532f42166cbe81"}` |
| `cmxydi02e001h6iwk4khah8yo` | `nidhi_policy_version_activated` | `nidhi_policy_version` / `cmxdaf5ul001o2e6mm7t2xkk1` | `nidhi_superadmin` (`cmxdaf53f00042e6m7owd2opi`) | `2026-12-22T07:19:12.086Z` | `{"versionCode":"NIDHI-SANDBOX-V1","activatedBy":"cmxdaf53f00042e6m7owd2opi","branchId":"cmxdaf53m00062e6mem2dwmil","note":"SANDBOX UI VERIFICATION ONLY - confers no statutory authority","canonicalDigest":"8fddb9cc9b0e7375a7453cad8d9e3c248697c0451b55972d72b88280ffbd1928","activatedAt":"2026-12-22T07:19:12.083Z","confersStatutoryAuthority":false}` |

---

## 4. Real UI, UX & Seed-Data Defects Discovered (Logged Honestly — Not Silently Masked)

| # | Severity | Location | Observed Issue | Remediation Status |
|---|---|---|---|---|
| 1 | Medium | `components/nidhi/regulatory/RegulatoryLibraryPanel.tsx` (`requiredReviewerRole('LEGAL')`, line ~168) | Still displayed `'COMPANY_SECRETARY_OR_LEGAL'` label instead of `'COMPANY_SECRETARY'` after authority-matrix tightening. | **FIXED** (`COMPANY_SECRETARY`) |
| 2 | High (UX Gap) | `components/nidhi/regulatory/RegulatoryLibraryPanel.tsx` (`Professional review` tab) | Missing UI box for `recordSupportingReview` (CA/CS/Legal) and missing `reviewDomain: 'LEGAL_INTERPRETATION'` action for `nidhi_legal`. | **FIXED** (added Legal Interpretation review actions + Supporting Professional Review form across all 6 locales) |
| 3 | Medium | `lib/nidhi/customerGovernance.ts` (line ~157) | Hid `Statutory Inputs` (`0` rows) on `/nidhi/app/compliance?tab=statutory` for `nidhi_ca`, even though `/nidhi/app/company/setup?phase=1&section=financials&screen=P1-S08` shows both `Rev 2` and `Rev 1`. | **FIXED** (designated `chartered_accountant`/`company_secretary`/`legal_reviewer` now get read-only `nidhiStatutoryInput` visibility; mutation authority unchanged) |
| 4 | Low | `lib/nidhi/customerGovernance.ts` (`canRevoke`, line ~600) | `canRevoke` allowed displaying `Revoke policy version` on already-`EXPIRED` `NIDHI-TRIAL-HIST-2025`. | **FIXED** (`canRevoke` now requires `!isExpired`) |
| 5 | Medium (Sandbox Role Overlap) | `nidhi_sandbox_local` `User` table (`nidhi_checker`) | `nidhi_checker` carries `role: 'superadmin'`, so it also sees `Authorize activation` on `NIDHI-SANDBOX-V1`. | **OPEN (Intentional Sandbox Constraint)** — Entity-wide compliance snapshot requires `role === 'superadmin'` + `checker`; separate Owner/Admin from Checker in production. |
| 6 | Low–Medium (Least Privilege UX) | `app/nidhi/app/staff/CustomerStaffClient.tsx` / sidebar / direct URLs | `Staff Directory` `POLICY REVIEWER` column showed `None` for CA/CS/Legal; pure CA/CS/Legal show `Administrator` label & operational sidebar; `nidhi_teller` can open read-only `/nidhi/app/company/setup?phase=1` via direct URL. | **PARTIALLY FIXED** (`Staff Directory` now displays active professional designation badges alongside operational grants; sidebar/direct-URL scoping logged for follow-up) |
| 7 | Low (Sandbox Seed Data) | `nidhi_sandbox_local` (`NIDHI-SANDBOX-V1` vs `NIDHI-TRIAL-HIST-2025`) | `NIDHI-SANDBOX-V1` shows `approval.approvedAt` (`2026-12-07T12:09:51.068Z`) 1 hour earlier than `appliesFrom` / `PROPOSED` (`13:09:51`), and shows deposit limit `2500000.00` vs `NIDHI-TRIAL-HIST-2025` `25000000.00`. | **OPEN (Historical Immutability)** — Existing approved/historical policy rows were **not** mutated (`Modify historical decisions = No`). |
| 8 | Low | `components/nidhi/regulatory/RegulatoryLibraryPanel.tsx` (`SRC-2014` Overview / Archived tab) | Did not display `byteLength` (`5,293,873` bytes) alongside checksum and MIME type. | **FIXED** (displays localized `File Size` in both Overview and Archived tabs) |
