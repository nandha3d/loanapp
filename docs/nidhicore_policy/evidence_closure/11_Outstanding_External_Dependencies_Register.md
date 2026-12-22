# Deliverable 11 — Outstanding External Dependencies Register

**Date:** 22 December 2026

| ID | Category | Dependency / Blocker | Affected Scope | Owner | Status | Required Action |
|---|---|---|---|---|---|---|
| `EXT-01` | Regulatory Archive | `SRC-ACT` (`indiacode.gov.in` SPA shell; legacy URL redirects to root) | `N01`, Companies Act s.406 | Maker / CS / Legal | **PENDING** | Download authoritative Companies Act 2013 s.406 PDF via browser, upload via Maker, verify via CS + Legal |
| `EXT-02` | Regulatory Archive | `SRC-2019`, `SRC-2020A`, `SRC-2022` (`mca.gov.in` HTTP 403 WAF block) | `N01`, `N04`, `N11`, `N12` | Maker / CS | **PENDING** | Download official MCA PDFs manually, upload via Maker, verify via CS |
| `EXT-03` | Regulatory Archive | `SRC-2020B`, `SRC-2023`, `SRC-2024` (`egazette.gov.in` `UNABLE_TO_VERIFY_LEAF_SIGNATURE`) | `N01`, `N12`, NDH-1..5 | Maker / CS / Infra | **PENDING** | Download official eGazette PDFs manually (and verify exact `SRC-2020B` Gazette ID), upload via Maker, verify via CS |
| `EXT-04` | Regulatory Archive | `SRC-RBI` (`rbi.org.in` HTML page; PDF archive not yet uploaded) | `N05`, Rule 13(5) deposit rate ceiling | Maker / CA | **PENDING** | Download official RBI Master Direction PDF (`id=12958`), upload via Maker, verify via CA |
| `EXT-05` | Regulatory Archive | `SRC-2023-LEAD` (`icsi.edu` HTTP 404 broken link) | Secondary locator only | Maker / CS | **BROKEN_LINK** | Replace or retire via source correction workflow |
| `EXT-06` | Professional Sign-off | Real CA verification (`ICAI` verified credential + evidence) | Financial verification, NOF, Rule 14, tax | Practicing CA | **PENDING** | Complete `03_CA_Professional_Review_Pack.md` |
| `EXT-07` | Professional Sign-off | Real CS verification (`ICSI` verified credential + evidence) | Statutory verification, `SRC-2014`, bundle publish | Practicing CS | **PENDING** | Complete `04_CS_Professional_Review_Pack.md` |
| `EXT-08` | Professional Sign-off | Real Legal Counsel sign-off (`BAR_COUNCIL` verified credential) | Legal interpretation, prohibitions, disclosures | Legal Counsel | **PENDING** | Complete `05_Legal_Professional_Review_Pack.md` |
| `EXT-09` | Governance | Formal owner/board confirmation of `06_Proposed_Owner_Authority_Matrix.md` | All NidhiCore roles & delegations | Owner / Board | **PENDING** | Execute board resolution confirming authority matrix |
| `EXT-10` | Security | Private ClamAV daemon (`NIDHI-40`) for real customer uploads | Production document uploads | Infra / SecOps | **PENDING** | Provision ClamAV before accepting real customer docs |
| `EXT-11` | Historical DB | External/hosted snapshot for `NIDHI-TRIAL-HIST-2025` (if any exists outside local script) | Provenance reconciliation | Owner / Ops | **ORIGIN_UNAVAILABLE** | Supply read-only backup + SHA-256 if hosted copy exists |
| `EXT-12` | Production | Live payment/banking credentials, domain/TLS, and formal Go-Live authorization | Production financial execution | Owner / Infra | **BLOCKED (NO-GO)** | Keep `NIDHI_PRODUCTION_FINANCIAL_EXECUTION=false` |
