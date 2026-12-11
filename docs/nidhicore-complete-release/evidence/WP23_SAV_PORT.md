# WP23 Evidence — Optional Member Savings & Member Portal (`SAV` & `PORT`)

## Summary
- **Modules Covered:** Optional `SAV` (`US-SAV-001..005`, 5 stories / 10 ACs) and responsive web `PORT` (`US-PORT-001..006`, 6 stories / 12 ACs).
- **Implementation:**
  - `lib/nidhi/deposits/savingsAccount.ts` & `app/api/nidhi/customer/deposits/route.ts`: Member savings account lifecycle (`openSavingsAccount` rejecting cheque facilities `NIDHI_SAVINGS_CHEQUE_FACILITY_PROHIBITED`, `postSavingsDeposit` separating `availableBalance` vs `unclearedBalance`, `withdrawSavings` enforcing cash limits & freeze/hold checks, `creditSavingsInterest` applying qualifying balance caps idempotently, and `freezeOrCloseSavingsAccount` enforcing zero-balance & zero-hold closure).
  - `lib/nidhi/memberPortal.ts`, `lib/nidhi/edition.ts`, `app/api/nidhi/member/route.ts`, `app/nidhi/member/{page,MemberPortalClient}.tsx`, `app/nidhi/member/login/{page,MemberLoginForm}.tsx`: HMAC-SHA256 signed & revocable member portal sessions (`NIDHI_MEMBER_SCOPE_DENIED` blocking cross-member enumeration), responsive V4.2 CSS self-service overview (deposits, savings, loans), service requests, sandbox payments, grievances, and 8 new 6-locale keys (`3,663` web baseline).

## Verification Results (Post-Final Edit)
- `npm.cmd run typecheck`: `0` errors
- `npm.cmd run i18n:check`: passed (`3,663` web keys across `en, ta, hi, te, kn, ml`)
- `npm.cmd run test:nidhi-gates`: `55/55` passed (including `tests/nidhiWp23SavPort.test.ts` `1/1`)
- `npm.cmd run test:calc`: `185/185` passed
- `npm.cmd run test:ci`: `6/6` journal tests passed
- `npm.cmd run test:ci:nidhi-wp23` (fresh MariaDB `127.0.0.1:3307/nidhi_sandbox_wp23_main`, 21 migrations): `3/3` passed

## WP25 status

The former member-number and phone login and unconditional sandbox confirmations were withdrawn. WP25 requires an expiring code, tests member scoping and replay on migrated MySQL, and posts only enabled simulated loan collections through canonical staff reconciliation. Member activity CSVs cover loan collections, FD and RD contributions, and savings activity. They are tenant opt-in and available only to the account's authenticated member. Staff approval for sensitive service requests, staff savings workflows, grievance escalation and native mobile acceptance remain open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
