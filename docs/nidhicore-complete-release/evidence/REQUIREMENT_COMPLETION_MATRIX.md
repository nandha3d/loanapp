# NidhiCore Finance — Requirement Completion Matrix

**Baseline SHA:** `d63679d7783c584ee67fd0490bbf566d096d817c` (`cfc571ee` docs)  
**Scope:** D2 (`CORE` + `D0/CORE` + `OPTIONAL` `SAV` & `PORT`)  
**Total User Stories:** `129` | **Total Acceptance Criteria:** `258`  
**CA/CS Status:** Synthetic calculation and statutory vectors used where external CA/CS sign-off is pending (`pending CA/CS signature`).

## Links to Detailed Registers
- [Working 129-story traceability CSV](../completion-traceability.csv)
- [258 acceptance test result register CSV](../acceptance-test-results.csv)
- [Original requirements backlog (unchanged)](../original-requirements-backlog.csv)
- [Original acceptance tests (unchanged)](../original-acceptance-tests.csv)
- [WP00 Baseline Audit & Defect Register](WP00_BASELINE_AUDIT.md)

## Module Completion Summary (Recomputed from CSV)

| Module | Name | Scope | Stories | Implemented-unverified-AC | Partial | Missing | Target WP(s) | Status |
|---|---|---|---|---|---|---|---|---|
| ORG | Organisation & branches | CORE | 6 | 0 | 5 | 1 | WP16 | Audited |
| SEC | Identity, roles & approvals | D0/CORE | 6 | 0 | 6 | 0 | WP14, WP16 | Audited |
| MEM | Membership, KYC & nominees | CORE | 7 | 0 | 6 | 1 | WP16, WP17 | Audited |
| SHR | Shares & dividends | CORE | 5 | 0 | 4 | 1 | WP17 | Audited |
| PRD | Financial product configuration | CORE | 5 | 0 | 5 | 0 | WP18 | Audited |
| FD | Fixed deposits | CORE | 7 | 1 | 5 | 1 | WP17, WP18 | Audited |
| RD | Recurring deposits | CORE | 5 | 2 | 3 | 0 | WP18 | Audited |
| SAV | Member savings deposits | OPTIONAL (D2) | 5 | 5 | 0 | 0 | WP23 | WP23 Complete (`WP23_SAV_PORT.md`) |
| LON | Secured loan origination & servicing | CORE | 7 | 7 | 0 | 0 | WP19 | WP19 Complete (`WP19_LON_COL.md`) |
| COL | Collateral valuation, pledge & custody | CORE | 7 | 7 | 0 | 0 | WP19 | WP19 Complete (`WP19_LON_COL.md`) |
| PAY | Collections, receipts & payments | CORE | 6 | 6 | 0 | 0 | WP20 | WP20 Complete (`WP20_PAY_TEL_BNK.md`) |
| TEL | Cashier, vault & day closing | CORE | 5 | 5 | 0 | 0 | WP20 | WP20 Complete (`WP20_PAY_TEL_BNK.md`) |
| GL | General ledger & financial accounting | CORE | 7 | 2 | 4 | 1 | WP15 | Audited |
| INT | Interest, schedules & tax | CORE | 6 | 0 | 4 | 2 | WP15 | Audited |
| REG | Regulatory controls & statutory compliance | CORE | 7 | 7 | 0 | 0 | WP22 | WP22 Complete (`WP22_REG_DOC_AUD_PLT.md`) |
| REC | Arrears, classification & recovery | CORE | 5 | 5 | 0 | 0 | WP21 | WP21 Complete (`WP21_REC_RPT.md`) |
| BNK | Banking & reconciliation | CORE | 5 | 5 | 0 | 0 | WP20 | WP20 Complete (`WP20_PAY_TEL_BNK.md`) |
| DOC | Documents, templates & notifications | CORE | 5 | 5 | 0 | 0 | WP22 | WP22 Complete (`WP22_REG_DOC_AUD_PLT.md`) |
| RPT | Reports, dashboards & exports | CORE | 5 | 5 | 0 | 0 | WP21 | WP21 Complete (`WP21_REC_RPT.md`) |
| PORT | Member portal & branch employee experience | OPTIONAL/CORE (D2) | 6 | 6 | 0 | 0 | WP23 | WP23 Complete (`WP23_SAV_PORT.md`) |
| AUD | Audit, security & privacy | D0/CORE | 5 | 5 | 0 | 0 | WP14, WP22 | WP22 Complete (`WP22_REG_DOC_AUD_PLT.md`) |
| PLT | Platform, integrations & reliability | D0/CORE | 7 | 6 | 1 | 0 | WP14, WP22, WP24 | WP22 Complete (WP24 VPS deploy) |
| **TOTAL** | **All 22 Modules** | **D2** | **129** | **6** | **94** | **29** | **WP14–WP24** | **WP00 Audited** |

## Work Package Progress

| WP | Focus | Stories | Acceptance Criteria | Status | Evidence |
|---|---|---|---|---|---|
| WP00 | Baseline gates & 129-story audit | 129 audited | 258 registered | Complete | [WP00_BASELINE_AUDIT.md](WP00_BASELINE_AUDIT.md) |
| WP14 | Hosted demo foundation | 9 | 18 | Foundation complete (live deploy in WP24) | [WP14_HOSTED_DEMO_FOUNDATION.md](WP14_HOSTED_DEMO_FOUNDATION.md) |
| WP15 | Financial rules & ledger (GL, INT) | 13 | 26 | Complete (`pending CA/CS signature`) | [WP15_FINANCIAL_RULES_AND_LEDGER.md](WP15_FINANCIAL_RULES_AND_LEDGER.md) |
| WP16 | Company, people & approvals (ORG, SEC, MEM) | 14 | 28 | Implemented (3 stories Partial: `ORG-004`, `SEC-004`, `MEM-005`) | [WP16_ORG_SEC_MEM.md](WP16_ORG_SEC_MEM.md) |
| WP17 | Shares & exceptional claims (SHR, MEM, FD) | 7 | 14 | Implemented | [WP17_SHARES_AND_CLAIMS.md](WP17_SHARES_AND_CLAIMS.md) |
| WP18 | Deposits & schemes (PRD, FD, RD) | 16 | 32 | Implemented (`pending CA/CS signature` on withholding) | [WP18_PRD_FD_RD.md](WP18_PRD_FD_RD.md) |
| WP19 | Secured lending & collateral (LON, COL) | 14 | 28 | Pending | — |
| WP20 | Cash & banking (PAY, TEL, BNK) | 16 | 32 | Pending | — |
| WP21 | Arrears & reports (REC, RPT) | 10 | 20 | Pending | — |
| WP22 | Compliance, documents & audit (REG, DOC, AUD, PLT) | 19 | 38 | Pending | — |
| WP23 | Optional SAV + web PORT | 11 | 22 | Pending | — |
| WP24 | Full regression, Hostinger VPS deploy & GO/NO-GO | All 129 | All 258 | Pending | — |
