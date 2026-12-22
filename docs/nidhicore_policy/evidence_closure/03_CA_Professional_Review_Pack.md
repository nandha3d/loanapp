# Deliverable 3 — Chartered Accountant (CA) Professional Review Pack

**Status:** **PENDING EXTERNAL CA SIGN-OFF** (no genuine CA signature recorded; sandbox user `nidhi_ca` is marked `SYNTHETIC` and blocked in production mode).  
**Authorized Reviewer Role:** `chartered_accountant` (`ICAI` verified credential required in production).  
**Prohibited Actions (Enforced in Code):** Upload regulatory source (`Maker` only), statutory verification (`CS` only), legal interpretation (`Legal` only), internal policy approval (`Checker` only), policy activation (`Owner/Admin` only), override statutory restriction (`NO`), modify historical decisions (`NO`).

## 1. Scope of CA Review (`FINANCIAL_VERIFICATION`)

1. **Financial Regulatory Source:**
   - `SRC-RBI`: RBI Master Direction — NBFC Acceptance of Public Deposits (`id=12958`, referenced under Nidhi Rules 2014 r.13(5)). Currently `OK_HTML_200` (not yet PDF-archived). Maker must upload official PDF before CA certifies.
2. **Audited Financial Inputs & NOF (`NOF-R11-V1`):**
   - Paid-up equity share capital, free reserves, accumulated losses, intangible assets, audited deposit total, audited statement date, and resulting **Net Owned Funds (NOF)** and **20:1 deposit liability ceiling** (`N04`).
3. **Rule 14 Unencumbered Term Deposit Reserve (`N07`):**
   - Historical deposit balance on last working day of the second preceding month (`deriveRule14ReferenceFromCalendars`), verified `>= 10%` unencumbered scheduled commercial bank / Post Office term deposits.
4. **Rate, Tax & Provisioning Controls (`N05`, `N08`, `N10`, `N12`):**
   - FD/RD ceiling (`<=` operative RBI NBFC ceiling), Savings interest cap (`<=` nationalised bank savings rate + 2%), loan spread ceiling (`<= 7.5%` above highest deposit rate), TDS/withholding rules (`ITA_1961` pre-2026-04-01 vs `ITA_2025` Sec 393 from 2026-04-01), dividend cap (`<= 25%`), and mortgage/jewel NPA provisioning schedules.

## 2. Sign-Off Checklist (To Be Completed by External Practicing CA)

| Item | Artifact / Revision | Check | Reviewer Decision (`APPROVE / RETURN / REJECT`) | ICAI Membership / UDIN Ref | Date |
|---|---|---|---|---|---|
| `CA-01` | `SRC-RBI` archived PDF bytes & SHA-256 | Verify latest operative NBFC deposit ceiling & effective date | PENDING | _Required externally_ | _Pending_ |
| `CA-02` | `NidhiStatutoryInput` (latest revision) | Verify audited NOF components & 20:1 deposit ceiling | PENDING | _Required externally_ | _Pending_ |
| `CA-03` | `NidhiStatutoryReserveItem` (Rule 14) | Verify unencumbered status, maturity, bank/PO receipts & 10% ratio | PENDING | _Required externally_ | _Pending_ |
| `CA-04` | `NidhiWithholdingPolicy` (`ITA_1961` / `ITA_2025`) | Verify PAN aggregation, threshold, rate, and effective window | PENDING | _Required externally_ | _Pending_ |
| `CA-05` | `N05` / `N10` / `N12` calculation traces | Verify RD actual/365 vs equal-month parity, loan spread, and NPA bands | PENDING | _Required externally_ | _Pending_ |

## 3. Sandbox Access Reference
- Synthetic sandbox account: `nidhi_ca` (stored only in gitignored `nidhi-sandbox-credentials.txt`, `credentialStatus: SYNTHETIC`).
- In production mode (`NIDHI_PRODUCTION_FINANCIAL_EXECUTION=true`), `SYNTHETIC` credentials are rejected (`NIDHI_SYNTHETIC_CREDENTIAL_BLOCKED_IN_PROD`).
