# WP27 — Compliance UX, Policy Transparency & Financial Traceability

**Branch:** `integration/nidhi-v4-customer-product`
**Date:** 2026-12-11
**Sandbox Mode:** `NIDHI_CORE` (`productionExecutionDisabled: true`)

## 1. Summary of Changes

1. **Policy Version Details Drawer (`CustomerComplianceClient.tsx`, `customerGovernance.ts`)**
   - Added clickable Policy Details drawer for every `PENDING`, `APPROVED`, `EXPIRED`, and `REJECTED` policy version.
   - Displays legal entity (`legalEntityRef`), regulatory regime (`legalRegime`), effective dates (`appliesFrom` – `appliesUntil`), all `N01`–`N13` rule definitions with regulatory source references (`sourceRegister`), configured parameters (`NidhiLendingPolicyTerms`, `NidhiDepositLimits`, `NidhiShareTerms`), evidence hashes (`evidenceHash`, `signedEvidenceHash`), available documents (`SOURCE`, `TEMPLATE`, `ENCRYPTED_EVIDENCE`), maker/checker identities, and approval/rejection history (explicitly noting when pre-WP27 audit entries are synthesized from version/approval tables).
2. **Checker Review Gate & Rejection with Recorded Reason (`policyStore.ts`, `governance/route.ts`, `CustomerComplianceClient.tsx`)**
   - Checker must check the review confirmation box in the Policy Details drawer before `Approve policy version` becomes enabled.
   - Added `rejectSandboxPolicyVersion` (`command: 'rejectPolicyVersion'`) recording an immutable `AuditLog` entry (`nidhi_policy_version_rejected`) with checker identity, branch, timestamp, and reason (min 8 chars), and blocking subsequent approval (`NIDHI_POLICY_ALREADY_REJECTED`).
3. **Recorded Policy Decision Details Drawer (`customerPolicyDecision.ts`, `CustomerComplianceClient.tsx`)**
   - Enriched `listCustomerPolicyDecisions` with linked policy version (`policyVersionCode`, `legalEntityRef`, `legalRegime`), human-readable subject (`subjectLabel` resolved from `NidhiMemberProfile`, `NidhiDepositAccount`, `Loan`), `N01`–`N13` rule outcomes, maker/checker usernames, verified evidence details, validity/expiry, consumption status, and linked `NidhiFinancialEvent` (`id`, `kind`, `sourceRef`, `sequence`, `businessDate`).
4. **Search, Filters, Pagination & Authorized Exports (`CustomerComplianceClient.tsx`, `customerReports.ts`)**
   - Upgraded Policy Versions and Recorded Policy Decisions registers with `FilterBar` + `DataTable` (search, status/command/consumption filters, sorting, pagination).
   - Added authorized CSV exports `POLICY_VERSIONS_REGISTER` and `POLICY_DECISIONS_REGISTER` (with demo watermarks and audit logging; denied with `403` for unauthorized/read-only viewers).
5. **Human-Readable Compliance Warnings, Cross-Navigation & Heading/Label Fixes (`page.tsx`, `CustomerComplianceClient.tsx`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**
   - Mapped all 14 `reviewReasons` codes to plain-language explanations across all 6 locales (`en`, `ta`, `hi`, `te`, `kn`, `ml`) with direct corrective workflow actions.
   - Added cross-workspace links (`Members`, `Deposits`, `Secured Lending`, `Collections & Receipts`, `Approvals`, `Accounting`) preserving `?branch=&lang=&theme=`.
   - Removed duplicate `<h1>` from `app/nidhi/app/compliance/page.tsx`, kept single `<PageHeader as="h1">` in `CustomerComplianceClient.tsx`, fixed blank Evidence tab for non-reviewer roles, and corrected misleading status labels (`Compliant`/`Review required`, `Approved`/`Pending`/`Expired`/`Rejected`, `Allowed`/`Denied`/`Review required`/`Expired`, `CA/CS sign-off required`/`Not required`).
6. **Synthetic Statutory Demo Dataset (`scripts/seed-nidhi-hosted-demo.ts`)**
   - Added idempotent synthetic seeding for `DEMO-POL-V0-EXPIRED` (expired), `DEMO-POL-V2-PENDING` (pending non-overlapping), and `SYNTH-CA-CERT-DEMO-01` / `SYNTH-CA-CERT-DEMO-02-PENDING` statutory inputs without bypassing any regulatory or financial controls.

## 2. Verification Results

- `npx tsc --noEmit`: **PASS** (`0` errors)
- `npx prisma validate`: **PASS**
- `npm run i18n:check`: **PASS** (`3,781` EN/TA/HI keys, `3,924` TE/KN/ML keys)
- `npm run test:calc-run`: **PASS** (`185/185`)
- `npm run test:nidhi-gates`: **PASS** (`63/63`, including `tests/nidhiWp27ComplianceUx.test.ts`)
- `npm run test:ci`: **PASS** (all 24 CI sub-suites)
- `python scripts/render-nidhi-release-matrix.py --check`: **PASS**

## 3. Pending / Approval-Gated Items

- **Linux CI & Rendered Browser E2E (`test:ci:nidhi-browser`)**: Added WP27 Playwright assertions + screenshot captures (`wp27-policy-details-drawer.png`, `wp27-decision-details-drawer.png`) in `tests/e2e-business/nidhiBrowserApi.test.ts`. Local Windows `prisma generate` hit `EPERM` lock on `query_engine-windows.dll.node`; run on Linux CI upon branch push.
- **Hosted Sandbox Deployment (`https://nidhi.zolofunds.com`)**: Awaiting explicit user approval to push, run CI, deploy to Hostinger VPS `187.127.177.121`, and run `nidhi:seed-hosted-demo`.
