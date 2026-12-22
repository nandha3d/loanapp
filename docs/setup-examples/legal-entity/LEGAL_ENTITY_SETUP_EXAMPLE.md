# NidhiCore Complete Setup Example — Legal Entity Foundation (Phase 0 & Phase 1 Section 01)

> **Status:** Synthetic Local Sandbox Example (`nidhi_sandbox_local` only — **never** touches `loantrack` or production).
> All PDF/PNG artifacts under [`./mockups/`](./mockups/) are clearly stamped **SYNTHETIC MOCKUP — NOT A REAL LEGAL DOCUMENT**.
> Keep this file as the master living worksheet as we complete each phase (Applicability, Financials/NOF, Rule 14 Reserve, Phase 2–5).

---

## 1. Environment, Tenant & Governance Scope (Existing — Preserved)

| Field | Value | Source |
|---|---|---|
| Database Schema | `nidhi_sandbox_local` (`localhost:3307`) | `.env.local` |
| Tenant ID | `nidhi-sandbox-local` | Existing `tenants` row |
| Tenant Display Name | `NidhiCore Sandbox` | Existing `tenants` row |
| App Partition (`appType`) | `microlending` | `NIDHI_APP_TYPE` |
| Active Branch ID | `cmxdaf53m00062e6mem2dwmil` | Existing `branches` row |
| Branch Name / Code | `Head Office (Sandbox)` / `HO` | Existing `branches` row |

### Appointed Staff & Maker-Checker Authority (Existing — Preserved)

| Role / Authority | Username | Display Name | User ID | App Role | Grant |
|---|---|---|---|---|---|
| Superadmin | `nidhi_superadmin` | Nidhi Sandbox Superadmin | `cmxdaf53f00042e6m7owd2opi` | `superadmin` | Company / Branch / Staff Admin |
| Maker | `nidhi_maker` | Nidhi Sandbox Maker | `cmxdaf5ls000a2e6maw5vxwjc` | `admin` | Active `maker` on `HO` |
| Checker | `nidhi_checker` | Nidhi Sandbox Checker | `cmxdaf5fi00082e6m9ac5h5q0` | `superadmin` | Active `checker` on `HO` |
| Teller | `nidhi_teller` | Nidhi Sandbox Teller | `cmxdaf5s1000c2e6m25v4gent` | `agent` | Active `teller` on `HO` |

> Separation of duties (`NIDHI-22`): `nidhi_maker` (`cmxdaf5ls000a2e6maw5vxwjc`) and `nidhi_checker` (`cmxdaf5fi00082e6m9ac5h5q0`) are distinct users.

---

## 2. Basic Company Profile (`app_settings` -> `nidhi_company_profile`)

| Field | Previous DB Value | Current DB Value | Status |
|---|---|---|---|
| `legalName` | `NidhiCore Sandbox` | `NidhiCore Sandbox` | Preserved (existing) |
| `registrationNumber` | `12382398924` | `12382398924` | Preserved (legacy value; Phase 1 Rev 1 uses valid CIN `U65999TN2017PLN001234`) |
| `address` | `abc, erode` | `abc, erode` | Preserved (existing) |
| `supportEmail` | `""` (empty) | `compliance@nidhicore-sandbox.example` | **Added (was missing)** |
| `supportPhone` | `9874561231` | `9874561231` | Preserved (existing) |
| `timezone` | `Asia/Kolkata` | `Asia/Kolkata` | Preserved (existing) |
| `fiscalYearStartMonth` | `4` (Apr–Mar) | `4` (Apr–Mar) | Preserved (existing) |

> **Note when going live:** Replace both `nidhi_company_profile` fields and Phase 1 Legal Identity Revision with the company's real MCA legal name, real 21-character CIN, registered address, official support email, and phone.

---

## 3. Head Office Branch (`branches`)

| Field | Previous DB Value | Current DB Value | Status |
|---|---|---|---|
| `id` | `cmxdaf53m00062e6mem2dwmil` | `cmxdaf53m00062e6mem2dwmil` | Preserved |
| `name` | `Head Office (Sandbox)` | `Head Office (Sandbox)` | Preserved |
| `code` | `HO` | `HO` | Preserved |
| `status` | `active` | `active` | Preserved |
| `address` | `null` | `No. 42, Anna Salai, Guindy, Chennai, Tamil Nadu 600032` | **Added (was missing)** |
| `phone` | `null` | `9874561231` | **Added (was missing; reused existing support phone)** |

---

## 4. Phase 1 Legal Identity Revision (`nidhi_company_legal_revisions` — Rev 1, **CREATED & APPROVED**)

| Field | Value | Notes |
|---|---|---|
| Revision ID | `cmxx3hamg0009139awggg7oh3` | Immutable (`nidhi_legal_rev_no_update` trigger active) |
| `revisionNumber` | `1` | Initial approved revision |
| `status` | `APPROVED` | `DRAFT` -> `SUBMITTED` (Maker) -> `APPROVED` (Checker) |
| `legalName` | `Navodaya Nidhi Limited (Synthetic Sandbox)` | Aligned with existing approved Applicability Profile rev 1 |
| `registrationType` | `CIN` | Matches MCA 21-char format |
| `registrationNumber` | `U65999TN2017PLN001234` | Valid synthetic MCA CIN (`^[LU]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$`) |
| `registrationNumberNormalized` | `U65999TN2017PLN001234` | Registered in `nidhi_registration_registry` |
| `incorporationDate` | `2017-06-15` | Aligned with existing `COHORT_2014_2019` Applicability Profile |
| `registeredAddress` | `No. 42, Anna Salai, Guindy` | Synthetic Head Office address |
| `registeredState` | `Tamil Nadu` | Aligned with existing Applicability Profile |
| `registeredDistrict` | `Chennai` | Aligned with existing Applicability Profile |
| `registeredPin` | `600032` | Valid 6-digit Indian PIN |
| `fiscalYearStartMonth` | `4` | April–March |
| `timezone` | `Asia/Kolkata` | Valid IANA timezone |
| `supportEmail` | `compliance@nidhicore-sandbox.example` | Compliance contact |
| `supportPhone` | `9874561231` | Reused from existing profile |
| `effectiveFrom` | `2017-06-15` | From incorporation date |
| `effectiveTo` | `null` | Currently effective |
| `makerId` | `cmxdaf5ls000a2e6maw5vxwjc` (`nidhi_maker`) | Drafted & submitted |
| `checkerId` | `cmxdaf5fi00082e6m9ac5h5q0` (`nidhi_checker`) | Independently reviewed & approved |
| `workflowRequestId` | `cmxx3hamy000b139ae5j9xzih` | `operationKind: companyLegalIdentity`, `stage: APPROVED` |
| `approvalRequestId` | `cmxx3hany000h139an0usiupt` | `requestType: nidhi_company_legal_rev`, `status: approved` |

---

## 5. Directors & Authorized Signatories (`directors_json`)

| Full Name | Role | DIN / Membership Ref | Appointed On | Linked Proof Artifact ID |
|---|---|---|---|---|
| Aravind Subramanian | `MANAGING_DIRECTOR` | `DIN-07841201` | `2017-06-15` | `cmxx3halu0008139avnlssywg` (`mock-director-photo.png`) |
| Meenakshi Sundaram | `DIRECTOR` | `DIN-07841202` | `2017-06-15` | `cmxx3halu0008139avnlssywg` (`mock-director-photo.png`) |
| Kavitha Rajan | `COMPANY_SECRETARY` | `ACS-49218` | `2019-04-01` | `cmxx3hal90006139at5y82a32` (`mock-board-authority.pdf`) |

---

## 6. Mockup PDF & Photo Evidence (`nidhi_encrypted_evidence`, AES-256-GCM Encrypted)

All files are stored encrypted in MySQL (`category = 'DOCUMENT'`, `revision = 'v1'`) with real SHA-256 checksums and magic-byte signatures. Preview copies live locally under [`./mockups/`](./mockups/).

| Purpose | File | DB Artifact ID | `subject_ref` | MIME Type | Size (bytes) | SHA-256 Checksum |
|---|---|---|---|---|---:|---|
| `INCORPORATION_CERTIFICATE` | [`mock-coi.pdf`](./mockups/mock-coi.pdf) | `cmxx3hako0003139amivmhafb` | `LEGAL-COI-MOCK` | `application/pdf` | 1004 | `9224aef8e8bcc85c69c229ee32012f3a3aeca2ae8343243e875bcef8972df136` |
| `MOA_AOA` | [`mock-moa-aoa.pdf`](./mockups/mock-moa-aoa.pdf) | `cmxx3hakz0004139ae8hbtl6o` | `LEGAL-MOA-AOA-MOCK` | `application/pdf` | 987 | `5b768c46c1c1fa597cdad2bdb1b2917624f359c5a8b3c3a1835bcafbf07651a4` |
| `REGISTERED_OFFICE` | [`mock-registered-office.pdf`](./mockups/mock-registered-office.pdf) | `cmxx3hal40005139avixpemv4` | `LEGAL-OFFICE-MOCK` | `application/pdf` | 914 | `59f86fbb628c37a95b31215a91ec9c809e13d3872e68633df1a195490ddf4be6` |
| `BOARD_AUTHORITY` | [`mock-board-authority.pdf`](./mockups/mock-board-authority.pdf) | `cmxx3hal90006139at5y82a32` | `LEGAL-BOARD-AUTH-MOCK` | `application/pdf` | 989 | `91ed47597a7914cb6804f06f2c9029f9e0257047bb5e0d30ed3716298e1e27ef` |
| `DECLARATION_NDH4` | [`mock-ndh4-declaration.pdf`](./mockups/mock-ndh4-declaration.pdf) | `cmxx3halp0007139alw00sech` | `LEGAL-NDH4-MOCK` | `application/pdf` | 962 | `a706b01a8f0516a7ec03684f22d6d39afa82861d20367eaa956580e28347a119` |
| `DIRECTOR_PHOTO` | [`mock-director-photo.png`](./mockups/mock-director-photo.png) | `cmxx3halu0008139avnlssywg` | `LEGAL-DIRECTOR-PHOTO-MOCK` | `image/png` | 825 | `9a35c977c513f6dd49661579fbe56c8a2379c1c27003ec735511d024947d5686` |

---

## 7. Existing Linked Statutory Applicability Profile (Preserved)

| Field | Existing DB Value | Notes |
|---|---|---|
| Profile ID | `cmxoalp3d0002cfclm8mvpyc6` | `revision: 1`, `reviewStatus: APPROVED` |
| `legalName` | `Navodaya Nidhi Limited (Synthetic Sandbox)` | Matches Legal Identity Rev 1 above |
| `incorporationDate` | `2017-06-15` | Matches Legal Identity Rev 1 above |
| `cohort` | `COHORT_2014_2019` | Auto-derived from incorporation date |
| `declarationStatus` | `DECLARED` | Gazette ref `G.S.R. 258(E)` |
| `registeredState` / `District` | `Tamil Nadu` / `Chennai` | Matches Legal Identity Rev 1 above |
| `legalIdentityRevId` | `null` | Pre-existing row kept intact (not mutated). Create Applicability Rev 2 if linking explicitly to `cmxx3hamg0009139awggg7oh3`. |

---

## 8. Replacing Mockups With Real Company Data (Checklist)

1. Update **Company Setup → Company & Branches → Legal Company Profile** (`Edit company profile` modal) with real legal name, real CIN, address, email, and phone.
2. Upload real signed PDFs/photos via **Company Setup → Legal Identity** (never store real signed documents inside this Git repository — rule `NIDHI-4`):
   - Certificate of Incorporation (COI)
   - MOA & AOA (stamped copy)
   - Registered office utility bill / lease deed / NOC
   - Board resolution & authorized signatories list
   - Form NDH-4 filing / approval order (if applicable)
   - Director photos & DIN/KYC references
3. Submit a new `DRAFT` revision as **Maker** (`Rev 2+`) — existing approved `Rev 1` remains immutable for audit history.
4. Review and approve independently as **Checker** (cannot be the same user as Maker).

---

## 9. Phase 1 Section 02 — Statutory Rules & Applicability (`Rev 2 APPROVED`)

### Existing Pre-Seeded Rows Preserved
- `nidhi_company_applicability_profiles` **Rev 1** (`cmxoalp3d0002cfclm8mvpyc6`) kept untouched (immutable).
- `nidhi_regulatory_source_artifacts` **`SRC-ACT`** (`cmxx57vr6000si03zrvm9314q`) reviewed by independent Checker (`nidhi_checker`) from `PENDING_REVIEW` -> **`SIMULATION_REVIEWED`** (`verificationState: ARCHIVED_BYTES_VERIFIED`).

### New Applicability Revision (`Rev 2`, **CREATED & APPROVED**)

| Field | Value | Notes |
|---|---|---|
| Profile ID | `cmxx6181e000hop0iqc52pu65` | `revision: 2`, `reviewStatus: APPROVED` |
| `legalIdentityRevId` | `cmxx3hamg0009139awggg7oh3` | Explicitly linked to Legal Identity Rev 1 |
| `statutoryInputId` | `cmxx617zz0007op0i4vmkpfes` | Explicitly linked to Financials & Reserve Rev 2 |
| `legalName` / `incorporationDate` | `Navodaya Nidhi Limited (Synthetic Sandbox)` / `2017-06-15` | Aligned with Legal Identity Rev 1 |
| `cohort` | `COHORT_2014_2019` | Auto-derived from incorporation date |
| `declarationStatus` | `DECLARED` | Gazette `G.S.R. 258(E)` dated `2014-03-31` |
| `ndh4FilingRef` / `ndh4FiledAt` | `SRN-MOCK-NDH4-2019-001` / `2019-08-20` | Synthetic placeholder SRN |
| `commencementFilingRef` / Status | `SRN-MOCK-INC20A-2017-001` / `YES` | `commencementVerified: true` |
| `fitAndProperStatus` | `YES` | `fitAndProperVerified: true` |
| `threeProfitYearsStatus` | `YES` | `threeConsecutiveProfitYears: true` |
| `operatingStatus` | `SANDBOX_ACTIVE` | Unblocks Phase 1 Section 02 |
| `externalDepositRateCapPct` | `12.50%` | Ref `RBI-NBFC-SBR-DIR-2026` (`2026-04-01`..`2027-03-31`) |
| `professionalReviewStatus` | `SIMULATION_REVIEWED` | External CA/CS/Legal sign-off still pending before live |
| Evidence PDF | [`mock-applicability-bundle.pdf`](./mockups/mock-applicability-bundle.pdf) | Artifact `cmxx617wv0001op0ist6q7elv` (`1230` bytes) |
| SHA-256 | `6116e609259e2d51c34fc6363b8921393fa12f2d82a718b7b643732382590ace` | AES-256-GCM encrypted in `nidhi_encrypted_evidence` |

---

## 10. Phase 1 Section 03 — Audited Financial Inputs & NOF (`Rev 2 APPROVED`)

Existing row `cmxob8ahz000ocfclct4uyjx3` (`LEGACY_IMPORTED`, expired `2026-12-15`, no CA PDF) is preserved intact for history.

| Field | Value | Notes |
|---|---|---|
| Statutory Input ID | `cmxx617zz0007op0i4vmkpfes` | `revisionNumber: 2`, `reviewStatus: APPROVED` |
| Effective Period | `2026-04-01` to `2027-03-31` | Covers `2026-12-21` |
| Audited Statement Period | `2025-04-01` to `2026-03-31` | FY 2025–26 |
| Paid-Up Equity Share Capital | `₹10,00,000.00` | Preserved from existing row |
| Audited Free Reserves | `₹10,00,000.00` | Reconciles to existing NOF `₹20,00,000.00` |
| Accumulated Losses / Intangibles / Excluded | `₹0.00` / `₹0.00` / `₹0.00` | Zero deductions |
| **Net Owned Funds (`NOF-R11-V1`)** | **`₹20,00,000.00`** | Meets ₹20 Lakh minimum floor |
| **20x Statutory Deposit Ceiling** | **`₹4,00,00,000.00`** | `20 × ₹20,00,000.00` |
| Approved Internal Deposit Limit (`NidhiDepositLimits`) | **`₹2,50,00,000.00`** | `cmxx0sb09002410n0rhd3izku` (effective cap = min of 20x & internal limit) |
| Current Active Deposits (`3` FD + `4` RD) | `₹29,96,400.00` | Matches `nidhi_deposit_contributions` |
| **Remaining Deposit Headroom** | **`₹2,20,03,600.00`** | `₹2,50,00,000.00 − ₹29,96,400.00` (`exceeded: false`) |
| NPA Status / Gross / Provision | `KNOWN` / `₹0.00` / `₹0.00` | Explicit non-null values |
| Source Doc / CA / CS Refs | `CA-AUDIT-FY26-REV2` / `CA-ICAI-MOCK-512034` / `ACS-49218` | Aligned with Legal Identity Rev 1 CS |
| Evidence PDF | [`mock-ca-audited-nof.pdf`](./mockups/mock-ca-audited-nof.pdf) | Artifact `cmxx617x20002op0i1fmicayp` (`1332` bytes) |
| SHA-256 | `8c1756c3d7150d9e4ffa53ec389d74492e3f71af3b63efaff07f996685ed1168` | AES-256-GCM encrypted in `nidhi_encrypted_evidence` |

---

## 11. Phase 1 Section 04 — Working-Day Calendar & Rule 14 Reserve (`COMPLIANT`)

### Approved Working-Day Calendar (`nidhi_working_day_calendars`)
- ID: `cmxx617yz0005op0ixz4fkidq` (`yearMonth: 2026-10`, `calendarVersion: 1`, `status: APPROVED`)
- Last working day of 2nd preceding month (for `2026-12-21`): **`2026-10-30` (Friday)** (`22` Mon–Fri working days; Oct 31, 2026 is Saturday).
- Effective from `2026-10-01` (Maker: `nidhi_maker`, Checker: `nidhi_checker`).

### Unencumbered Liquid Reserve Items (`nidhi_reserve_investment_items`, linked to Stat Rev 2)

| Institution | Type | Reference | Owner Entity | Principal | Valuation → Maturity | Encumbrance | Status | Mockup PDF & Artifact ID |
|---|---|---|---|---:|---|---|---|---|
| State Bank of India (Synthetic Sandbox) | `FD_SCHEDULED_BANK` | `SBI-FD-R14-2026-001` | `Navodaya Nidhi Limited (Synthetic Sandbox)` | `₹3,50,000.00` | `2026-10-30` → `2027-10-30` | `UNENCUMBERED` | `INCLUDED` | [`mock-rule14-sbi-fd.pdf`](./mockups/mock-rule14-sbi-fd.pdf) (`cmxx617x70003op0iwgjah9qb`) |
| Reserve Bank of India (Retail Direct) | `GSEC_TREASURY` | `RBI-TBILL-2026-002` | `Navodaya Nidhi Limited (Synthetic Sandbox)` | `₹1,50,000.00` | `2026-10-30` → `2027-06-30` | `UNENCUMBERED` | `INCLUDED` | [`mock-rule14-rbi-tbill.pdf`](./mockups/mock-rule14-rbi-tbill.pdf) (`cmxx617xb0004op0iy2dl18zw`) |

### Reconciled Historical Ledger Coverage (`nidhi_ledger_days`)
- Branch `HO` (`cmxdaf53m00062e6mem2dwmil`) reconciled via `runAutoSubledgerReconciliation()` as `nidhi_checker` across all **11 historical financial-event dates** plus the Rule 14 reference date **`2026-10-30`** (`12` rows total, all **`held: false`**, `0` orphans, `0` mismatches):
  - `2025-10-09` (1 event), `2025-10-10` (1), `2025-10-13` (1), `2026-01-09` (1), `2026-04-01` (1), `2026-04-02` (2), `2026-04-03` (1), `2026-06-13` (1), `2026-06-22` (1), `2026-06-29` (1), `2026-07-16` (1), `2026-10-30` (0 events, reference snapshot).
- `computeCompanyDepositsAsOfDateInTx('2026-10-30')` returns `complete: true`, `incompleteReason: null`, `totalDepositsFormatted: "2996400.00"` (`7` active deposit accounts).

### Rule 14 Computation Summary (`evaluateRule14ReserveOutcome`)
- Reference date: **`2026-10-30`**
- Company-wide deposits on reference date: **`₹29,96,400.00`** (`complete: true`)
- Required minimum liquid reserve (10%): **`₹2,99,640.00`**
- Eligible unencumbered reserve held: **`₹5,00,000.00`**
- **Surplus:** **`+₹2,00,360.00`** (`shortfall: ₹0.00`, outcome: **`COMPLIANT`**)

---

## 12. Phase 1 Section 05 — Readiness & Handoff Verification (`4/4 PASS`)

Verified using live `computeCompanyDepositsAsOfDateInTx()`, `computeDepositCapacityPaise()`, `evaluateReserveInvestmentSchedule()`, `evaluateRule14ReserveOutcome()`, and `computePhase1ReadinessProjection()` against `nidhi_sandbox_local` (`2026-12-21`):

| Section | Approval | Evaluation | Revision | Observed | Blockers |
|---|---|---|---|---|---|
| `01_LEGAL_IDENTITY` | `APPROVED` | `PASS` | `Rev 1` | `Navodaya Nidhi Limited (Synthetic Sandbox) (U65999TN2017PLN001234)` | `[]` |
| `02_STATUTORY_APPLICABILITY` | `APPROVED` | `PASS` | `Rev 2` | `COHORT_2014_2019 · DECLARED · Rate 12.50%` | `[]` |
| `03_FINANCIAL_NOF` | `APPROVED` | `PASS` | `Rev 2` | `NOF ₹2000000.00 · Headroom ₹22003600.00` | `[]` |
| `04_RULE14_RESERVE` | `APPROVED` | `PASS` | `Cal v1` | `Ref 2026-10-30 · Eligible ₹500000.00 / Req ₹299640.00` | `[]` |
| **Overall** | — | **`READY_FOR_NEXT_PHASE`** | **`4 / 4`** | Production stays **`NOT_AUTHORIZED`** (`false`) | `[]` |

---

## 13. UI/Workflow Gaps Discovered During Phase 1 Audit

1. **Resolved — `Phase1Section02Applicability.tsx` & `lib/nidhi/phase1Setup.ts`:** `getPhase1SetupOverview()` now selects and returns all real `NidhiRegulatorySourceArtifact` DB metadata fields (`language`, `publicationDate`, `finalUrl`, `httpStatus`, `retrievedAt`, `contentType`, `byteLength`, `pageCount`, `verifiedPagesJson`, `reviewerRole`, `reviewedAt`, `reviewNotes`, `sourceCategory`) and `Phase1Section02Applicability.tsx` passes `sourceArtifacts` straight through with zero fabricated placeholder metadata.
2. **Resolved — `Phase1Section04Reserve.tsx` & `lib/nidhi/phase1Calculators.ts`:** `ownerEntityName` now defaults to `approvedLegal?.legalName ?? data.tenant.name`; `valuationDate` defaults to `calendarResolution.referenceDateIso ?? businessDate`; `calLastWorkingDay` computes the real last weekday via `deriveLastWeekdayOfMonth()`; hardcoded `'2027-03-31'`, `'RULE14-RESERVE-SCHEDULE'`, `'FINANCE-REVIEWER'`, and all 4 inline `style={{ ... }}` attributes were removed.
3. **Resolved — Shared revision flow (`Phase1Section03FinancialNof.tsx` + `Phase1Section04Reserve.tsx`):** Both sections now seed from `draftStat ?? pendingStat ?? approvedStat ?? statutoryInputs[0]` so edits never drop the other section's fields, display a localized warning notice when a `SUBMITTED` revision is awaiting Checker review, derive default fiscal end dates via `deriveDefaultFiscalPeriodEnd()`, track `editingStatId` safely on save/submit, and prompt Maker to complete Section 3 (with a jump button to `P1-S08`) instead of substituting fake fallback strings.
4. **Live Playwright CLI login:** `playwright-cli` opened `http://localhost:3000/nidhi/login` cleanly; driving form submissions through the browser requires local `nidhi_maker` and `nidhi_checker` passwords (not reset without explicit confirmation).

---

## 14. Phase 2 — Operational Infrastructure Setup (`READY_FOR_NEXT_PHASE`, `3 / 3 PASS`)

All Phase 2 inputs and independent approvals were executed end-to-end via Playwright CLI (`nidhi_maker` -> `nidhi_checker`) on `2026-12-21` in `nidhi_sandbox_local`.

### Before / After Overview Screenshots
- Before: [`screenshots/phase2/p2-00-overview-before.png`](./screenshots/phase2/p2-00-overview-before.png)
- Complete (`3 of 3 Steps Completed`, `READY_FOR_NEXT_PHASE`, `BANK_READY`, `CASH_READY`, `0 awaiting review · 20 total tasks`): [`screenshots/phase2/p2-07-overview-complete.png`](./screenshots/phase2/p2-07-overview-complete.png)

### Supporting Mockup PDFs (`./mockups/`)
- Branch Limits Memo: [`mock-p2-branch-limits-memo.pdf`](./mockups/mock-p2-branch-limits-memo.pdf)
- House Bank Mandate: [`mock-p2-house-bank-mandate.pdf`](./mockups/mock-p2-house-bank-mandate.pdf)
- Opening Balances Trial Balance: [`mock-p2-opening-balances-tb.pdf`](./mockups/mock-p2-opening-balances-tb.pdf)
- Share Policy Board Resolution: [`mock-p2-share-policy-resolution.pdf`](./mockups/mock-p2-share-policy-resolution.pdf)
- Authorized Capital SH-7 Filing: [`mock-p2-auth-capital-sh7.pdf`](./mockups/mock-p2-auth-capital-sh7.pdf)

### Created & Approved Phase 2 Records

| Item | Record ID | Key Values | Status | Screenshots |
|---|---|---|---|---|
| Missing Income CoA Account | `cmxx8nae200eni03zw8ze642b` | Code `4110` · `Loan Penalty & Premature Charge Income` · `classType: income` | `isActive: true` | [`p2-00b-coa-income-account-input.png`](./screenshots/phase2/p2-00b-coa-income-account-input.png) |
| Branch Limit Revision (`P2-S05`) | `cmxx8el7i009ki03zwcwts480` | `acceptDeposit` · `BANK` · `PRINCIPAL` · Per-txn `₹50,000.00` · Daily `₹1,00,000.00` · Ref `BR-LIM-MEMO-FY26-001` | `APPROVED` | [`p2-01-sec05-limits-input.png`](./screenshots/phase2/p2-01-sec05-limits-input.png), [`p2-06a-checker-limits.png`](./screenshots/phase2/p2-06a-checker-limits.png) |
| House Bank (`P2-S08`) | `cmxx8ozva00f3i03zww2biilb` | `State Bank of India XXXXXXXX0301` · IFSC `SBIN0000800` · Ledger `cmxdaf5t1000s2e6m5pffqx30` · Opening `₹0.00` | `isActive: true` | [`p2-02-sec06-bank-input.png`](./screenshots/phase2/p2-02-sec06-bank-input.png), [`p2-06b-checker-bank.png`](./screenshots/phase2/p2-06b-checker-bank.png) |
| Opening Balance Snapshot (`P2-S09`) | `cmxx8icf800b1i03zir26dau0` | `CUTOVER-2026-12-21` · Mode `ZERO_BALANCE` · Debit `₹0.00` / Credit `₹0.00` · `balanced: true` | `APPROVED` | [`p2-03b-sec06-coa-opening-input.png`](./screenshots/phase2/p2-03b-sec06-coa-opening-input.png), [`p2-06e-checker-opening.png`](./screenshots/phase2/p2-06e-checker-opening.png) |
| Teller Session (`P2-S10`) | `cmxx8ilvv00bai03zjncbu5h4` | Business Date `2026-12-21` · Cash Account `cmxx8ilvn00b9i03zjv07mcic` · Opening `₹0.00` | `OPEN` | [`p2-04-sec06-teller-input.png`](./screenshots/phase2/p2-04-sec06-teller-input.png) |
| Share Policy Terms (preserved) | `cmxlgfi1m0000aiy2iahmb70u` | Rev 1 · Nominal `₹10.00` · Admission `0` · FD `10` · RD `10` · Savings `1` · Min Age `18` | `APPROVED` | — |
| Authorized Capital Ceiling (`P2-S14`) | `cmxx8iukj00bji03zjuxcgjwa` | `500000` shares × `₹10.00` = `₹50,00,000.00` · Ref `MCA-SH7-MOCK-2026-01` (`nidhi_authorized_capital`) | `approved` | [`p2-05-sec07-capital-input.png`](./screenshots/phase2/p2-05-sec07-capital-input.png), [`p2-06d-checker-capital.png`](./screenshots/phase2/p2-06d-checker-capital.png) |

> Existing preserved sandbox bank accounts: `cmxdaf5vm00202e6mwp15kv9n` (`Nidhi Sandbox Settlement Bank`) and `cmxlqg3yk000vwr1i8yyvqej6` (`Sandbox Share Clearing GE9P0V74`).

### All 17 Canonical COA Role Mappings (`nidhi_coa_role_mappings`, `17 / 17 APPROVED`)

Screenshots: [`p2-03a-sec06-coa-input.png`](./screenshots/phase2/p2-03a-sec06-coa-input.png), [`p2-06c-checker-coa.png`](./screenshots/phase2/p2-06c-checker-coa.png).

| Canonical Role Key | Mapping ID | Mapped Account | Status |
|---|---|---|---|
| `agent_cash` | `cmxx8g3ka00a9i03zkakgpoi2` | `1102` Nidhi Agent Field Cash | `APPROVED` |
| `bank_account` | `cmxx8fjvc00a5i03zut8w9mxp` | `1201` Nidhi Settlement Bank Account | `APPROVED` |
| `branch_cash` | `cmxx8fr5800a7i03z4rhsw9ze` | `1101` Nidhi Branch Cash | `APPROVED` |
| `fd_liability` | `cmxx8gsxo00aji03zwgzqhdbs` | `2110` Member Fixed Deposit Liability | `APPROVED` |
| `interbranch_clearing` | `cmxx8hypk00axi03zbfwu12l6` | `1390` Nidhi Interbranch Clearing | `APPROVED` |
| `interest_expense` | `cmxx8i6tb00azi03zx9u268yh` | `5110` Member Deposit Interest Expense | `APPROVED` |
| `interest_payable` | `cmxx8hcug00api03za72287ry` | `2130` Deposit Interest Payable | `APPROVED` |
| `loan_interest_receivable` | `cmxx8gd9500adi03zm3hl13bk` | `1320` Nidhi Secured Loan Interest Receivable | `APPROVED` |
| `loan_receivable` | `cmxx8g6js00abi03zh1c4te17` | `1310` Nidhi Secured Loan Principal Receivable | `APPROVED` |
| `matured_payable` | `cmxx8hlnw00ari03zqoanhpwa` | `2140` Matured Deposit Payable | `APPROVED` |
| `penalty_income` | `cmxx8njew00exi03zzeh6pacu` | `4110` Loan Penalty & Premature Charge Income | `APPROVED` |
| `rd_liability` | `cmxx8gzl900ali03zfkul9ivh` | `2120` Member Recurring Deposit Liability | `APPROVED` |
| `savings_liability` | `cmxx8h7qp00ani03zsrr7m6mf` | `2125` Member Savings Deposit Liability | `APPROVED` |
| `share_capital` | `cmxx8gql900ahi03zw9ov5jy5` | `3110` Member Paid-Up Share Capital | `APPROVED` |
| `share_subscription_pending` | `cmxx8gmk000afi03zcdjq6xx1` | `2170` Share Subscription Pending Allotment | `APPROVED` |
| `tds_payable` | `cmxx8hwge00avi03zshg3sqol` | `2210` TDS Withholding Payable | `APPROVED` |
| `unclaimed_payable` | `cmxx8hreb00ati03z17otyiw8` | `2150` Unclaimed Matured Deposit Payable | `APPROVED` |

### Phase 2 Readiness Summary
- Overall status: **`READY_FOR_NEXT_PHASE`** (`3 of 3 Steps Completed`, `0 awaiting review · 20 total tasks`)
- Card 1 (`Branches & Staff`): **`PASS`** (`REG_OFFICE_OK`)
- Card 2 (`House Banks, COA, Opening Cutover & Teller`): **`PASS`** (`BANK_READY`, `CASH_READY`)
- Card 3 (`Membership, Share Terms & Authorized Capital`): **`PASS`**

---

## 15. Phase 3 — Financial Policies Setup (`READY_FOR_PHASE_4`, `4 / 4 ACTIVE`)

All Phase 3 policies were executed and independently approved via Playwright CLI (`nidhi_maker` -> `nidhi_checker`) with zero console errors.

### Before / After Overview Screenshots
- Before: [`screenshots/phase3/p3-00-overview-before.png`](./screenshots/phase3/p3-00-overview-before.png)
- Complete (`READY_FOR_PHASE_4`, all 4 cards `ACTIVE`): [`screenshots/phase3/p3-06-overview-complete.png`](./screenshots/phase3/p3-06-overview-complete.png)

### Supporting Mockup PDFs (`./mockups/`)
- Deposit Limits Board Resolution: [`mock-p3-deposit-limits-resolution.pdf`](./mockups/mock-p3-deposit-limits-resolution.pdf)
- Tax CA Opinion: [`mock-p3-tax-ca-opinion.pdf`](./mockups/mock-p3-tax-ca-opinion.pdf)
- Premature Closure Policy Resolution: [`mock-p3-closure-policy-resolution.pdf`](./mockups/mock-p3-closure-policy-resolution.pdf)
- Disclosure Templates Sign-off: [`mock-p3-disclosure-templates-signoff.pdf`](./mockups/mock-p3-disclosure-templates-signoff.pdf)

### Approved Phase 3 Policy Records

| Section | Record ID | Code / Key | Key Terms | Status | Screenshots |
|---|---|---|---|---|---|
| Card 1: Deposit Limits | `cmxx0sayn001z10n0q6kxpc08` (Limits `cmxx0sb09002410n0rhd3izku`) | `Rev v3` | Cap `₹2,50,00,000.00` · Headroom `₹2,20,03,600.00` · Max rate `11.50%` · FD `>= 6m` · RD `>= 12m` · Max `60m` | `ACTIVE` | [`p3-01-limits-active.png`](./screenshots/phase3/p3-01-limits-active.png) |
| Card 2: Withholding Tax | `cmxx8ks3r00cli03zx5rlsql2` | `tax-2026-res` | `ITA_2025` · Section `393` · `FY_2026_27` · Threshold `₹40,000.00` · Rate `10.00%` / No-PAN `20.00%` · Scope `FD`, `RD` · Ref `TAX-OP-FY26-001` | `APPROVED` | [`p3-02-tax-input.png`](./screenshots/phase3/p3-02-tax-input.png), [`p3-05a-checker-tax-approval.png`](./screenshots/phase3/p3-05a-checker-tax-approval.png) |
| Card 3: Premature Closure (FD) | `cmxx8l0k800cyi03zlh6gwqkj` | `cls-fd-rule13-6` | `FD` · `EXACT_CALENDAR_MONTH` · Lock-in `3m` · No interest `< 6m` · Penalty `2.00%` · `2026-04-01`..`2030-12-31` | `ACTIVE` | [`p3-03a-closure-fd-input.png`](./screenshots/phase3/p3-03a-closure-fd-input.png), [`p3-05b-checker-closure-approval.png`](./screenshots/phase3/p3-05b-checker-closure-approval.png) |
| Card 3: Premature Closure (RD) | `cmxx8l4b500d4i03zh3dq0r32` | `cls-rd-rule13-6` | `RD` · `EXACT_CALENDAR_MONTH` · Lock-in `3m` · No interest `< 6m` · Penalty `2.00%` · Elapsed `6–12m: 8.00%`, `13–36m: 9.00%` | `ACTIVE` | [`p3-03b-closure-rd-input.png`](./screenshots/phase3/p3-03b-closure-rd-input.png), [`p3-05b-checker-closure-approval.png`](./screenshots/phase3/p3-05b-checker-closure-approval.png) |
| Card 4: Disclosures (`5 / 5`) | `cmxx8lcy400dhi03zq329iw6f` | `disc-all-application` | Category `APPLICATION` · Lang `en` · Ver `1` | `ACTIVE` | [`p3-04-disclosures-input.png`](./screenshots/phase3/p3-04-disclosures-input.png), [`p3-05c-checker-disclosures-approval.png`](./screenshots/phase3/p3-05c-checker-disclosures-approval.png) |
| Card 4: Disclosures | `cmxx8lxqe00dxi03z05bh5q88` | `disc-all-certificate` | Category `CERTIFICATE` · Lang `en` · Ver `1` | `ACTIVE` | Same |
| Card 4: Disclosures | `cmxx8lnq100dpi03z3o94hcyl` | `disc-all-disclosures` | Category `DISCLOSURES` · Lang `en` · Ver `1` | `ACTIVE` | Same |
| Card 4: Disclosures | `cmxx8lsj400dti03zoyk6rafw` | `disc-all-receipt` | Category `RECEIPT` · Lang `en` · Ver `1` | `ACTIVE` | Same |
| Card 4: Disclosures | `cmxx8limh00dli03zlonewgjs` | `disc-all-terms` | Category `TERMS` · Lang `en` · Ver `1` | `ACTIVE` | Same |

> Historical pre-existing deposit limit revisions preserved: `cmxobfl2m0010cfclf6k36av7` (`Rev 1 RETURNED`), `cmxobjezz001qcfcl7xn4r1z6` (`Rev 2 ACTIVE`, `₹25,00,000.00`).

---

## 16. Phase 4 — Financial Products & Account Lifecycle (`4 / 4 SANDBOX_READY`, `0` Open Blockers)

### Before / After Overview Screenshots
- Before: [`screenshots/phase4/p4-00-overview-before.png`](./screenshots/phase4/p4-00-overview-before.png)
- Complete (`4 / 4 SANDBOX_READY`, `0 Open Blockers`, `Production Execution: FALSE (NO-GO)`): [`screenshots/phase4/p4-05-overview-complete.png`](./screenshots/phase4/p4-05-overview-complete.png)

### Supporting Mockup PDFs (`./mockups/`)
- FD Scheme Circular: [`mock-p4-fd-scheme-circular.pdf`](./mockups/mock-p4-fd-scheme-circular.pdf)
- RD Scheme Circular: [`mock-p4-rd-scheme-circular.pdf`](./mockups/mock-p4-rd-scheme-circular.pdf)
- Savings Scheme Circular: [`mock-p4-savings-scheme-circular.pdf`](./mockups/mock-p4-savings-scheme-circular.pdf)
- Secured Lending Scheme Circular: [`mock-p4-lending-scheme-circular.pdf`](./mockups/mock-p4-lending-scheme-circular.pdf) (`SHA-256: 241ccdfd8bd1581b4bba0319aa7ecb870d260ac8e334e481e825882a60d4df26`)

### Active Product Schemes

| Product | Record ID | Code | Key Terms | Status | Maker / Checker Screenshots |
|---|---|---|---|---|---|
| **FD** (existing) | `cmxoc1z76002wcfcls3uj6uee` | `v1` | `Monthly Income Fixed Deposit` · `₹1,000`–`₹5,00,000` · `12–36m` · `SIMPLE_ACTUAL_365` (`2` active versions, `3` accounts) | `APPROVED` / `SANDBOX_READY` | — |
| **RD** (existing) | `cmxodo1l80044cfclk7q3nbc2` | `v1` | `Standard Recurring Deposit` · `₹1,000`–`₹5,00,000` · `12–36m` · `MONTHLY` (`2` active versions, `4` accounts) | `APPROVED` / `SANDBOX_READY` | — |
| **SAVINGS** (new) | `cmxx91hfj00hei03zlcpde0k6` | `sav-std-01` | `Member Regular Savings` · `4.00%` p.a. (`DAILY_CLEARED`, `ACTUAL_365`) · Min open `₹500.00` · Min bal `₹200.00` · `2026-12-21`..`2028-12-31` | `ACTIVE` / `SANDBOX_READY` | [`p4-01-savings-scheme-input.png`](./screenshots/phase4/p4-01-savings-scheme-input.png), [`p4-02-savings-checker-approval.png`](./screenshots/phase4/p4-02-savings-checker-approval.png) |
| **LENDING** (new) | `cmxx987vz00imi03zpy7g4sd7` | `lon-gold-01` | `Standard Gold Secured Loan` · `GOLD` (Terms `cmxdaf5v1001q2e6mo2f6xfin`) · `₹10,000`–`₹5,00,000` · `3–12m` · `14.50%` `REDUCING_BALANCE_EQUAL_MONTH` · Max LTV `75.00%` · Allocation `CHARGES -> INTEREST -> PRINCIPAL` | `ACTIVE` / `SANDBOX_READY` | [`p4-03-lending-scheme-submit.png`](./screenshots/phase4/p4-03-lending-scheme-submit.png), [`p4-04-lending-checker-approval.png`](./screenshots/phase4/p4-04-lending-checker-approval.png) |

> Two pre-existing `DRAFT` `NidhiDepositProductVersion` rows (`cmxx0sb3a002810n0eqa8myat`, `cmxx0sbcj002i10n0tncunkdr`) were preserved untouched.

### Phase 4 Live Readiness Matrix (`p4-05-overview-complete.yml`)

| Product | Active Versions | Active Accounts | Status | Publication Ready | Origination Ready | Servicing Ready | Production Execution |
|---|---:|---:|---|---|---|---|---|
| `FD` | `2` | `3` | `SANDBOX_READY` | `YES` | `YES` | `YES` | `FALSE (NO-GO)` |
| `RD` | `2` | `4` | `SANDBOX_READY` | `YES` | `YES` | `YES` | `FALSE (NO-GO)` |
| `SAVINGS` | `1` | `0` | `SANDBOX_READY` | `YES` | `YES` | `YES` | `FALSE (NO-GO)` |
| `LENDING` | `1` | `5` | `SANDBOX_READY` | `YES` | `YES` | `YES` | `FALSE (NO-GO)` |

> Overall Open Blockers: **`0`**. Production financial execution remains strictly disabled (**`FALSE (NO-GO)`**).

---

## 17. Defects & Gaps Discovered During Phase 2–4 Playwright CLI Testing

### Fixed Backend Bugs
1. **FIXED — `lib/nidhi/deposits/policyRevisions.ts` (Rule 14 calendar date mismatch):** Previously called `computeRule14ReferenceDate()` (`2026-10-31`, Saturday) instead of honoring the approved `NidhiWorkingDayCalendar` (`2026-10-30`, Friday), causing Phase 3 Card 1 (`HELD_RESERVE_DEFICIT`) and Phase 4 FD/RD/Savings readiness to fail. Fixed by querying approved `NidhiWorkingDayCalendar` rows and resolving via `deriveRule14ReferenceFromCalendars()` (with fallback to `computeRule14ReferenceDate()`). Verified: `Rule 14: ACTIVE` and Phase 3 Card 1 `ACTIVE`.
2. **FIXED — `app/api/nidhi/customer/lending/route.ts` (Zod v4 duplicate discriminator crash + Maker `SUBMIT` role gate):**
   - `commandSchema` placed both `proposeLoanSchemeFlatSchema` and nested `proposeLoanScheme` inside `z.discriminatedUnion('command', [...])`, causing Zod v4 to throw `Duplicate discriminator value "proposeLoanScheme"` (HTTP `500` empty body on every `POST /api/nidhi/customer/lending` request). Fixed by wrapping `z.union([discriminatedCommandSchema, proposeLoanSchemeFlatSchema])`.
   - The early role guard rejected `reviewCanonicalLoanScheme` when `role === 'maker'` because it was absent from `MAKER_COMMANDS`, blocking `decision: 'SUBMIT'` with `403 NIDHI_POLICY_AUTHORITY_DENIED`. Fixed by checking `expectedRole = input.decision === 'SUBMIT' ? 'maker' : 'checker'` before the fallback guard.
   - Verified: ESLint `0` errors, `test:nidhi-gates` `140/140`, `test:calc-run` `185/185`, live `saveCanonicalLoanSchemeDraft` HTTP `200`, UI Maker `Submit` and Checker `Approve` succeeded.

### Open UI / Seed Defects Logged (Not Modified in This Run)
3. **Phase 2 & 3 double `??branch=` query strings** on action links (e.g., `/nidhi/app/accounting??branch=...&tab=bank`, observed in `p2-s08`, `p2-s11`, `p2-s12`, `p2-s14`, and `p3-closure` snapshots).
4. **Phase 3 `Setup Summary` ring displays `"0 of 4 Steps Completed"`** even when all 4 cards are `ACTIVE` and overall status is `READY_FOR_PHASE_4`.
5. **Phase 4 Lending link mismatch:** Phase 4 links to `/nidhi/app/lending?tab=schemes`, which lands on the default `Active secured loans` tab (`CustomerLendingClient.tsx` checks `tab === 'terms'`).
6. **Phase 4 missing canonical Loan Scheme draft UI form:** `CustomerLendingClient.tsx` provides `Submit`/`Approve` buttons for `canonicalLoanSchemes` (`NidhiLoanSchemeVersion`) and the API exposes `saveCanonicalLoanSchemeDraft`, but no UI form currently calls `saveCanonicalLoanSchemeDraft` (`proposeLoanScheme` writes to legacy `AppSetting` instead). For this example, `lon-gold-01` draft was created via authenticated Maker `fetch('/api/nidhi/customer/lending')` and then submitted/approved through the UI.
7. **Missing `income` COA seed account in fresh sandbox DB:** `REQUIRED_COA_ROLE_CATALOGUE` requires `penalty_income` (`classType: 'income'`), which required manually creating account `4110` (`Loan Penalty & Premature Charge Income`) via Accounting > Vouchers `"Add CoA account"`.
8. **Phase 2 `P2-S09` pagination:** Checker must paginate past row 15 (`Showing 1–15 of 20`) to approve remaining COA role mappings and the `Opening Balance Cutover Snapshot` (`Approve & Post Once`).
9. **Observation on `nidhi_authorized_capital` approval payload (`cmxx8iukj00bji03zjuxcgjwa`):** The Phase 2 UI form submitted a placeholder `evidenceHash` (`aaaa...`) inside `reviewNote`; the real mockup PDF [`mock-p2-auth-capital-sh7.pdf`](./mockups/mock-p2-auth-capital-sh7.pdf) should be wired to server-computed `resolveServerEvidenceHash` when hardening Phase 2 forms.

---

## 18. Phase 5 — 13-Gate Readiness, Release Manifest & UAT Evidence (`13 / 13 EFFECTIVE`)

All Gate 12 collateral intake/dual-custody steps and Phase 5 verification/release steps were executed end-to-end via Playwright CLI (`nidhi_maker` -> `nidhi_checker`) on `2026-12-21` in `nidhi_sandbox_local`.

| Artifact | DB Record ID | Summary | Status | Screenshot(s) |
|---|---|---|---|---|
| Gold Collateral Valuation & Dual Custody (Gate 12) | `cmxxezmtw003w1bwk006lwbit` | `GLD-SBX-P5-001` · `GOLD` · Gross/Eligible `₹92,300.00` (Max LTV `₹73,840.00`) · Vault `HO-VAULT-A1` · Dual custody accepted by `nidhi_checker` | `ACTIVE` / `IN_CUSTODY` | [`p5-01-lending-valuation-maker.png`](./screenshots/phase5/p5-01-lending-valuation-maker.png), [`p5-02-lending-custody-checker.png`](./screenshots/phase5/p5-02-lending-custody-checker.png) |
| 13-Gate Readiness & Blocker Sync | — | `13 / 13 EFFECTIVE` (`100%`) · Gate 4 (`Makers=1, Checkers=1`) & Gate 12 (`Valuations=1, CustodyEvents=1, LoanSchemes=1`) passing · Open Blockers: `0` · Unknown Intents: `0` | `EFFECTIVE` | [`p5-03-readiness-13-of-13.png`](./screenshots/phase5/p5-03-readiness-13-of-13.png) |
| UAT Evidence Record (`P5-S05`) | `cmxxf2tfn005f1bwkojl9eo0a` | `P5-14-AC01A` / `J01` · Digest `d846a3568cabe6a242e1bc2802062d04c304344a7eccc8d4713d71bf72d1dac4` | `PASS` | [`p5-04-uat-evidence.png`](./screenshots/phase5/p5-04-uat-evidence.png) |
| Release Manifest (`P5-S04`) | `cmxxf31xe005v1bwks5kp2fnx` | `SBX-REL-CMXDAF53 (rev 1)` · `LOCAL_ONLY` · Digest `a1e20147743eea3fddefdc5d65a5b3d828f03d8f4b09bf2e1dbecf0b718a9cbf` · `productionAuthorized: false` | `APPROVED_SCOPED` (`NO-GO`) | [`p5-05-manifest-submitted.png`](./screenshots/phase5/p5-05-manifest-submitted.png), [`p5-06-manifest-approved.png`](./screenshots/phase5/p5-06-manifest-approved.png) |

> Phase 4 tab navigation (`Scheme Catalogue` & `Release Manifest`) also verified in [`p4-tabs-catalogue.png`](./screenshots/phase5/p4-tabs-catalogue.png) and [`p4-tabs-manifest.png`](./screenshots/phase5/p4-tabs-manifest.png). Local sandbox credentials saved in gitignored `nidhi-sandbox-credentials.txt`.

---

## 19. Next Sections To Fill (Living Setup Log)

- [x] **Stage 0 — Company Profile, Head Office & Staff Authority** (documented above)
- [x] **Phase 1 Section 01 — Legal Identity & Evidence** (`Rev 1 APPROVED`)
- [x] **Phase 1 Section 02 — Statutory Applicability Profile** (`Rev 2 APPROVED`, `SRC-ACT` `SIMULATION_REVIEWED`)
- [x] **Phase 1 Section 03 — Audited Financials & NOF** (`Rev 2 APPROVED`, `NOF ₹20,00,000.00`, `Effective Cap ₹2,50,00,000.00`, `Headroom ₹2,20,03,600.00`)
- [x] **Phase 1 Section 04 — Working-Day Calendar, Historical Ledger Days & Rule 14 Reserve** (`2026-10 v1 APPROVED`, `12` reconciled `nidhi_ledger_days` rows `held: false`, `complete: true`, `₹5,00,000.00 / ₹2,99,640.00`, `COMPLIANT`)
- [x] **Phase 1 Section 05 — Readiness & Handoff** (`4/4 PASS`, `READY_FOR_NEXT_PHASE`)
- [x] **Phase 2 — Operational Infrastructure** (`3/3 PASS`, `READY_FOR_NEXT_PHASE`, `BANK_READY`, `CASH_READY`, `17/17` COA roles, `CUTOVER-2026-12-21`, `₹50L` authorized capital)
- [x] **Phase 3 — Financial Policies** (`4/4 ACTIVE`, `READY_FOR_PHASE_4`, Deposit Limits `Rev v3`, `tax-2026-res`, `cls-fd-rule13-6`, `cls-rd-rule13-6`, `5/5` Disclosures)
- [x] **Phase 4 — Product Schemes** (`4/4 SANDBOX_READY`, `0` Open Blockers, FD `v1`, RD `v1`, `sav-std-01`, `lon-gold-01`; Production Execution `FALSE (NO-GO)`)
- [x] **Phase 5 — 13-Gate Readiness, Release Manifest & UAT Evidence** (`13/13 EFFECTIVE`, `0` Open Blockers, `GLD-SBX-P5-001` `IN_CUSTODY`, `P5-14-AC01A` `PASS`, `SBX-REL-CMXDAF53` `APPROVED_SCOPED`; Production Execution `FALSE (NO-GO)`)
