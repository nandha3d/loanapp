# NidhiCore Documentation — Known Limitations & Discrepancies

- **Sandbox / Demo Mode Only:** `productionFinancialExecution` remains `false`. All financial workflows, receipts, and certificates are marked **DEMO / NOT FOR FINANCIAL USE**.
- **External Integrations Not Live:** Live bank APIs, payment gateway merchant credentials, live SMS/FCM alerts, direct Tally API sync, and ClamAV antivirus scanning remain unprovisioned (documented transparently in Chapter 17).
- **External Statutory Prerequisites:** Archived official statutory Gazette/MCA/RBI artifacts and independent practicing CA/CS/Legal sign-offs are external requirements pending client/legal completion.
- **Fresh Authenticated Captures:** On this run, the previously stored Playwright cookie sessions had expired, so fresh captures verified `/nidhi/login` and `/nidhi/member/login` live on `next@16.5.3`, while authenticated module screens reused verified real PNG captures from the same repo's audit (`20261222-3f300b7`) and phase evidence folders. Every source path is tracked in `SCREENSHOT_REGISTER.xlsx`.
- **Historical Audit Discrepancies:** Phase 4 RD-V2 actual/365 vs compounding convention requires CA sign-off; Phase 5 ledger total wording (`124,100` vs `124,200` incl. ₹100 share allotment reclass) is documented internally.
- **Legacy Routes:** Older `/nidhi/*` routes outside `/nidhi/app/*` are superseded by the customer workspace shell and marked `NOT APPLICABLE` in `SCREEN_COVERAGE_REGISTER.xlsx`.
- **Multilingual Scope:** Full documentation is in English; Tamil and Hindi pages provide quick-start summaries and core financial glossaries (English remains authoritative for statutory/compliance rules).
