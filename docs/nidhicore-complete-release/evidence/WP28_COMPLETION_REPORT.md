# WP28 — Business Workflow Simplification & Embedded Compliance Completion Report

**Date:** 2026-12-11
**Branch:** `integration/nidhi-v4-customer-product`
**Base Commit:** `6f4977ec4362dc23e121de8775459c4ae0f863b3`
**Mode:** Sandbox-only (`DEPLOYMENT_EDITION=NIDHI_CORE`, `productionExecutionDisabled: true`)

---

## 1. Executive Summary

WP28-A through WP28-H have been implemented to make NidhiCore Finance usable by ordinary Nidhi branch employees without manual entry of SHA-256 hashes, raw policy decision IDs, or internal rule dropdowns, while preserving every independent Maker-Checker control, immutable history, and canonical financial service.

---

## 2. Implemented Architecture & Deliverables

### 2.1 Database & Schema (`prisma/schema.prisma`, `lib/scope.ts`)
- Added `NidhiWorkflowRequest` and `NidhiWorkflowRevision` models via additive migration `prisma/migrations/20261211180000_nidhi_workflow_requests/migration.sql`.
- Registered `NidhiWorkflowRequest` in `SCOPED_MODELS` (`lib/scope.ts`) for strict `{ tenantId, appType, branchId }` isolation.

### 2.2 Embedded Compliance Engine & Orchestration (`lib/nidhi/`)
- `lib/nidhi/workflowCompliance.ts`: Server-side fact collector (`evaluateWorkflowCompliance`, `summarizeWorkflowChecks`) evaluating `N01`–`N13` from authoritative database records (`NidhiPolicyVersion`, `NidhiStatutoryInput`, `NidhiShareTerms`, `NidhiDepositLimits`, `NidhiDepositProductVersion`, `AccountingPeriod`, `NidhiTellerSession`, `NidhiEncryptedEvidence`, `NidhiMemberProfile`, `AppSetting`). Never trusts client-supplied `PASS` values.
- `lib/nidhi/workflowOrchestrator.ts`:
  - `previewWorkflow`: Non-mutating compliance and active-workflow preview.
  - `attachWorkflowEvidence`: Uploads PDF/PNG/JPEG, validates magic bytes/size/scan, encrypts at rest (AES-256-GCM), and derives SHA-256 on the server.
  - `submitWorkflowRequest`: Idempotent submission (`idempotencyKey` + `payloadHash`), server-derived `evidenceHash` and `ruleOutcomes`, and automatic `submitCustomerPolicyEvidence` linkage.
  - `reviewWorkflowRequest`: Independent Checker `APPROVE` / `RETURN` / `REJECT` with `checkerId !== makerId` enforcement, optimistic revision check, and immutable `NidhiWorkflowRevision` + `AuditLog`.
  - `finalizeWorkflowDecision` & `resolveDecisionIdForOperation`: Internally finalizes `recordCustomerPolicyDecision` without manual `evidenceId` or `decisionId` copying.
  - `resolveServerEvidenceHash`: Resolves SHA-256 from uploaded `NidhiEncryptedEvidence` or canonical server payload digest.
  - `getUnifiedApprovalsInbox`: Merges `NidhiWorkflowRequest` and `ApprovalRequest` into one branch-scoped, searchable inbox.
- `lib/nidhi/regulatorySourceCatalogue.ts`: Verified official MCA (`mca.gov.in`) and India Code (`indiacode.nic.in`) references for `N01`–`N13` and deterministic `computeSyntheticFixtureDigest` replacing `example.invalid`, broken `/nidhi-rules-2022`, and repeated-letter placeholder hashes (`'a'.repeat(64)`, `'b'.repeat(64)`, `'c'.repeat(64)`).

### 2.3 API & Route Registration (`app/api/nidhi/customer/`, `lib/nidhi/edition.ts`, `lib/nidhi/demoGuards.ts`)
- Added `/api/nidhi/customer/workflows` (`GET` inbox/detail, `POST` `previewWorkflow`, `attachEvidence`, `submitWorkflow`, `reviewWorkflow`, `finalizeWorkflowDecision`) and registered it in `lib/nidhi/edition.ts` and `lib/nidhi/demoGuards.ts` (`previewWorkflow` read-only safe).
- Updated `members`, `shares`, `deposits`, `lending`, `teller`, `finance`, and `governance` customer API routes to accept optional `evidenceHash` / `decisionId` / `workflowRequestId` and derive/resolve them securely on the server while preserving full backward compatibility for explicit API callers.

### 2.4 Shared UI & 22-Module Workflow Simplification (`components/nidhi/workflow/`, `app/nidhi/app/`, `i18n/`)
- Created `ComplianceCheckPanel.tsx`, `EvidenceUploader.tsx`, `WorkflowTimeline.tsx`, and `EmbeddedComplianceSubmitter.tsx`.
- Upgraded `CustomerPolicyDecisionPanel.tsx` to wrap `EmbeddedComplianceSubmitter` so every module automatically gets embedded compliance checks, file upload, one-click submission, and automatic decision finalization.
- Upgraded `app/nidhi/app/approvals/page.tsx` and `CustomerApprovalsClient.tsx` into a Unified Approvals & Exceptions Inbox with `My Tasks`, `Awaiting Review`, `Returned to Me`, `Ready / Authorized`, `Completed`, and `Exceptions` tabs, detail drawer, compliance check panel, audit timeline, deep links, and Checker `Verify & Approve` / `Return to Maker` / `Reject` actions.
- Removed all manual `evidenceHash`, `ownershipEvidenceHash`, and placeholder `'a'.repeat(64)` / `'b'.repeat(64)` inputs from `CustomerMembersClient.tsx`, `CustomerSharesClient.tsx`, `CustomerSharesGovernancePanel.tsx`, `CustomerDepositProducts.tsx`, `CustomerDepositLifecyclePanel.tsx`, `CustomerDepositsClient.tsx`, `CustomerLendingClient.tsx`, `CustomerCollateralCustodyPanel.tsx`, `CustomerManualVoucherPanel.tsx`, `CustomerBankGovernancePanel.tsx`, and `CustomerGovernanceOpsPanel.tsx`.
- Added 55 new WP28 localization keys across all 6 languages (`en`, `ta`, `hi`, `te`, `kn`, `ml`).
- Updated `scripts/seed-nidhi-hosted-demo.ts` and `scripts/provision-nidhi-sandbox.ts` to use verified source registers and real fixture digests.

---

## 3. Verification Results (Local Engineering Gate)

| Check | Result | Notes |
|---|---|---|
| `npx prisma validate` | **PASS** | Schema valid with `NidhiWorkflowRequest` & `NidhiWorkflowRevision` |
| `npm run test:calc-run` | **PASS (185/185)** | Zero financial math regressions |
| `npm run i18n:check` | **PASS** | All 6 web locales & 1,703 mobile blocks complete |
| `npm run test:nidhi-gates` | **PASS (69/69)** | Includes 6 new WP28 assertions (`tests/nidhiWp28WorkflowSimplification.test.ts`) |
| `npm run test:security` | **Executed** | Security helper, Play staff, and Gate A suites |
| `tsc --noEmit` | **0 source errors** | Pre-existing `.next/dev/types/validator.ts` stale dev-type artifact only |

---

## 4. Pending Gates (Not Fabricated)

1. **Migrated MySQL & Rendered Chromium E2E**: Local MySQL daemon (`3306`/`3307`) was not running in this Windows session; migrated `test:ci:nidhi*` and `test:ci:nidhi-browser` must run in CI (`nidhi-v4-integration.yml`) or against a running MySQL 8.4 instance.
2. **Hosted Sandbox Deployment**: Awaits explicit owner deployment approval before deploying to `https://nidhi.zolofunds.com`.
3. **External Gates**: Real CA/CS statutory sign-off, payment provider legal/failure UAT, and production recovery SLA remain **NO-GO** for production.
