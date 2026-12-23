# Phase 1 Requirements Traceability Summary

- **Source:** `docs/NidhiCore_Phase1_PRD_User_Stories/`
- Epics: 5 (`P1-X`, `P1-01..P1-04`)
- Features / User Stories: 38 (`5 + 8 + 9 + 8 + 8`)
- Acceptance Criteria: 76 (38 positive `A` + 38 negative/boundary `B`)
- Business Rules: 24 | Backend/Data Reqs: 21 | Handbook Checks: 12 | UI Screens: 14 (`P1-S01..S14`)
- Prior status (`Phase1_Acceptance_Register.csv`, 2026-12-15, `ed08103a+wc`): 76 PASS, 0 NOT RUN, 0 BLOCKED, 0 FAILED.
  - Caveat: `P1-03-AC08A` marked PASS by code-path inspection only (not runtime execution).
  - Markdown specs still marked `NOT RUN`.

## Conflicts & Findings
1. Doc vs Register status & stale build (`ed08103a+wc` vs HEAD `3f300b7`).
2. NOF/Deposit capacity fixture mismatch (PRD ₹45L/₹9Cr/₹8.5Cr vs Register ₹24L/₹20L).
3. Parallel API divergence: `/api/nidhi/customer/phase1` added alongside legacy `/regulatory` & `/governance` despite `P1-02-BE03` warning.
4. Loan origination gate gap on `P1-01-AC07B` (only `openDepositAccount` checked, not loan origination).
5. Evidence-standard violation on `P1-03-AC08A` (code inspection only).
6. Ambiguous external rate ceiling, new-company alternative evidence, status enum differences, calendar/branch fixture variance.
