# WP29 Statutory Clause Traceability Matrix (`WP29-CLAUSE-C-01` – `WP29-CLAUSE-F-08`)

Every starter clause in [clause-catalogue-starter.csv](../../NidhiCore_WP29_Regulatory_Engine/registers/clause-catalogue-starter.csv) is implemented in [clauseCatalogue.ts](../../../lib/nidhi/regulatory/clauseCatalogue.ts) and [clauseEvaluators.ts](../../../lib/nidhi/regulatory/clauseEvaluators.ts). External CA/CS/legal practitioner review stays **PENDING** (`SIMULATION_REVIEWED`).

| Clause Code | Legacy Group | Handler Key | Legal Citation & Source Page | Effective From | Sandbox Verification Test(s) |
|---|---|---|---|---|---|
| `WP29-CLAUSE-C-01` | `N01` | `C01_COMPANY_COHORT_DECLARATION` | Companies Act 2013 s.406; Nidhi Rules 2014 rr.2, 3A, 3B, 23A, 23B (`SRC-2022` p.7–9) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp29Browser.test.ts` |
| `WP29-CLAUSE-C-02` | `N01` | `C02_NEW_ENTITY_ONBOARDING` | Nidhi Rules 2014 r.3B(1)–(7); Companies Act s.10A (`SRC-2022` p.8–9) | `2022-04-19` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-C`) |
| `WP29-CLAUSE-C-03` | `N01` | `C03_COMPANY_IDENTITY_CAPITAL` | Nidhi Rules 2014 r.4(1)–(5); 2024 G.S.R. 413(E) (`SRC-2024` p.2) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-C`) |
| `WP29-CLAUSE-C-04` | `N01` | `C04_OPERATING_RESTRICTIONS` | Nidhi Rules 2014 rr.3A, 23A, 6 (`SRC-2019` p.3) | `2019-08-15` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-C`) |
| `WP29-CLAUSE-C-05` | `N01` | `C05_PROHIBITED_ACTIVITIES` | Nidhi Rules 2014 r.6(a)–(l) (`SRC-2014` p.3–4) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-C`) |
| `WP29-CLAUSE-D-01` | `N02` | `D01_MEMBER_ELIGIBILITY_KYC` | Nidhi Rules 2014 rr.6(f),(h), 8(1)–(3), 12(3)–(4) (`SRC-2014` p.4–5) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`), `nidhiWp28CorrectiveBrowser.test.ts` |
| `WP29-CLAUSE-D-02` | `N02` | `D02_MEMBER_THRESHOLD_GUARDIAN` | Nidhi Rules 2014 r.5(1)(a), r.8(2)–(3) (`SRC-2014` p.5) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`) |
| `WP29-CLAUSE-D-03` | `N03` | `D03_SHARE_DENOMINATION_HOLDINGS` | Nidhi Rules 2014 r.7(1)–(3) (`SRC-2014` p.4) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`), `nidhiBrowserApi.test.ts` |
| `WP29-CLAUSE-D-04` | `N03` | `D04_SHARE_TRANSFER_OBLIGATIONS` | Nidhi Rules 2014 r.8(4) (`SRC-2014` p.5) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`), `nidhiLedger.test.ts` |
| `WP29-CLAUSE-D-05` | `N04` | `D05_AUDITED_NOF_DEPOSIT_CAP` | Nidhi Rules 2014 rr.3(1)(d), 9, 11(1)–(4) (`SRC-2014` p.6) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`), `nidhiWp29MigratedEngine.test.ts` |
| `WP29-CLAUSE-D-06` | `N04` | `D06_MINIMUM_CAPITAL_NOF` | Nidhi Rules 2014 rr.4(1), 9; 2022 Transitions (`SRC-2022` p.9–10) | `2022-04-19` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`) |
| `WP29-CLAUSE-D-07` | `N05` | `D07_DEPOSIT_PRODUCT_TENURE` | Nidhi Rules 2014 r.13(1)–(3) (`SRC-2014` p.7) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp18PrdFdRd.test.ts` |
| `WP29-CLAUSE-D-08` | `N05` | `D08_SAVINGS_INTEREST_CEILING` | Nidhi Rules 2014 r.13(4) (`SRC-2014` p.7) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp23SavPort.test.ts` |
| `WP29-CLAUSE-D-09` | `N05` | `D09_FD_RD_RATE_CEILING` | Nidhi Rules 2014 r.13(5); RBI NBFC Directions (`SRC-RBI` r.13(5)) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-D`) |
| `WP29-CLAUSE-D-10` | `N06` | `D10_PREMATURE_CLOSURE_DEATH_CLAIM` | Nidhi Rules 2014 r.13(6)(a)–(c) & proviso (`SRC-2014` p.7–8) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiLedger.test.ts` |
| `WP29-CLAUSE-D-11` | `N07` | `D11_RULE14_HISTORICAL_RESERVE` | Nidhi Rules 2014 r.14 & proviso (`SRC-2014` p.8) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiBrowserApi.test.ts`, `nidhiWp28CorrectiveBrowser.test.ts` |
| `WP29-CLAUSE-D-12` | `N13` | `D12_DEPOSIT_DISCLOSURES_EVIDENCE` | Nidhi Rules 2014 r.12(1)–(4) (`SRC-2014` p.6–7) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp28CorrectiveBrowser.test.ts` |
| `WP29-CLAUSE-E-01` | `N08` | `E01_BORROWER_JOINT_HOLDER` | Nidhi Rules 2014 r.15(1) (`SRC-2014` p.8) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-E & F`) |
| `WP29-CLAUSE-E-02` | `N08` | `E02_AUDITED_DEPOSIT_LOAN_CAP` | Nidhi Rules 2014 r.15(2)–(3) (`SRC-2014` p.8–9) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-E & F` exact boundary `NEEDS_REVIEW`) |
| `WP29-CLAUSE-E-03` | `N09` | `E03_GOLD_JEWEL_COLLATERAL_LTV` | Nidhi Rules 2014 rr.15(4)(a), 20(6)(d) (`SRC-2014` p.9, p.11) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp19LonCol.test.ts` |
| `WP29-CLAUSE-E-04` | `N09` | `E04_PROPERTY_SECURITY_CONCENTRATION` | Nidhi Rules 2014 r.15(4)(b) (`SRC-2014` p.9) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-E & F`) |
| `WP29-CLAUSE-E-05` | `N09` | `E05_FD_OTHER_SECURITY` | Nidhi Rules 2014 r.15(4)(c) (`SRC-2014` p.9) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiBrowserApi.test.ts` (`sanctionLoan` + `fundLoan`) |
| `WP29-CLAUSE-E-06` | `N10` | `E06_LOAN_INTEREST_SPREAD_EQUALITY` | Nidhi Rules 2014 r.16 (`SRC-2014` p.9–10) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-E & F`) |
| `WP29-CLAUSE-E-07` | `N08,N09,N10` | `E07_EXECUTION_TIME_RECHECK` | Nidhi Rules 2014 rr.15–16 (`SRC-2014` p.8–10) | `2014-04-01` | `nidhiWp29MigratedEngine.test.ts`, `lending.ts`, `workflowOrchestrator.ts` |
| `WP29-CLAUSE-F-01` | `N11` | `F01_BRANCH_ELIGIBILITY` | Nidhi Rules 2014 r.10(1)–(5) (`SRC-2022` p.10) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp16OrgSecMem.test.ts` |
| `WP29-CLAUSE-F-02` | `N11` | `F02_BRANCH_CLOSURE` | Nidhi Rules 2014 r.10(6)–(7); NDH-5 (`SRC-2023` p.1–4) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts` (`WP29-E & F`) |
| `WP29-CLAUSE-F-03` | `N11` | `F03_COLLECTIONS_BRANCH_OPS` | Nidhi Rules 2014 r.6 & Branch/Teller Policy (`SRC-2014` p.3, p.5) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp20PayTelBnk.test.ts` |
| `WP29-CLAUSE-F-04` | `N12` | `F04_DIVIDEND_LIMITS` | Nidhi Rules 2014 r.18 (`SRC-2014` p.10) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiLedger.test.ts` |
| `WP29-CLAUSE-F-05` | `N12` | `F05_MORTGAGE_PRUDENTIAL_NPA` | Nidhi Rules 2014 rr.3(1)(b),(c),(e)–(g), 20(1)–(5) (`SRC-2014` p.10–11) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp21RecRpt.test.ts` |
| `WP29-CLAUSE-F-06` | `N09,N12` | `F06_JEWEL_LOAN_PRUDENTIAL_NPA` | Nidhi Rules 2014 r.20(6)(a)–(d) (`SRC-2014` p.11) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp21RecRpt.test.ts` |
| `WP29-CLAUSE-F-07` | `N12` | `F07_STATUTORY_CALENDAR_NDH` | Nidhi Rules 2014 rr.5, 21, 22, 23A/B; NDH-1..5 (`SRC-2023` p.1–5) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp22RegDocAudPlt.test.ts` |
| `WP29-CLAUSE-F-08` | `N12` | `F08_DIRECTORS_AUDITORS_ENFORCEMENT` | Nidhi Rules 2014 rr.17, 19, 23–25 (`SRC-2014` p.10, p.12) | `2014-04-01` | `nidhiWp29RegulatoryRules.test.ts`, `nidhiWp22RegDocAudPlt.test.ts` |

*Non-executable catalogue scope entries in `clauseCatalogue.ts`:* `WP29-CLAUSE-DEF-R1_3` (`NON_EXECUTABLE_DEFINITION`), `WP29-CLAUSE-NOT-R6L` (`NON_EXECUTABLE_NOT_OFFERED`), `WP29-CLAUSE-NOT-R15_4C_EXT` (`NON_EXECUTABLE_NOT_OFFERED`), and `WP29-CLAUSE-MON-R24_25` (`NON_EXECUTABLE_MANUAL_MONITORING`).
