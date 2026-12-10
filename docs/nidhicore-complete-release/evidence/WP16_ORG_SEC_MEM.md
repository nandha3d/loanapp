# WP16 Evidence — Company, People & Approvals (`ORG` + `SEC` + `MEM`)

**Branch:** `integration/nidhi-v4-customer-product`  
**Work Package:** WP16 (`US-ORG-001`..`US-ORG-006`, `US-SEC-004`..`US-SEC-005` + `US-SEC-006` pending-task reassignment, `US-MEM-001`..`US-MEM-006`; `14` tracked WP16 stories, `28` acceptance criteria)  

## Implemented Deliverables

1. **Organisation & Branch Governance (`lib/nidhi/orgGovernance.ts`, `lib/nidhi/orgLifecycle.ts`, `lib/nidhi/customerAdmin.ts`, `app/api/nidhi/customer/company/route.ts`, `app/nidhi/app/company/{page,CustomerCompanyClient,CustomerOrgGovernanceTab}.tsx`)**:
   - Added pure Zod validators & evaluators in `lib/nidhi/orgGovernance.ts` for company legal revisions, operating-mode origination vs servicing gating (`evaluateOperatingModeAction`), planned-branch activation eligibility (`evaluateBranchActivationEligibility`), versioned branch authority limits (`evaluateBranchAuthorityLimit`), and fail-closed approval rules (`evaluateApprovalRuleVersion`).
   - Added transactional Maker-Checker workflows in `lib/nidhi/orgLifecycle.ts` covering legal profile revisions with deployment-wide `registrationNumber` uniqueness (`NIDHI_REGISTRATION_NUMBER_DUPLICATE`) and full prior-value retention, company operating activation & `suspended_servicing_only` suspension, `planned -> active` branch activation with profitability/filing/permission checks, versioned branch authority limits, controlled branch closure (`requestBranchClosure` / `approveBranchClosure`) reassigning customers/members to a target branch without altering historical ledger records, and balanced inter-branch transfer out/in + pair clearing (`postInterbranchTransfer`, `getInterbranchClearingOverview`, `reconcileNidhiBranchPair`).
   - Exposed all `ORG` actions on `/api/nidhi/customer/company` and added the V4.2 `CustomerOrgGovernanceTab` UI integrated into `/nidhi/app/company` with 6-locale dictionary support.

2. **Approvals Hardening & Pending Task Reassignment (`lib/nidhi/approvals.ts`, `lib/nidhi/customerGovernance.ts`, `lib/nidhi/staffAdmin.ts`, `app/api/nidhi/customer/{governance,staff}/route.ts`, `app/nidhi/app/approvals/CustomerApprovalsClient.tsx`)**:
   - Hardened `evaluateNidhiApprovalFromServer` in `lib/nidhi/approvals.ts` to enforce non-empty rejection reason (`NIDHI_REJECT_REASON_REQUIRED`), canonical SHA-256 `payloadHash` verification (`NIDHI_STALE_APPROVAL_PAYLOAD_MODIFIED`), and concurrency lock so duplicate/parallel approvals cannot double-execute.
   - Enriched the approval inbox in `lib/nidhi/customerGovernance.ts` and `CustomerApprovalsClient.tsx` to display canonical `payloadHash` and pass `expectedPayloadHash` on decisions.
   - Added `reassignPendingNidhiTasks` in `lib/nidhi/staffAdmin.ts` and `POST /api/nidhi/customer/staff` (`reassignPendingTasks`) to transfer pending `AccountingApproval` and `ApprovalRequest` ownership cleanly while preserving historical creators/approvers in immutable audit records.

3. **Member Onboarding, Duplicate Screening, KYC Verification & Member 360 (`lib/nidhi/membership/{duplicateMatch,members}.ts`, `lib/nidhi/customerMembers.ts`, `lib/nidhi/demoGuards.ts`, `app/api/nidhi/customer/members/route.ts`, `app/nidhi/app/members/{CustomerMembersClient,CustomerMembersKycPanel}.tsx`, `i18n/{en,ta,hi,te,kn,ml}.ts`)**:
   - Added pure exact (PAN/phone/customerCode) and fuzzy (Levenshtein/Jaccard name + DOB/Aadhaar last 4) duplicate candidate screening in `lib/nidhi/membership/duplicateMatch.ts` with masked PII output (`screenMemberDuplicates`, added to `NIDHI_SAFE_READ_POST_ACTIONS`).
   - Enforced individual-only member candidate creation (`NIDHI_ENTITY_MEMBERSHIP_PROHIBITED`), atomic `verification_pending -> approved` admission, and company-wide `memberNumber` uniqueness (`NIDHI_MEMBER_NUMBER_DUPLICATE`) in `lib/nidhi/membership/members.ts` and `lib/nidhi/customerMembers.ts`.
   - Added KYC verification/rejection workflow (`reviewMemberKyc`), duplicate resolution (`resolveMemberDuplicate`), and `CustomerMembersKycPanel.tsx` on `/nidhi/app/members` plus `nidhi_sensitive_member_viewed` audit logging.
   - Reconciled Member 360 (`getNidhiCustomerMembersData` & `getNidhiCustomerMemberDetail`) so `shareCount` / `netShareCount` include `EXECUTED` `NidhiShareTransfer` movements and deposits reflect `postedPrincipal` + `accruedInterest`.
   - Added 25 new 6-locale translation keys (`3,592` web baseline keys).

## Verification Evidence (Observed After Final Code/Test Edit)

- `npx.cmd prisma validate`: **PASS** (exit 0)
- `npm.cmd run typecheck` (`tsc --noEmit`): **PASS** (0 errors)
- `npm.cmd run i18n:check`: **PASS** (`3,592` web baseline keys complete across `ta`, `hi`, `te`, `kn`, `ml`; `1,703` mobile blocks complete)
- `npm.cmd run test:calc`: **PASS** (`185/185`, failed `0`)
- `npm.cmd run test:ci`: **PASS** (`6/6` `nidhi-journal`, `28/28` `nidhi-gates` including `2` new suites in `tests/nidhiWp16OrgSecMem.test.ts`, and all CI checks green)
- `npm.cmd run test:ci:nidhi-wp16` (`tests/e2e-business/nidhiWp16OrgSecMem.test.ts` on freshly migrated MariaDB `127.0.0.1:3307/nidhi_sandbox_wp16_org`, 21 SQL migrations, `NIDHI_SKIP_PRISMA_GENERATE=1`): **PASS** (`4/4` — company/branch lifecycle, approval hardening & task reassignment, entity block/duplicate/KYC/unique member ID/Member 360)
- `npm.cmd run test:ci:nidhi-wp15` (`tests/e2e-business/nidhiWp15Ledger.test.ts` on `nidhi_sandbox_wp16_wp15`): **PASS** (`4/4`)
- `npm.cmd run test:ci:nidhi` (`tests/e2e-business/nidhiLedger.test.ts` on `nidhi_sandbox_wp16_ledger`): **PASS** (`20/20`)
- `npm.cmd run test:ci:nidhi-dev2` (`tests/e2e-business/nidhiDeveloper2.test.ts` on `nidhi_sandbox_wp16_dev2`): **PASS** (`1/1`)
- `npm.cmd run test:ci:nidhi-browser` (`tests/e2e-business/nidhiBrowserApi.test.ts` on `nidhi_sandbox_wp16_browser`): **PASS** (`1/1`)

## Residual Scope / Honest `Partial` Disclosures

- `US-ORG-004` (`AC-ORG-004-02` remains `Partial`): `evaluateBranchAuthorityLimit` proves versioned limit evaluation and over-limit approval routing in unit/MySQL tests, while automatic interception across every downstream financial origination endpoint is deferred to WP18–WP20 product wiring.
- `US-SEC-004` (`AC-SEC-004-01` remains `Partial`): `evaluateApprovalRuleVersion` provides fail-closed versioned rule checks in tests, while `commandRules` in `lib/nidhi/policy.ts` are code-versioned rather than stored as a dynamic DB rule matrix per action/amount/branch tier.
- `US-MEM-005` (`AC-MEM-005-01`, `AC-MEM-005-02` remain `Partial`): Nominee multi-row revisions, split/minor validation, prior-version retention, and Maker-Checker verification work end-to-end, while the UI captures `evidenceHash` rather than multipart binary document upload and member-initiated portal authentication belongs to WP23 (`PORT`).

## WP25 status

The migrated WP16 suite passed its four tests. The handover case expects the original requester ID to change and fails the original acceptance requirement for immutable creator attribution. Universal over-limit interception, approved command-rule versions and upload of actual nominee evidence remain open. [Current defect register](WP25_FINAL_DEFECT_REGISTER.md) · [Acceptance matrix](REQUIREMENT_COMPLETION_MATRIX.md).
