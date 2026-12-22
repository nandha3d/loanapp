# Deliverable 2 — N01–N13 Regulatory Clause Mapping

**Source of Truth:** Generated directly from `buildN01ToN13Crosswalk()` in [clauseCatalogue.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/regulatory/clauseCatalogue.ts) on 22 December 2026.  
**Notice:** Internal compatibility family codes (`N01`–`N13`) are NOT statutory section numbers and NOT individually certified legal conclusions. Exact page locators and legal applicability require external **CS / CA / Legal** review.

| Family | Clause Code | Citation | Source Code | Page Locator | Handler Key (`v1.0.0`) | Class / Mode | Covered Commands |
|---|---|---|---|---|---|---|---|
| **N01** | `WP29-CLAUSE-C-01` | Companies Act 2013 s.406; Nidhi Rules 2014 rr.2, 3A, 3B, 23A, 23B | `SRC-2022` | p.7–9 | `C01_COMPANY_COHORT_DECLARATION` | `STATUTORY_RULE` / `MACHINE` | `openDeposit`, `acceptDeposit`, `collectFieldDeposit`, `collectMixedReceipt`, `renewDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan`, `approveDepositLimits`, `publishDepositProduct`, `activateImport` |
| **N01** | `WP29-CLAUSE-C-02` | Nidhi Rules 2014 r.3B(1)–(7); Companies Act s.10A | `SRC-2022` | p.8–9 | `C02_NEW_ENTITY_ONBOARDING` | `STATUTORY_RULE` / `HUMAN` | `openDeposit`, `acceptDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan`, `activateImport` |
| **N01** | `WP29-CLAUSE-C-03` | Nidhi Rules 2014 r.4(1)–(5); 2024 Amendment G.S.R. 413(E) | `SRC-2024` | p.2 | `C03_COMPANY_IDENTITY_CAPITAL` | `STATUTORY_RULE` / `MACHINE` | `approveShareTerms`, `allotShares`, `openDeposit`, `sanctionSecuredLoan`, `activateImport` |
| **N01** | `WP29-CLAUSE-C-04` | Nidhi Rules 2014 rr.3A, 23A, 6 | `SRC-2019` | p.3 | `C04_OPERATING_RESTRICTIONS` | `STATUTORY_RULE` / `MACHINE` | `openDeposit`, `acceptDeposit`, `renewDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan`, `repayLoan`, `closeDeposit`, `payInterest`, `recoverLoan`, `collectMixedReceipt`, `correctFinancialEvent` |
| **N01** | `WP29-CLAUSE-C-05` | Nidhi Rules 2014 r.6(a)–(l) | `SRC-2014` | p.3–4 | `C05_PROHIBITED_ACTIVITIES` | `STATUTORY_RULE` / `MACHINE` | `openDeposit`, `acceptDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan`, `activateImport` |
| **N01** | `WP29-CLAUSE-DEF-R1_3` | Nidhi Rules 2014 rr.1–3 (Title, Commencement, Definitions) | `SRC-2014` | p.1–2 | `NON_EXECUTABLE_DEFINITION` | `STATUTORY_RULE` / `DEFINITION` | _(none — definition)_ |
| **N01** | `WP29-CLAUSE-NOT-R6L` | Nidhi Rules 2014 r.6(l) & proviso | `SRC-2014` | p.4 | `NON_EXECUTABLE_NOT_OFFERED` | `STATUTORY_RULE` / `NOT_OFFERED` | _(none — not offered)_ |
| **N02** | `WP29-CLAUSE-D-01` | Nidhi Rules 2014 rr.6(f),(h), 8(1)–(3), 12(3)–(4) | `SRC-2014` | p.4–5 | `D01_MEMBER_ELIGIBILITY_KYC` | `STATUTORY_RULE` / `HUMAN` | `admitMember`, `verifyNominees`, `allotShares`, `openDeposit`, `acceptDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N02** | `WP29-CLAUSE-D-02` | Nidhi Rules 2014 r.5(1)(a), r.8(2)–(3) | `SRC-2014` | p.5 | `D02_MEMBER_THRESHOLD_GUARDIAN` | `STATUTORY_RULE` / `MACHINE` | `exitMembership`, `openDeposit`, `acceptDeposit` |
| **N03** | `WP29-CLAUSE-D-03` | Nidhi Rules 2014 r.7(1)–(3) | `SRC-2014` | p.4 | `D03_SHARE_DENOMINATION_HOLDINGS` | `STATUTORY_RULE` / `MACHINE` | `approveShareTerms`, `admitMember`, `allotShares`, `openDeposit`, `acceptDeposit`, `renewDeposit`, `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N03** | `WP29-CLAUSE-D-04` | Nidhi Rules 2014 r.8(4) | `SRC-2014` | p.5 | `D04_SHARE_TRANSFER_OBLIGATIONS` | `STATUTORY_RULE` / `MACHINE` | `transferShares`, `exitMembership` |
| **N04** | `WP29-CLAUSE-D-05` | Nidhi Rules 2014 rr.3(1)(d), 9, 11(1)–(4) | `SRC-2014` | p.6 | `D05_AUDITED_NOF_DEPOSIT_CAP` | `STATUTORY_RULE` / `MACHINE` | `approveDepositLimits`, `openDeposit`, `acceptDeposit`, `collectFieldDeposit`, `collectMixedReceipt`, `renewDeposit` |
| **N04** | `WP29-CLAUSE-D-06` | Nidhi Rules 2014 rr.4(1), 9; 2022 Amendment G.S.R. 301(E) | `SRC-2022` | p.9–10 | `D06_MINIMUM_CAPITAL_NOF` | `STATUTORY_RULE` / `MACHINE` | `approveDepositLimits`, `openDeposit`, `acceptDeposit` |
| **N05** | `WP29-CLAUSE-D-07` | Nidhi Rules 2014 r.13(1)–(3) | `SRC-2014` | p.7 | `D07_DEPOSIT_PRODUCT_TENURE` | `STATUTORY_RULE` / `MACHINE` | `publishDepositProduct`, `openDeposit`, `renewDeposit` |
| **N05** | `WP29-CLAUSE-D-08` | Nidhi Rules 2014 r.13(4) | `SRC-2014` | p.7 | `D08_SAVINGS_INTEREST_CEILING` | `STATUTORY_RULE` / `MACHINE` | `publishDepositProduct`, `openDeposit`, `acceptDeposit`, `payInterest` |
| **N05** | `WP29-CLAUSE-D-09` | Nidhi Rules 2014 r.13(5); RBI NBFC Public Deposit Directions | `SRC-RBI` | Master Direction r.13(5) | `D09_FD_RD_RATE_CEILING` | `STATUTORY_RULE` / `EXTERNAL` | `approveDepositLimits`, `publishDepositProduct`, `openDeposit`, `renewDeposit` |
| **N06** | `WP29-CLAUSE-D-10` | Nidhi Rules 2014 r.13(6)(a)–(c) & proviso | `SRC-2014` | p.7–8 | `D10_PREMATURE_CLOSURE_DEATH_CLAIM` | `STATUTORY_RULE` / `MACHINE` | `publishDepositProduct`, `closeDeposit`, `renewDeposit` |
| **N07** | `WP29-CLAUSE-D-11` | Nidhi Rules 2014 r.14 & proviso | `SRC-2014` | p.8 | `D11_RULE14_HISTORICAL_RESERVE` | `STATUTORY_RULE` / `MACHINE` | `approveDepositLimits`, `openDeposit`, `acceptDeposit`, `collectFieldDeposit`, `collectMixedReceipt`, `renewDeposit` |
| **N08** | `WP29-CLAUSE-E-01` | Nidhi Rules 2014 r.15(1) | `SRC-2014` | p.8 | `E01_BORROWER_JOINT_HOLDER` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N08** | `WP29-CLAUSE-E-02` | Nidhi Rules 2014 r.15(2)–(3) | `SRC-2014` | p.8–9 | `E02_AUDITED_DEPOSIT_LOAN_CAP` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N08** | `WP29-CLAUSE-E-07` | Nidhi Rules 2014 rr.15–16; Execution Recheck Contract | `SRC-2014` | p.8–10 | `E07_EXECUTION_TIME_RECHECK` | `OPERATIONAL_CONTROL` / `MACHINE` | `fundSecuredLoan` |
| **N09** | `WP29-CLAUSE-E-03` | Nidhi Rules 2014 rr.15(4)(a), 20(6)(d) | `SRC-2014` | p.9, p.11 | `E03_GOLD_JEWEL_COLLATERAL_LTV` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan`, `recoverLoan` |
| **N09** | `WP29-CLAUSE-E-04` | Nidhi Rules 2014 r.15(4)(b) | `SRC-2014` | p.9 | `E04_PROPERTY_SECURITY_CONCENTRATION` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan`, `recoverLoan` |
| **N09** | `WP29-CLAUSE-E-05` | Nidhi Rules 2014 r.15(4)(c) | `SRC-2014` | p.9 | `E05_FD_OTHER_SECURITY` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N09** | `WP29-CLAUSE-NOT-R15_4C_EXT` | Nidhi Rules 2014 r.15(4)(c) (NSC / Govt Securities / Insurance) | `SRC-2014` | p.9 | `NON_EXECUTABLE_NOT_OFFERED` | `STATUTORY_RULE` / `NOT_OFFERED` | _(none — not offered)_ |
| **N10** | `WP29-CLAUSE-E-06` | Nidhi Rules 2014 r.16 | `SRC-2014` | p.9–10 | `E06_LOAN_INTEREST_SPREAD_EQUALITY` | `STATUTORY_RULE` / `MACHINE` | `sanctionSecuredLoan`, `fundSecuredLoan` |
| **N11** | `WP29-CLAUSE-F-01` | Nidhi Rules 2014 r.10(1)–(5) | `SRC-2022` | p.10 | `F01_BRANCH_ELIGIBILITY` | `STATUTORY_RULE` / `HUMAN` | `activateImport` |
| **N11** | `WP29-CLAUSE-F-02` | Nidhi Rules 2014 r.10(6)–(7); Form NDH-2 / NDH-5 | `SRC-2023` | p.1–4 | `F02_BRANCH_CLOSURE` | `STATUTORY_RULE` / `HUMAN` | `activateImport` |
| **N11** | `WP29-CLAUSE-F-03` | Nidhi Rules 2014 r.6 & Branch Operational Control Policy | `SRC-2014` | p.3, p.5 | `F03_COLLECTIONS_BRANCH_OPS` | `OPERATIONAL_CONTROL` / `MACHINE` | `collectFieldDeposit`, `collectMixedReceipt`, `transferBranchCash`, `repayLoan` |
| **N12** | `WP29-CLAUSE-F-04` | Nidhi Rules 2014 r.18; Companies Act s.123 | `SRC-2014` | p.10 | `F04_DIVIDEND_LIMITS` | `STATUTORY_RULE` / `MACHINE` | `payDividend` |
| **N12** | `WP29-CLAUSE-F-05` | Nidhi Rules 2014 rr.3(1)(b),(c),(e)–(g), 20(1)–(5) | `SRC-2014` | p.10–11 | `F05_MORTGAGE_PRUDENTIAL_NPA` | `STATUTORY_RULE` / `MACHINE` | `recoverLoan`, `correctFinancialEvent` |
| **N12** | `WP29-CLAUSE-F-06` | Nidhi Rules 2014 r.20(6)(a)–(d) | `SRC-2014` | p.11 | `F06_JEWEL_LOAN_PRUDENTIAL_NPA` | `STATUTORY_RULE` / `MACHINE` | `recoverLoan` |
| **N12** | `WP29-CLAUSE-F-07` | Nidhi Rules 2014 rr.5, 21, 22, 23A/B; Forms NDH-1..5 | `SRC-2023` | p.1–5 | `F07_STATUTORY_CALENDAR_NDH` | `STATUTORY_RULE` / `HUMAN` | `activateImport` |
| **N12** | `WP29-CLAUSE-F-08` | Nidhi Rules 2014 rr.17, 19, 23–25 | `SRC-2014` | p.10, p.12 | `F08_DIRECTORS_AUDITORS_ENFORCEMENT` | `MANUAL_ATTESTATION` / `MANUAL_MONITORING` | `activateImport` |
| **N12** | `WP29-CLAUSE-MON-R24_25` | Nidhi Rules 2014 rr.24–25 | `SRC-2014` | p.12 | `NON_EXECUTABLE_MANUAL_MONITORING` | `MANUAL_ATTESTATION` / `MANUAL_MONITORING` | _(none — manual monitoring)_ |
| **N13** | `WP29-CLAUSE-D-12` | Nidhi Rules 2014 r.12(1)–(4) | `SRC-2014` | p.6–7 | `D12_DEPOSIT_DISCLOSURES_EVIDENCE` | `STATUTORY_RULE` / `HUMAN` | `verifyNominees`, `publishDepositProduct`, `openDeposit`, `acceptDeposit`, `closeDeposit`, `payInterest` |

- **Total Families Covered:** `13 / 13` (`N01`–`N13`)
- **Total Clauses Mapped:** `36` (`0` empty families)
- **Professional Review Status:** `PENDING` (awaiting CS/CA/Legal verification against archived official PDFs).
