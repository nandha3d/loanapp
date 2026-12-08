# NidhiCore V4 customer workflow audit

This page records the December 8 pre-corrective audit. The [V4.1 readiness report](V4_1_FINAL_CUSTOMER_READINESS.md) supersedes its completion assessments. The integration run on `ce178a05` failed on deposits overflow at 1440px. Several entries below described API coverage as rendered customer workflows. Those distinctions are recorded in the current action matrix.

The audit started at `334b9f33` on `integration/nidhi-v4-customer-product`. The owner confirmed that customer UAT is local in EnvKit. Hosted deployment and production financial execution are deferred.

## Integration ancestry

The integration branch incorporates `f4612551` (PRs #24–#31, the PR #23 `nidhi-care` baseline, and all WP05–WP11 feature branches). Commit `ce178a05` added customer controls and authenticated API coverage. The remaining workflow and verification gaps are tracked in the V4.1 readiness report.

## Customer workflow coverage

| Area | Implemented at the audit baseline | Completed customer workflow & evidence |
| --- | --- | --- |
| Provisioning | Local workspace deployment profile and tenant gate | Developer registry and isolated target setup merged in [PR #26](https://github.com/nandha3d/loanapp/pull/26), verified end-to-end with Mailpit invitation delivery, authenticator enrollment, and first-admin onboarding in [PR #31](https://github.com/nandha3d/loanapp/pull/31). |
| Staff and company | Staff register, authority management, company profile, branch creation and password changes | Completed staff invitation delivery/acceptance and authenticator enrollment in PRs #28, #30, and #31. Updated DB-delegated `assertSandboxPolicyAuthority` checks across `lib/nidhi/{approvals,teller,reports,lending}.ts` so granted Makers and Checkers operate across customer routes without env-only blocks. |
| Members and shares | Membership and KYC application, approval API, share request and registers | Added Maker admission/nominee/share/dividend policy decision targets (`CustomerPolicyDecisionPanel`) plus customer UI and `/api/nidhi/customer/{members,shares}` commands for membership approval, member detail inspection, nominee proposal/verification, share terms propose/approve, share subscription, allotment, certificate issue/reprint/view, share transfer, dividend declaration/batch preparation, and member exit. |
| FD and RD | Deposit quote, application, account and settlement registers | Added customer UI and `/api/nidhi/customer/deposits` workflows for Maker policy decisions (`openDeposit`, `fundFixedDeposit`, `postRdReceipt`, `accrualCorrection`, `approveSettlement`, `settlementLiability`, `maturityPayout`, `unclaimedClaim`), FD approval and bank-line funding, RD installment receipts, contribution reversal, accrual corrections, maturity/premature/unclaimed settlements, renewal, and payout triggers. |
| Secured lending | Loan quote, loan register and checker funding UI | Added lending terms propose/approve, Maker policy decision recording (`sanctionLoan`, `fundLoanApproval`, `fundLoanLedger`, `settleLoan`), Checker sanction and disbursement controls, Maker self-sanction 403 enforcement, and full loan settlement with collateral release across `/nidhi/app/lending` and `/api/nidhi/customer/lending`. |
| Collection and teller | Collection quote, printable receipt view, teller session and day-close preview | Added Maker policy decision recording (`collectionLoanRepayment`, `reverseEvent`, `chequeClear`, `dayClose`, `dayReopen`), Checker cash collection posting, verified UPI/bank digital confirmation, allocation-backed collection reversal, full cheque receive/present/clear/return controls, and teller exact/variance close and business-day reopen across `/nidhi/app/{collections,teller}` and `/api/nidhi/customer/{collections,teller}`. |
| Accounting and banking | Trial balance, period and payout registers, Tally manifest creation | Added withholding policy propose/approve, periodic payout preview, Maker policy decision recording (`approvePayoutBatch`, `confirmPayoutAttempt`, `recordPayoutOutcome`, `bankSplitSettle`), payout batch approve/export/confirm/outcome/return/retry, bank-split settlement, bank/Tally downloads, and historical as-of Trial Balance CSV export across `/nidhi/app/accounting` and `/api/nidhi/customer/finance`. |
| Governance and reporting | Approval and exception register, statutory inputs and compliance view | Added `lib/nidhi/customerPolicyDecision.ts`, `components/nidhi/CustomerPolicyDecisionPanel.tsx`, and `/api/nidhi/customer/governance` (`recordPolicyDecision` with server-computed SHA-256 intent references across 31 target kinds and Maker-only gate), ApprovalRequest evaluate/approve/reject UI, and `lib/nidhi/customerReports.ts` in-memory masked CSV downloads across all 11 `NIDHI_REPORT_CATALOGUE` report types plus `compliance`. |

## Local verification results

- `npx tsc --noEmit`: passed (0 errors).
- `npm run i18n:check`: passed (`3378` web baseline keys complete across `en`, `ta`, `hi`, `te`, `kn`, `ml`; mobile complete).
- `npm run test:calc` & `npm run test:ci`: passed (`185/185` calculations, `6/6` Nidhi journal tests, `17/17` Nidhi gate tests, security/routing/money-core suites).
- EnvKit MariaDB 8.4.4 (`127.0.0.1:3307`) migrated CI verification across 21 Nidhi SQL migrations with 0 schema drift (`prisma validate` valid):
  - `test:e2e-nidhi-ledger`: passed `20/20`.
  - `test:e2e-nidhi-browser`: passed `1/1` (`tests/e2e-business/nidhiBrowserApi.test.ts` Chromium + API verification covering V3 + all 6 V4 Maker -> PolicyDecision -> Checker customer workflows and persisted DB state).

Note: Customer UAT (isolated hosting/data, pilot roles) and production financial execution remain gated; merge into `nidhi-care` awaits green GitHub Integration CI on the pushed head commit of `integration/nidhi-v4-customer-product`.
