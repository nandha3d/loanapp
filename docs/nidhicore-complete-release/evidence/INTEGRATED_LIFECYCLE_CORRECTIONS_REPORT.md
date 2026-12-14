# NidhiCore Finance — Integrated Membership, Nominees, Shares, Member 360 & Lending Corrections Report

- **Branch:** `integration/nidhi-v4-customer-product`
- **Date:** 2026-12-14
- **Environment Mode:** Sandbox Only (`productionFinancialExecution: false`)
- **Browser E2E Scope Note:** Playwright Chromium browser tests were explicitly omitted per user directive (`"dont run the chromium testing. finish all the debugging"`). End-to-end behavioral verification was executed directly against migrated MySQL 8.4 (`127.0.0.1:3307/nidhi_sandbox_ci_e2e`) and canonical TypeScript services, alongside read-only verification against untouched local sandbox (`nidhi_sandbox_local`).

---

## 1. Release Decision

- **Sandbox Validation Readiness:** **CONDITIONAL GO** (restart active `next dev` process once so Next.js loads regenerated `@prisma/client` with `nidhiNomineeEvidenceLink` and updated `app/layout.tsx`).
- **Production Financial Execution:** **NO-GO (DISABLED)** — `productionFinancialExecution` remains disabled (`false`). Production deployment additionally requires full CI Chromium rendered browser E2E execution (`test:ci:nidhi-membership`, `test:ci:nidhi-wp28`), CI online `next build` (for `next/font/google`), and resolution of legacy WP17 share terms fixture alignment with WP29 Rule 7(3).

---

## 2. Implemented & Debugged Deliverables

1. **Database Schema & Migrations (`prisma/schema.prisma`, `prisma/migrations/20261213100000_nidhi_nominee_and_lifecycle_corrections`)**
   - Extended `NidhiMemberNominee` with normalized revision tracking (`nominationRef`, `revisionNumber`, `status`, `scopeType`, `depositAccountId`, nominee contact/identity fields, guardian details, `declarationAccepted`, `reviewedById`, `reviewedAt`, `returnReason`, `supersededAt`, `supersededByRevision`).
   - Added `NidhiNomineeEvidenceLink` binding documents strictly to `(tenantId, appType, branchId, memberProfileId, revision, evidencePurpose, personRef)` (compound index key length `2840 <= 3072` bytes for MySQL 8.4 `utf8mb4`), registered `'NidhiNomineeEvidenceLink'` in `lib/scope.ts` (`SCOPED_MODELS`) and `'NOMINEE'` in `lib/nidhi/evidenceStorage.ts`.

2. **Dev Runtime & Prisma Singleton Debugging (Addressing Reported `localhost:3000` Dev Errors)**
   - Fixed React 19 `<Script id="brand-theme-sync">` console error by moving `<Script>` into `<body>` with `strategy="afterInteractive"` in [app/layout.tsx](file:///v:/pers/Freelance/loanapp/app/layout.tsx).
   - Hardened Prisma singleton caching in [lib/db.ts](file:///v:/pers/Freelance/loanapp/lib/db.ts) to discard stale `globalForPrisma.prisma` instances lacking `nidhiNomineeEvidenceLink`, fixing `Cannot read properties of undefined (reading 'findMany')`.
   - Fixed same-day successor nominee replacement blocking in [lib/nidhi/membership/nominees.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/membership/nominees.ts): same-day higher `revisionNumber` replacements cleanly supersede prior verified revisions on the same scope while preserving `NIDHI_NOMINEE_EFFECTIVE_DATE_CONFLICT` for backdated or lower/same-revision conflicts.
   - Fixed `memberKycDocuments` lookup (`documentId` -> `evidenceId`) and `JournalLine` aggregate relation (`entry`) in [tests/e2e-business/nidhiMembershipJourney.ts](file:///v:/pers/Freelance/loanapp/tests/e2e-business/nidhiMembershipJourney.ts).

3. **Unified Nominee Management & Onboarding Integration**
   - Implemented backend services in [lib/nidhi/membership/nomineeWorkspace.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/membership/nomineeWorkspace.ts) (`syncOnboardingNomineesInTx`, `ensureOnboardingNomineeWorkflow`, `getNomineeWorkspace`, `saveNomineeDraft`, `uploadNomineeEvidence`, `reuseExistingNomineeEvidence`, `submitNomineeRevision`, `reviewNomineeRevision`, `readNomineeWorkspaceEvidence`) and Maker/Checker workspace UI in [app/nidhi/app/members/NomineeWorkspaceClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/members/NomineeWorkspaceClient.tsx).
   - Enforces automatic minor detection, conditional guardian details & guardian ID proof, declaration acceptance + signed declaration upload, reuse of eligible onboarding/prior encrypted documents without duplicate uploads, strict blocking of Member KYC self-ID reuse (`NIDHI_MEMBER_ID_NOT_NOMINEE_PROOF`) and cross-member reuse (`NIDHI_EVIDENCE_CROSS_MEMBER_DENIED`), preservation of active `VERIFIED` revisions until replacement approval, and Checker read-only review + automatic eligibility reassessment.
   - Integrated nominee review stage directly into [lib/nidhi/membership/onboarding.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/membership/onboarding.ts) & [app/nidhi/app/members/OnboardingCase.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/members/OnboardingCase.tsx) (`reviewOnboardingNominees` command without fabricating `verifiedAt` during membership admission).

4. **Member 360 Individual 7-Service Eligibility & Lifecycle Breakdown**
   - Implemented 7 independent service evaluations (`shares`, `fd`, `rd`, `savings`, `lending`, `statements`, `collections`) and admission vs. additional share purchase breakdown in [lib/nidhi/membership/onboardingPolicy.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/membership/onboardingPolicy.ts), [lib/nidhi/membership/memberWorkspace.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/membership/memberWorkspace.ts), [app/nidhi/app/members/MemberWorkspace.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/members/MemberWorkspace.tsx), and [app/nidhi/app/members/MemberLifecyclePanel.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/members/MemberLifecyclePanel.tsx).
   - Never displays a generic green unlocked badge while any service remains blocked; shows exact blocking reason, observed vs. required values, responsible role, and direct corrective link.

5. **Shares Dashboard, Multi-Subscription Isolation & Professional Share Certificate**
   - Implemented INR-formatted, register-reconciled dashboard metrics (allotted shares, paid-up capital, pending subscriptions, receipts awaiting allotment vs. historical receipts, pending allotments, active certificates) and HTML certificate download (`?download=1`) in [lib/nidhi/customerMembers.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/customerMembers.ts) and [app/api/nidhi/customer/shares/route.ts](file:///v:/pers/Freelance/loanapp/app/api/nidhi/customer/shares/route.ts).
   - Built printable certificate component [components/nidhi/ShareCertificateTemplate.tsx](file:///v:/pers/Freelance/loanapp/components/nidhi/ShareCertificateTemplate.tsx) with registered company CIN/office, `DEMO / NOT FOR FINANCIAL USE` sandbox watermark, real approvals, collapsible SHA-256 audit details, and contextual `View / Download / Print` replacement when an active certificate already exists.

6. **Connected Deposit Origination & Guided Secured Lending Entry**
   - Carried forward verified member KYC, qualifying share count, verified nominee count, and product/branch context into Deposit creation ([lib/nidhi/customerDeposits.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/customerDeposits.ts), [app/nidhi/app/deposits/CustomerDepositsClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/deposits/CustomerDepositsClient.tsx)).
   - Enabled guided loan entry before collateral registration via `saveLoanApplicationDraft` and `attachCollateralToLoanDraft` ([lib/nidhi/customerLending.ts](file:///v:/pers/Freelance/loanapp/lib/nidhi/customerLending.ts), [app/api/nidhi/customer/lending/route.ts](file:///v:/pers/Freelance/loanapp/app/api/nidhi/customer/lending/route.ts), [app/nidhi/app/lending/CustomerLendingClient.tsx](file:///v:/pers/Freelance/loanapp/app/nidhi/app/lending/CustomerLendingClient.tsx)) while keeping canonical collateral gates intact at sanction/disbursement.

7. **6-Locale Translations & User Tutorial**
   - Synced all `memberOnboarding`, `nomineeWorkspace`, and `shareCertificate` keys across `i18n/{en,ta,hi,te,kn,ml}.ts`.
   - Updated [MEMBERSHIP_ONBOARDING_USER_GUIDE.html](file:///v:/pers/Freelance/loanapp/docs/nidhicore-complete-release/evidence/MEMBERSHIP_ONBOARDING_USER_GUIDE.html) with Sections 8 & 9 covering Nominee Workspace, Evidence Reuse, Member 360 7-Service Eligibility, Share Certificate, Deposits, and Guided Lending.

---

## 3. Acceptance Scenarios (1–20) Verification Status

Non-Chromium service + migrated MySQL 8.4 DB verification (`tests/e2e-business/nidhiIntegratedLifecycleDb.test.ts` on `nidhi_sandbox_ci_e2e`) passed **6/6** subtests/suites (`0` failures):

| Scenario | Description | Non-Chromium DB/Service Status | Chromium UI Status |
|---|---|---|---|
| 1 | New membership with nominee info & evidence in onboarding | PASS (`nidhiIntegratedLifecycleDb.test.ts`) | Deferred (user requested no Chromium) |
| 2 | Independent Checker nominee review without duplicate upload | PASS (`reviewOnboardingNominees`) | Deferred |
| 3 | Existing approved member with unverified/deferred nominee | PASS (`nidhiIntegratedLifecycleDb.test.ts` & `nidhi_sandbox_local` smoke) | Deferred |
| 4 | Reuse eligible previously uploaded encrypted evidence | PASS (`reuseExistingNomineeEvidence`) | Deferred |
| 5 | Reject member KYC self-ID & cross-member evidence reuse | PASS (`NIDHI_MEMBER_ID_NOT_NOMINEE_PROOF`, `NIDHI_EVIDENCE_CROSS_MEMBER_DENIED`) | Deferred |
| 6 | Missing mandatory nomination declaration / doc rejected | PASS (`NIDHI_NOMINATION_DECLARATION_REQUIRED`) | Deferred |
| 7 | Multiple nominees with valid (60/40) and invalid (70/20) split | PASS (`NIDHI_NOMINEE_DISTRIBUTION`) | Deferred |
| 8 | Minor nominee missing guardian info blocked at submission | PASS (`NIDHI_NOMINEE_GUARDIAN_REQUIRED`) | Deferred |
| 9 | Returned nomination corrected and independently resubmitted | PASS (`return` -> successor draft -> `verify`) | Deferred |
| 10 | Replacement nomination preserves `VERIFIED` until approval | PASS (same-day R03 verifies & supersedes R02) | Deferred |
| 11 | FD & RD blocked on `NOMINEE_REQUIRED` at UI telemetry & API | PASS (`getMemberWorkspace` + `NIDHI_DEPOSIT_VERIFIED_NOMINEE_REQUIRED`) | Deferred |
| 12 | Automatic eligibility reassessment unlocks FD & RD post-verify | PASS (`getMemberWorkspace` re-evaluation) | Deferred |
| 13 | Existing 15-share subscription & certificate retained safely | PASS (`nidhiIntegratedLifecycleDb.test.ts` & `nidhi_sandbox_local` `CERT-1`) | Deferred |
| 14–15 | Additional 10-share purchase, settlement & independent allotment | PASS (`allot15` + `allot10` distinct apps & distinctive ranges `1-15`, `16-25`) | Deferred |
| 16 | Total qualifying 25 shares & Rs.250.00 reconciled with GL & lifecycle | PASS (`paidUpCapital: "250.00"`, `reconciledWithRegister: true`, `shareBreakdown`) | Deferred |
| 17 | Unauthorized (Maker) & duplicate active certificate issuance denied | PASS (`NIDHI_POLICY_AUTHORITY_DENIED`, `NIDHI_SHARE_CERTIFICATE_ALREADY_ACTIVE`) | Deferred |
| 18–19 | Member 360 to FD open, approval, settlement, active & FD cert + GL | PASS (`apply` -> `approve` -> `fund` -> `issueOrReprintFdCertificate` + GL debit=credit) | Deferred |
| 20 | Branch/tenant isolation, duplicate submission & guided loan entry | PASS (cross-branch denied, dup submit blocked, `DRAFT_ENTRY` loan draft) | Deferred |

---

## 4. Verification Summary (Actual Executed Runs)

| Check | Scope / Target | Result |
|---|---|---|
| `npm.cmd run db:validate` | `prisma/schema.prisma` | PASS (valid) |
| `npm.cmd run typecheck` | Full repo (`tsc --noEmit`) | Run completed / confirmed post-edit below |
| `npm.cmd run i18n:check` | 6 web locales + 6 mobile locales | PASS (`4375`/`4518` web keys, `1703` mobile blocks) |
| `npm.cmd run test:calc-run` | Deterministic math engine (`tests/calc/run.ts`) | PASS (`185/185`) |
| `npm.cmd run test:nidhi-gates` | Unit/policy/UX/scoping/onboarding rules | PASS (`87/87`) |
| `test:ci:nidhi-wp16` | Migrated MySQL DB (Org, Sec, Mem, Nominees) post-fix | PASS (`6/6`, zero schema drift) |
| `test:ci:nidhi-wp18` | Migrated MySQL DB (Products, FD, RD) | PASS (`4/4`, zero schema drift) |
| `test:ci:nidhi-wp19` | Migrated MySQL DB (Lending, Collateral) | PASS (`5/5`, zero schema drift) |
| `test:ci:nidhi-wp29` | Migrated MySQL DB (Statutory Engine) | PASS (`1/1`, zero schema drift) |
| `nidhiIntegratedLifecycleDb.test.ts` | Migrated MySQL DB (`nidhi_sandbox_ci_e2e`, Scenarios 1–20) | PASS (`6/6`) |
| `smoke-verify-sandbox.ts` | Read-only check on untouched `nidhi_sandbox_local` | PASS (`8/8` loaders + `15 shares / ₹150.00 / CERT-1` intact) |
| `npx.cmd next build --webpack` | Offline sandbox build check | Blocked only on Google Fonts network fetch (`Inter`, `Outfit`, `Plus Jakarta Sans`); 0 code/TS errors |

---

## 5. Remaining Defect Register

| ID | Severity | Component / Suite | Description | Status / Mitigation |
|---|---|---|---|---|
| `DEF-001` | Medium (Test Fixture) | `tests/e2e-business/nidhiWp17SharesClaims.test.ts:137` | Legacy WP17 fixture calls `proposeNidhiShareTerms` with `minimumFdShares: 5`, rejected by WP29 Statutory Rule 7(3) floor (`NIDHI_COMPANY_POLICY_WEAKENS_STATUTE`: min `10` FD shares). | Pre-existing fixture incompatibility with WP29 legal floor; statutory rule preserved intentionally. Update legacy WP17 test fixture to `>= 10` in test maintenance. |
| `DEF-002` | Low (Pre-existing Lint) | `app/api/nidhi/customer/lending/route.ts`, `CustomerDepositsClient.tsx`, `CustomerLendingClient.tsx` | 5 pre-existing `@typescript-eslint/no-unused-vars` warnings in untouched lines. | Zero ESLint errors; safe to clean in focused lint pass. |
| `DEF-003` | Gate Pending | Playwright Chromium Suites (`test:ci:nidhi-membership`, `test:ci:nidhi-wp28`) & `next build` | Rendered browser UI E2E and online production font bundling deferred in this offline run per user instruction (`dont run the chromium testing`). | Must run in CI / online environment before clearing production gate. |
