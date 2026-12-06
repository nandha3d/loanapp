# NidhiCore V3 — Customer Acceptance & External Production Dependencies

The NidhiCore Finance implementation in PRs #17–#20 is **sandbox-complete and engineering-verified**, with production financial execution intentionally **disabled** (`DEPLOYMENT_EDITION=NIDHI_CORE`, `NIDHI_ENVIRONMENT=sandbox`). Production cutover remains gated on the following non-engineering customer, statutory, and banking approvals:

1. **CA / Statutory Sign-Off:**
   - Signed Chart of Accounts and posting matrix SHA-256 (`NIDHI_SANDBOX_LEDGER_MATRIX_SHA256` / production matrix) approved by the customer's Chartered Accountant.
   - Signed Rule 14 reserve reference working-day calendars, unencumbered reserve deposit certificates, paid-up equity share capital, and Net Owned Funds (`NidhiStatutoryInput` with `caReviewerId` evidence).
   - Signed NPA provisioning policy thresholds and write-off/recovery rules per effective date.
   - Signed tax / TDS withholding applicability, thresholds, and excess-interest recovery formulas on premature deposit closure.
2. **CS / Legal Sign-Off:**
   - Verified Company Secretary filing sign-off for NDH-3 half-yearly statutory workpapers.
   - Legal & board approval of share transfer, redemption, cancellation, exceptional member exit, deceased claimant transmission, and dividend distribution rules.
3. **Banking & Accounting Operations:**
   - Customer-specific corporate bank payout file formats, host-to-host / SFTP response files, and live bank statement import adapters.
   - Customer Tally company/ledger mapping validation and duplicate-import sign-off against the live Tally installation.
4. **Dedicated Production Infrastructure & Governance:**
   - Dedicated production MySQL instance (isolated from sandbox), appointed live maker/checker user identities, and independent owner merge authorization.
