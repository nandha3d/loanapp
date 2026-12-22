# Deliverable 1 — Official Regulatory Source Inventory and Archive Verification Register

**Date:** 22 December 2026  
**Environment:** Local sandbox (`nidhi_sandbox_local`, `localhost:3307`)  
**Release stance:** Technical archive probe completed. **Professional verification strictly PENDING.** No self-approval performed.

## 1. Live Probe & Archive Register (All 13 Catalogued Sources + SRC-ACT Candidate)

Probed over HTTPS with default Node.js TLS verification (never disabled globally). Only verified `%PDF-` bytes are archived encrypted into `NidhiRegulatorySourceArtifact` with `reviewState: 'PENDING_REVIEW'`.

| Source Code | Title | Category | Original URL | Live Probe (2026-12-22) | HTTP / Bytes | SHA-256 (Observed) | Archive Status in `nidhi_sandbox_local` | Professional Verification |
|---|---|---|---|---|---|---|---|---|
| `SRC-ACT` | Companies Act, 2013 — s.406 | `LEGAL` | `https://www.indiacode.nic.in/handle/123456789/2114` | `REDIRECTED_HOMEPAGE` -> `https://indiacode.gov.in/` | `200` / `6,818` HTML | `ff3cc0f5...fa4a6c` | Legacy rev 1 present (`cmxx57vr6000si03zrvm9314q`, `1,159,609` bytes, `SIMULATION_REVIEWED` — **preserved, synthetic**) | **PENDING (CS)** |
| `SRC-ACT` (candidate) | Companies Act, 2013 (owner candidate) | `LEGAL` | `https://indiacode.gov.in/act/f5bbbf6b-4247-400f-80fa-38c605132a8f/sections` | `OK_HTML_200` (SPA shell, same `6,818` bytes as homepage; no readable legal text via fetch) | `200` / `6,818` HTML | `ff3cc0f5...fa4a6c` | Not archived (HTML SPA shell, not PDF/text) | **PENDING (CS + Legal)** |
| `SRC-2014` | Nidhi Rules, 2014 (Principal Rules) | `LEGAL` | `https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf` | **`OK_PDF_VALID`** (`application/pdf`, `%PDF-` magic verified) | `200` / `5,293,873` PDF | `30d8c89eaeff8a00f90766cb7cf073227267f182050107aa28532f42166cbe81` | **ARCHIVED** (`cmxybbrh20000gntirsrhlb63`, rev 1, `ARCHIVED_BYTES_VERIFIED`) | **PENDING_REVIEW (CS)** |
| `SRC-2019` | Nidhi (Amendment) Rules, 2019 | `LEGAL` | `https://www.mca.gov.in/Ministry/pdf/NidhiRules_01072019.pdf` | `HTTP_403` (MCA WAF block) | `403` / `424` HTML | `59f57110...e619b` (error body — not archived) | Missing — manual official PDF upload by **Maker** required | **PENDING (CS)** |
| `SRC-2020A` | Nidhi (Amendment) Rules, 2020 (Forms) | `LEGAL` | `https://www.mca.gov.in/Ministry/pdf/Rules2_04022020.pdf` | `HTTP_403` (MCA WAF block) | `403` / `420` HTML | `1a53c834...888a9` (error body — not archived) | Missing — manual official PDF upload by **Maker** required | **PENDING (CS)** |
| `SRC-2020B` | Nidhi (Second Amendment) Rules, 2020 | `ADVISORY_OR_SECONDARY` | `https://egazette.gov.in/` | `UNABLE_TO_VERIFY_LEAF_SIGNATURE` + portal homepage only | `null` / `0` | — | Missing exact Gazette PDF | **MISSING_EXACT_ARTIFACT** |
| `SRC-2022` | Nidhi (Amendment) Rules, 2022 | `LEGAL` | `https://www.mca.gov.in/bin/dms/getdocument?mds=LTZyclKMNK0LX6JwM%252BaPeA%253D%253D&type=open` | `HTTP_403` (MCA WAF block) | `403` / `404` HTML | `9ed0947c...86cd` (error body — not archived) | Missing — manual official PDF upload by **Maker** required | **PENDING (CS)** |
| `SRC-2023` | Nidhi (Amendment) Rules, 2023 (Forms) | `LEGAL` | `https://egazette.gov.in/WriteReadData/2023/242165.pdf` | `UNABLE_TO_VERIFY_LEAF_SIGNATURE` | `null` / `0` | — | Missing — manual official PDF upload by **Maker** required | **PENDING (CS)** |
| `SRC-2024` | Nidhi (Amendment) Rules, 2024 | `LEGAL` | `https://egazette.gov.in/WriteReadData/2024/255487.pdf` | `UNABLE_TO_VERIFY_LEAF_SIGNATURE` | `null` / `0` | — | Missing — manual official PDF upload by **Maker** required | **PENDING (CS)** |
| `SRC-RBI` | RBI Master Direction — NBFC Public Deposits | `FINANCIAL` | `https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12958` | `OK_HTML_200` | `200` / `235,158` HTML | `ce0180e6...8a9b0` | Not archived (HTML page; Maker should upload official PDF/snapshot) | **PENDING (CA)** |
| `SRC-RBI-FAQ` | RBI NBFC FAQs (Explanatory) | `ADVISORY_OR_SECONDARY` | `https://www.rbi.org.in/scripts/FAQView.aspx?Id=92` | `OK_HTML_200` | `200` / `268,762` HTML | `78dc96b6...dbcc2` | Secondary only — never sole operative statute | **SECONDARY_ONLY** |
| `SRC-2026-ADV` | MCA/PIB Public Advisory on Nidhi Companies | `ADVISORY_OR_SECONDARY` | `https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314436&lang=1&reg=48` | `OK_HTML_200` | `200` / `93,812` HTML | `c0383b62...d1f9` | Advisory only — not statutory amendment | **ADVISORY_ONLY** |
| `SRC-READ` | Consolidated Nidhi Rules through 2022 | `ADVISORY_OR_SECONDARY` | `https://www.legitquest.com/act/nidhi-rules-2014/9bbb` | `OK_HTML_200` | `200` / `821,575` HTML | `1d8e9ce9...538d` | Secondary reading aid only | **SECONDARY_ONLY** |
| `SRC-2023-LEAD` | ICSI Executive/SBILL Supplement (Locator) | `ADVISORY_OR_SECONDARY` | `https://www.icsi.edu/media/webmodules/Academics/SBILL_Supplement_Dec_2025.pdf` | **`HTTP_404`** | `404` / `179` HTML | `5547992a...577d` | Broken locator link flagged `BROKEN_LINK` | **BROKEN_LINK** |

## 2. Historical Record Preservation
- Existing `SRC-ACT` revision 1 (`cmxx57vr6000si03zrvm9314q`, `SIMULATION_REVIEWED`) was **NOT modified or deleted**.
- New `SRC-2014` revision 1 (`cmxybbrh20000gntirsrhlb63`) was inserted strictly as `PENDING_REVIEW` awaiting independent **CS** verification and page-locator indexing.
- All WAF-blocked (`mca.gov.in`), TLS-chain-failing (`egazette.gov.in`), SPA-shell (`indiacode.gov.in`), and 404 (`icsi.edu`) entries remain unverified until uploaded by **Maker** from genuine official downloads.

## 3. Exact JSON Evidence Artifact
Live probe output was captured at `2026-12-22T06:17:13.492Z` and `SRC-2014` PDF (`5,293,873` bytes) was downloaded and archived at `2026-12-22T06:18:23Z`.
