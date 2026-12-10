# WP00 — Baseline Gates & 129-Story Codebase Audit

**Date:** 10 December 2026  
**Branch:** `integration/nidhi-v4-customer-product`  
**Baseline SHA:** `d63679d7783c584ee67fd0490bbf566d096d817c`  
**Baseline Docs Commit:** `cfc571ee` (`docs/NidhiCore_UI_Redesign/` and `docs/nidhicore-complete-release/`)  
**Scope Approved:** D2 (Core 119 stories + Optional `SAV` & `PORT` 10 stories = 129 stories, 258 acceptance tests)  
**CA/CS Vectors Policy:** Labelled synthetic vectors, independently computed; marked `pending CA/CS signature` in traceability.

---

## 1. Baseline Gate Verification Results

Executed against local workspace and MariaDB `127.0.0.1:3307` on freshly migrated empty `nidhi_sandbox_wp0_*` schemas (21 Nidhi SQL migrations applied cleanly with `0` schema drift):

| Gate Command | Result | Exact Counts / Observation |
|---|---|---|
| `npx.cmd prisma validate` | Passed | Valid (`prisma/schema.prisma`) |
| `npm.cmd run typecheck` | Passed | `tsc --noEmit` — 0 errors |
| `npm.cmd run i18n:check` | Passed | Web `en` baseline `3,516` keys (`ta`, `hi` `3,516`; `te`, `kn`, `ml` `3,659`), Mobile `1,703` key blocks across 6 locales |
| `npm.cmd run test:calc` | Passed | `185/185` passed, `0` failed |
| `npm.cmd run test:ci` | Passed | All suites passed including `185/185` calc, `6/6` `nidhiJournal`, `17/17` `nidhiGates`, `money-core`, `routing-core`, `security` |
| `npm.cmd run test:ci:nidhi` | Passed | `20/20` passed (`tests/e2e-business/nidhiLedger.test.ts`, `nidhi_sandbox_wp0_ledger`) |
| `npm.cmd run test:ci:nidhi-dev2` | Passed | `1/1` passed (`tests/e2e-business/nidhiDeveloper2.test.ts`, `nidhi_sandbox_wp0_dev2`) |
| `npm.cmd run test:ci:nidhi-browser` | Passed | `1/1` passed in `190s` (`tests/e2e-business/nidhiBrowserApi.test.ts`, `nidhi_sandbox_wp0_browser`) |
| `npm.cmd run test:ci:nidhi-provisioning` | Failed (env conflict) | Failed at `tests/e2e-business/nidhiProvisioning.test.ts:74`: Next.js loaded local workstation `.env.local` (`NIDHI_ENVIRONMENT=sandbox`, `NIDHI_TENANT_ID=nidhi-sandbox-local`, `NIDHI_ORIGIN=http://127.0.0.1:3000`) while test sets `DEPLOYMENT_EDITION=ZOLOFUND` and deletes `NIDHI_*` from `process.env`, causing `NIDHI_EDITION_CONFIG_INVALID` in `lib/nidhi/edition.ts:73`. CI runners do not have `.env.local`. |

### Environment Notes (Windows PowerShell 5.1)
- PowerShell execution policy blocks `npx.ps1`/`npm.ps1`; use `npx.cmd` and `npm.cmd` (or `node`).
- Sandbox blocks writes to `.git/index.lock`; `git add`, `git commit`, and `git push` require running outside sandbox (`BypassSandbox: true`).
- `next dev` inside Playwright/provisioning E2E appends `.next*/types/**/*.ts` entries to `tsconfig.json`; restore `tsconfig.json` after local E2E runs so the working tree remains clean.

---

## 2. Classification Summary (129 User Stories)

Recomputed directly from [`completion-traceability.csv`](../completion-traceability.csv):

- **Implemented-unverified-AC:** `6` (`US-FD-001`, `US-RD-001`, `US-RD-002`, `US-LON-005`, `US-GL-002`, `US-GL-004`) — existing tests cover core flows, but individual acceptance criteria (`AC-*`) were not executed one-by-one in WP00.
- **Partial:** `94` — backend primitives, UI views, or tests exist for parts of the story, with concrete UI, backend, negative-test, or lifecycle gaps recorded per story.
- **Missing:** `29` — no implementation or Nidhi-scoped surface exists (`SAV` ×5, `PORT` ×5, `COL` ×4, `ORG-006`, `MEM-002`, `SHR-005`, `FD-002`, `LON-006`, `TEL-003`, `GL-003`, `INT-003`, `INT-005`, `BNK-001`, `BNK-005`, `REG-005`, `REC-004`, `DOC-005`, `AUD-004`).

---

## 3. PORT Decision (Flutter vs Responsive Web)

Audit of `mobile/lib/features/nidhi/nidhi_workspace_screen.dart` and `mobile/lib/features/borrower/`:
- `nidhi_workspace_screen.dart` is strictly a **staff-facing** read-only branch directory (`customers`, `loans`, `members`, `deposits` + RD schedule modal) with no member login, member scoping, statements, requests, payments, or grievances.
- `mobile/lib/features/borrower/` (`borrower_login_screen.dart`, `borrower_dashboard_screen.dart`, `borrower_pay_screen.dart`, `borrower_service.dart`) models microlending loans and chits only and hits `/api/v1/borrower/*`, which `isNidhiSandboxRoute` in `lib/nidhi/edition.ts` explicitly blocks in `NIDHI_CORE`.
- **Decision (per WP23 plan rule):** Implement `US-PORT-001..005` as a **responsive web member portal** under the Nidhi edition (e.g. `/nidhi/member/*`), preserving staff web workspace `US-PORT-006` and leaving Flutter untouched rather than rebuilding a separate mobile member app in one WP.

---

## 4. Known Defects Identified in WP00 Audit (To Fix in Target WPs)

Every money-logic fix must first have a failing test demonstrating the defect (`STABLE-1`) and ship with a regression test that would have caught it (`TEST-3`):

1. **WP15 (`US-INT-004`):** `computeEntityWithholdingInTx` (`lib/nidhi/payouts/payoutEngine.ts:107-108`) throws `NIDHI_WITHHOLDING_IDENTITY_REQUIRED` on missing PAN instead of applying `missingPanRatePct` stored on `NidhiWithholdingPolicy`.
2. **WP15 / WP18 (`US-FD-005`, `US-INT-004`):** `computeSettlementQuote` (`lib/nidhi/deposits/settlement.ts:162`) hardcodes `taxWithheld = new DepositDecimal(0)` and `terms.ts` restricts `taxTreatment` to `'SYNTHETIC_NO_WITHHOLDING'`.
3. **WP16 (`US-SEC-005`):** `/api/nidhi/customer/governance` (`app/api/nidhi/customer/governance/route.ts:64`) makes `reviewNotes` optional so `REJECT` succeeds without a reason, and `evaluateNidhiApprovalFromServer` does not re-verify payload hash drift on `ApprovalRequest`.
4. **WP16 / WP17 (`US-MEM-006`, `US-SHR-003`):** `getNidhiCustomerMembersData`, `getNidhiCustomerMemberDetail`, and `listNidhiMembers` compute member `shareCount` from `nidhiShareTransaction` (`allotment`) while ignoring `NidhiShareTransfer` (`transfersIn`/`transfersOut`).
5. **WP19 (`US-LON-001`, `US-LON-002`, `US-INT-002`):** `app/nidhi/app/lending/CustomerLendingClient.tsx` (`L321-328`) reads undefined `quoteOutput` keys (`eligible`, `requestedPrincipal`, `maxLtvPct`, `annualRatePct`) instead of `quoteNidhiSecuredLoanFromServer` response keys (`maxEligibleAmount`, `ltvPct`, `maxAllowedRatePct`, `totalPayable`, `schedule`), and hardcodes `collateralClass: 'FD_LIEN'` (`L464, L505`).
6. **WP20 (`US-PAY-002`, `US-PAY-003`):** Digital collections (`confirmNidhiDigitalCollectionInTx` in `lib/nidhi/collections.ts:1044`) pass `mode: 'BRANCH_CASH'` to `postNidhiRecurringReceiptInTx`, and `nidhiPostingPlan.ts:25-27` maps `loan_repaid` (used by both verified UPI and cheque `CLEARED`) to debit `branch_cash` instead of `bank_account`.
7. **WP20 (`US-PAY-004`):** `CustomerCollectionsClient.tsx:630-656` hardcodes `status="POSTED"` on `ReceiptTemplate` even for `REVERSED` receipts and omits `allocations`/`journalReference`; `getReceipt` hardcodes `upiReference: null`.
8. **WP20 (`US-TEL-005`):** `reopenNidhiBusinessDayInTx` (`lib/nidhi/teller.ts:857`) hard-deletes `DayClosingLog` (`tx.dayClosingLog.delete`) instead of preserving an immutable closed/reopened audit record.
9. **WP21 (`US-RPT-001`, `US-MEM-006`):** `getNidhiCustomerDashboard` (`lib/nidhi/customerDashboard.ts:50-53, 84-89`) sums deposit `contractedAmount` and loan `principal` instead of server-computed posted balances and effective outstanding principal.
10. **WP22 (`US-REG-003`, `US-PLT-002`):** `assertNidhiDepositCapacity` (`lib/nidhi/deposits/accounts.ts`) checks `NidhiDepositLimits.maximumDepositLiability` without enforcing the statutory `20 × Net Owned Funds` cap from `NidhiStatutoryInput`, and `quoteNidhiSecuredLoanFromServer` (`lib/nidhi/lending.ts:582`) passes `isFirstNamedJointHolder: true` hardcoded for `GOLD`/`PROPERTY`.

---

## 5. Gap Backlog Grouped by Target Work Package

- **WP14 — Hosted Demo Foundation (9 stories: `US-SEC-001, 002, 003, 006`, `US-AUD-001, 002`, `US-PLT-001, 005, 006`):**
  - Additive `hosted_demo` workspace profile (`NODE_ENV=production` allowed only under verified HTTPS origin + DB host allowlist + `nidhi_sandbox_*` schema + `NIDHI_DEMO_MODE=read_only|interactive`), `nidhi_demo_viewer` read-only role with server-side mutation denial, persistent demo banner (6 locales), export/print watermark, operator-issued 7-day single-use invites + revocation, notification/egress sink, idempotent reconciled seed/reset script, `Dockerfile`, `docker-compose.hosted-demo.yml`, `/api/health`, login throttling E2E, cross-branch negative API E2E, `AuditLog` `correlationId` + append-only proof, access-review export.
- **WP15 — Financial Rules & Ledger (13 stories: `US-GL-001..007`, `US-INT-001..006`):**
  - Versioned CoA/posting rules view & approval, manual voucher (maker/checker), subledger reconciliation UI/API, P&L / Balance Sheet / Cash Flow / Cash-Bank Book, FY-end carry-forward & period close, compounding option + loan EMI/reschedule + calculation trace table, daily/periodic accrual runner, `missingPanRatePct` + 15G/15H + TDS remittance, accrual correction browser E2E, independently computed synthetic vectors (`pending CA/CS signature`).
- **WP16 — Company, People & Approvals (14 stories: `US-ORG-001..006`, `US-SEC-004, 005`, `US-MEM-001..006`):**
  - Maker/checker legal ID revisions + uniqueness, operating activation/restriction status, branch `planned->approved->active->inactive` lifecycle & closure/account reassignment, versioned branch authority limits & over-limit approval routing, interbranch transfer UI/API, DB-versioned approval rules, unified approvals inbox with amounts/reject-reason/hash-drift verification, CIF creation + duplicate fuzzy match queue, Nidhi KYC upload/verify/reject, Member 360 transfer-aware shares & posted balances, multi-nominee split UI.
- **WP17 — Shares & Exceptional Claims (7 stories: `US-SHR-001..005`, `US-MEM-007`, `US-FD-007`):**
  - Share subscription cancellation/refund, authorised share capital ceiling, certificate endorsement/split on transfer, dividend browser E2E, share redemption/refund/transmission (`REDEEMED`/`TRANSMITTED`), deceased/disputed member exit & deposit nominee/legal-heir claim workflows with evidence, approval, and ledger settlement.
- **WP18 — Deposits & Schemes (16 stories: `US-PRD-001..005`, `US-FD-001..006`, `US-RD-001..005`):**
  - Initial deposit scheme creation UI (`proposeDepositProduct`), named/versioned loan schemes, tier overlap & scheme retirement, deposit/loan quote schedule & expiry UI, FD certificate issue/reprint/watermark, FD/RD accrual API/UI, collateral substitution, settlement withholding & quote rejection, premature closure accrual adjustment & E2E, RD schedule/overdue/reschedule UI, RD maturity/renewal E2E.
- **WP19 — Secured Lending & Collateral (14 stories: `US-LON-001..007`, `US-COL-001..007`):**
  - Fix `CustomerLendingClient` quote binding & multi-class collateral picker (`GOLD`, `PROPERTY`, `FD_LIEN`), loan application & sanction expiry, disbursement rechecks, part-payment & foreclosure quote/execution, loan closure certificate & unsettled-cheque check, Nidhi gold appraisal intake, property encumbrance intake, physical packet/barcode/vault + dual-custody acceptance, immutable custody movement & discrepancy exceptions, revaluation history & LTV breach review, separate collateral release approval & handover evidence, recovery disposal/auction & proceeds allocation.
- **WP20 — Cash & Banking (16 stories: `US-PAY-001..006`, `US-TEL-001..005`, `US-BNK-001..005`):**
  - Fix UPI/cheque `bank_account` GL debit leg, multi-target unified collection (`fd_installment`, `fee`), cheque clearing for deposits & editable dishonour reason, fix `ReceiptTemplate` reversed status + item allocations + reprint audit, collection reversal negative E2E, cash handover UI/API & offline exception queue, per-till teller session + prior-day balance check, standalone teller cash receipt/payment + limits, vault/drawer CoA & dual-ack transfer, cash overage/shortage GL suspense, day-close blockers & immutable reopen, bank account CRUD/approval, bank reconciliation workbench & reconciliation close statement, payout batch maturity & browser E2E.
- **WP21 — Arrears & Reports (10 stories: `US-REC-001..005`, `US-RPT-001..005`):**
  - Nidhi aged arrears dashboard/worklist, persisted asset classification run & maker-checker upgrade/override, idempotent provisioning batch + GL posting, recovery case/task/notice workbench, OTS/settlement/write-off approval & accounting, dashboard posted-balance fix + KPI drill-down, historical `asOf` registers & member/deposit/loan statements, P&L & Balance Sheet exports, policy-versioned historical compliance & NDH-3 sign-off, separated export permission + async export queue.
- **WP22 — Compliance, Documents & Audit (19 stories: `US-REG-001..007`, `US-DOC-001..005`, `US-AUD-003..005`, `US-PLT-002..004, 007`):**
  - Structured rule catalogue + all 31 negative contracts, Nidhi declaration operating-status transitions, enforce 20× NOF & Rule 14 reserve hold + fix v1 snapshot, fix `GOLD`/`PROPERTY` joint-holder check, 3-year branch profitability gate, NDH-1/2/3/4 statutory calendar & SRN filing, persisted exceptions with severity/SLA, server PDF/checksum/watermarked documents, Nidhi document upload/signed URL/retention, template registry & approval, reminder outbox & consent preferences, grievance intake/SLA/export, privacy retention & anonymization, incident register, auditor evidence bundle, unified error envelope + `Idempotency-Key` + outbox dead-letter + Nidhi business-date scheduler + opening-balance migration importer.
- **WP23 — Optional Expansion: SAV + PORT (11 stories: `US-SAV-001..005`, `US-PORT-001..006`):**
  - Savings product/account models & opening, deposits/clearing/GL, concurrency-locked withdrawals & limits, interest calculation/credit/withholding, freeze/closure/statements; responsive web Nidhi member portal (`/nidhi/member/*`) with member auth, 360 overview & statements, self-service requests, sandbox-adapter online payments, and member inbox/grievance/preferences.
- **WP24 — Full Regression, Deploy & Release:**
  - Execute B01–B16 + X01–X03 interactive browser journeys, 8-width responsive checks across all routes, fresh migration rehearsal, security/abuse checks, Hostinger VPS deployment (pending MCP inspection & user approval per step), live HTTPS D0/D1 verification, individual demo invites, runbook & `FINAL_GO_NO_GO.md`.

---

## 6. Traceability Artifacts Created/Updated

- [`completion-traceability.csv`](../completion-traceability.csv) — all 129 rows classified with `gap_summary`, `evidence_files`, `target_wp`, `commit_sha`, `ca_cs_signoff`.
- [`acceptance-test-results.csv`](../acceptance-test-results.csv) — all 258 baseline acceptance tests (`AC-*`) linked to `user_story_id` and `wp`, initialized `Not run`.
- [`REQUIREMENT_COMPLETION_MATRIX.md`](REQUIREMENT_COMPLETION_MATRIX.md) — module-level counts and WP release tracking.
