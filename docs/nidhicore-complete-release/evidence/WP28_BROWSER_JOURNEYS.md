# WP28 Corrective Rendered Browser Journeys & Screenshot Comparison

> **12 December 2026 follow-up.** The WP28 results below describe an earlier build. See the [current correction checks](WP28_CORRECTIVE_RECHECK.md) and [criterion references](WP28_ASSERTION_CROSSWALK.csv) for the working tree based on `50efd137`. Full release sign-off remains open.

**Date:** 2026-12-12
**Branch:** `integration/nidhi-v4-customer-product`
**Test Suites:**
- `tests/e2e-business/nidhiWp28CorrectiveBrowser.test.ts` (`npm run test:ci:nidhi-wp28` against disposable `nidhi_sandbox_wp28`)
- `tests/e2e-business/nidhiBrowserApi.test.ts` (`npm run test:ci:nidhi-browser` against disposable `nidhi_sandbox_browser`)
- `tests/e2e-business/nidhiProvisioning.test.ts` (`npm run test:ci:nidhi-provisioning` against `nidhi_sandbox_prov_ctrl` + `nidhi_sandbox_prov_target`)

---

## 1. Screen Inventory & Before / After Visual Comparison

| Screen Spec | Module / Route | Baseline Reference (`wp25-browser/`) | Corrective WP28 Screenshot (`screenshots/wp28-corrective/`) | Key Business-First Verification |
|---|---|---|---|---|
| **S01** | Role Dashboard (`/nidhi/app`) | [`dashboard-320.png`](../wp25-browser/dashboard-320.png) | [`s01-dashboard-desktop.png`](screenshots/wp28-corrective/s01-dashboard-desktop.png) | Role-scoped overview, branch context selector, zero technical decision controls (`0` `decisionId`/`evidenceHash` inputs). |
| **S02** | Members & KYC (`/nidhi/app/members`) | [`b03-member-approved.png`](../wp25-browser/b03-member-approved.png), [`wp25-nominee-proof.png`](../wp25-browser/wp25-nominee-proof.png) | [`s02-members-desktop.png`](screenshots/wp28-corrective/s02-members-desktop.png) | Embedded compliance & nominee/KYC admission workflow (`wp28SubmitForReviewBtn` / `wp28ApproveAndVerifyBtn`); no standalone `CustomerPolicyDecisionPanel`. |
| **S03** | Shares & Dividends (`/nidhi/app/shares`) | — | [`s03-shares-desktop.png`](screenshots/wp28-corrective/s03-shares-desktop.png) | Embedded share subscription, allotment, certificate, and dividend checks without manual SHA-256 or decision ID entry. |
| **S04 / S06** | Deposits & Maturity (`/nidhi/app/deposits`) | [`b06-rd-receipt-posted.png`](../wp25-browser/b06-rd-receipt-posted.png) | [`s04-deposits-desktop.png`](screenshots/wp28-corrective/s04-deposits-desktop.png) · [`s04-fd-approved-after.png`](screenshots/wp28-corrective/s04-fd-approved-after.png) | Contextual FD quote & apply drawer, live `N01`–`N13` checks, Checker `funding_pending` approval -> matched bank settlement funding -> idempotent replay. |
| **S05** | Secured Lending (`/nidhi/app/lending`) | — | [`s05-lending-desktop.png`](screenshots/wp28-corrective/s05-lending-desktop.png) | Collateral custody/valuation, reducing-balance quote, sanction vs disbursement separation with zero `decisionId` dropdowns. |
| **S06** | Collections (`/nidhi/app/collections`) | — | [`s06-collections-desktop.png`](screenshots/wp28-corrective/s06-collections-desktop.png) | Embedded collection and reversal request workflows with teller/allocation guardrails. |
| **S07 / S08** | Unified Approvals & Exceptions (`/nidhi/app/approvals`) | [`b14-review-acknowledged.png`](../wp25-browser/b14-review-acknowledged.png) | [`s07-approvals-desktop.png`](screenshots/wp28-corrective/s07-approvals-desktop.png) | 6-tab unified inbox, business-readable refs (`loanCode`, `memberName`), historical `"Unknown (legacy record)"` handling, localized stages across 6 languages. |
| **S09** | Compliance Administration (`/nidhi/app/compliance`) | [`wp27-policy-details-drawer.png`](../wp25-browser/wp27-policy-details-drawer.png) *(captured via `NIDHI_BROWSER_EVIDENCE_DIR` in CI)* | [`s09-compliance-desktop.png`](screenshots/wp28-corrective/s09-compliance-desktop.png) | Client-safe `regulatorySourceCatalogue`, zero repeated-letter defaults, 5-viewport (`320`/`390`/`1024`/`1440`/`1920`) zero-overflow verification. |
| **S10** | Teller & Day-End (`/nidhi/app/teller`) | [`b12-teller-reopened.png`](../wp25-browser/b12-teller-reopened.png), [`b13-statement-imported.png`](../wp25-browser/b13-statement-imported.png) | [`s10-teller-desktop.png`](screenshots/wp28-corrective/s10-teller-desktop.png) | Cash session, variance `EXCEPTION_REVIEW` handling, Checker day-close & reopen without manual decision ID entry. |
| **S11** | Accounting & Reports (`/nidhi/app/accounting`) | — | [`s11-accounting-desktop.png`](screenshots/wp28-corrective/s11-accounting-desktop.png) | Manual vouchers, accruals/period closing, Trial Balance & Tally exports reconciling `SUM(debit) == SUM(credit)`. |
| **S12** | Company, Staff & Governance (`/nidhi/app/company`) | [`wp25-staff-handover.png`](../wp25-browser/wp25-staff-handover.png) | [`s12-company-desktop.png`](screenshots/wp28-corrective/s12-company-desktop.png) | Company status, branch limits, separated staff roles/financial grants, handover keeping immutable maker/checker history. |

---

## 2. Six-Locale & Viewport Verification Matrix

| Check | Coverage Verified in Chromium | Captured Artifacts |
|---|---|---|
| **6-Locale Approvals Inbox (`WP28-COR-23`)** | Verified localized rendering (`wp28InboxMyTasks`, tabs, localized stage labels, zero console errors, zero HTTP 500s) for `en`, `ta`, `hi`, `te`, `kn`, `ml`. | [`s07-approvals-en.png`](screenshots/wp28-corrective/s07-approvals-en.png), [`s07-approvals-ta.png`](screenshots/wp28-corrective/s07-approvals-ta.png), [`s07-approvals-hi.png`](screenshots/wp28-corrective/s07-approvals-hi.png), [`s07-approvals-te.png`](screenshots/wp28-corrective/s07-approvals-te.png), [`s07-approvals-kn.png`](screenshots/wp28-corrective/s07-approvals-kn.png), [`s07-approvals-ml.png`](screenshots/wp28-corrective/s07-approvals-ml.png) |
| **Responsive 5-Viewport Containment (`WP28-COR-08`)** | Verified `scrollWidth <= clientWidth` (zero horizontal overflow) on `/nidhi/app/compliance` across `320x640`, `390x844`, `1024x768`, `1440x900`, and `1920x1080`. | Asserted in `nidhiWp28CorrectiveBrowser.test.ts` lines 562–592 |
| **B28 Core & Negative Journeys** | Executed `WP28-COR-01`..`18` & `23`: fixture repair dry-run/idempotent apply, `"Unknown (legacy record)"`, synthetic PNG upload + server SHA-256 check, missing mandatory evidence block (`400`), contextual FD quote/apply/submit/concurrent checker race (`[200, 409]`)/return & revise/idempotent funding replay (`eventId` parity), self-approval `403`, swapped workflow rejection, expired authorization denial, viewer `403`, cross-branch `403`, and SQL GL balance (`SUM(debit) == SUM(credit)`). Additional full-module UI+API journeys (members/KYC/nominees, shares, RD, secured loans, collateral, collections, teller day close/reopen, accounting vouchers/accruals, member portal read-only/interactive, and provisioning) verified in `nidhiBrowserApi.test.ts`, `nidhiProvisioning.test.ts`, and `nidhiWp15`..`wp23`. | `WP28_E2E_EXIT:0`, `BROWSER_EXIT:0` |
