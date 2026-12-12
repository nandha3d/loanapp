# WP29 Legal Source Inventory (`SRC-ACT` – `SRC-2023-LEAD`)

All 13 instruments defined in [regulatory-source-inventory.csv](../../../docs/NidhiCore_WP29_Regulatory_Engine/registers/regulatory-source-inventory.csv) and [regulatorySourceCatalogue.ts](../../../lib/nidhi/regulatorySourceCatalogue.ts) are catalogued below. Archive byte checksum verification (`importRegulatorySourceArtifact`) is operational in the sandbox (`SIMULATION_REVIEWED`), while **external CA/CS/legal practitioner verification (`PROFESSIONALLY_REVIEWED`) and live MCA/eGazette archive acquisition remain PENDING**.

| Source ID | Title | Notification / Ref | Authority Class | Catalogued URL | Sandbox Engine Status | External Review |
|---|---|---|---|---|---|---|
| `SRC-ACT` | Companies Act 2013 s.406 and relevant Act provisions | Act 18 of 2013 | `STATUTORY_ACT` | `https://www.indiacode.nic.in/handle/123456789/2114` | Verified URL & host allowlist | **PENDING** |
| `SRC-2014` | Nidhi Rules, 2014 | G.S.R. 258(E) | `PRINCIPAL_RULES` | `https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf` | Archived & SHA-256 verified in E2E (`SIMULATION_REVIEWED`) | **PENDING** |
| `SRC-2019` | Nidhi (Amendment) Rules, 2019 | G.S.R. 467(E) | `AMENDMENT_RULES` | `https://www.mca.gov.in/Ministry/pdf/NidhiRules_01072019.pdf` | Verified URL & clause citation | **PENDING** |
| `SRC-2020A` | Nidhi (Amendment) Rules, 2020 | G.S.R. 81(E) | `AMENDMENT_RULES` | `https://www.mca.gov.in/Ministry/pdf/Rules2_04022020.pdf` | Verified URL & form metadata | **PENDING** |
| `SRC-2020B` | Nidhi (Second Amendment) Rules, 2020 | G.S.R. 114(E) | `DISCOVERY_PORTAL` | `https://egazette.gov.in/` | Marked portal discovery only — blocked from publishing as authoritative PDF | **PENDING** |
| `SRC-2022` | Nidhi (Amendment) Rules, 2022 | G.S.R. 301(E) | `AMENDMENT_RULES` | `https://www.mca.gov.in/bin/dms/getdocument?mds=LTZyclKMNK0LX6JwM%252BaPeA%253D%253D&type=open` | Archived & SHA-256 verified in migrated MySQL E2E (`SIMULATION_REVIEWED`) | **PENDING** |
| `SRC-2023` | Nidhi (Amendment) Rules, 2023 | G.S.R. 35(E) | `AMENDMENT_RULES` | `https://egazette.gov.in/WriteReadData/2023/242165.pdf` | Verified Gazette URL & NDH form clause mapping | **PENDING** |
| `SRC-2024` | Nidhi (Amendment) Rules, 2024 | G.S.R. 413(E) | `AMENDMENT_RULES` | `https://egazette.gov.in/WriteReadData/2024/255487.pdf` | Verified Gazette URL & Rule 4(5) naming clause | **PENDING** |
| `SRC-RBI` | RBI NBFC Acceptance of Public Deposits Directions 2025 | Rule 13(5) ref | `EXTERNAL_REGULATION` | `https://www.rbi.org.in/Scripts/BS_ViewMasDirections.aspx?id=12958` | Verified RBI URL & external ceiling parameter check | **PENDING** |
| `SRC-RBI-FAQ` | RBI FAQ on NBFCs | Explanatory | `SECONDARY_EXPLANATION` | `https://www.rbi.org.in/scripts/FAQView.aspx?Id=92` | Marked non-operative secondary explanation | **PENDING** |
| `SRC-2026-ADV` | MCA Public Advisory | PIB PRID 2314436 | `OFFICIAL_ADVISORY` | `https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314436&lang=1&reg=48` | Verified PIB advisory reference | **PENDING** |
| `SRC-READ` | Consolidated Nidhi Rules through 2022 | Secondary aid | `SECONDARY_CONSOLIDATION` | `https://www.legitquest.com/act/nidhi-rules-2014/9bbb` | Restricted to reading aid (cannot serve as sole authority) | **PENDING** |
| `SRC-2023-LEAD` | ICSI Syllabus Supplement | Secondary locator | `SECONDARY_LOCATOR` | `https://www.icsi.edu/media/webmodules/Academics/SBILL_Supplement_Dec_2025.pdf` | Restricted to secondary locator only | **PENDING** |
