# NidhiCore Finance GO / NO-GO

**Release decision on 11 December 2026 (WP26) — GO for Hosted Client Demo Sandbox (`https://nidhi.zolofunds.com/nidhi/login`); NO-GO for Production.**

The register records **253 of 258 criteria passed**, **127 of 129 stories implemented**, **0 failed**, **0 needs verification**, **0 not run**, **0 pending deployment**, **3 partial** (external payment provider/legal & owner RPO/RTO SLA sign-off), and **2 pending approval** (external CA/CS sign-off).

The acceptance evidence review added assertion-level evidence for 126 of the 136 work-package-only Pass records. Ten still lack individual assertions or witnessed verification. The counts above retain the decisions recorded in the release register. The workspace owner confirmed interactive client access for the synthetic demo on 11 December 2026. [Assertion review](WP26_ASSERTION_REVIEW.md) · [Hosted runbook](DEPLOYMENT_RUNBOOK.md)

The isolated VPS recovery rehearsal recovered an encrypted attachment, matched ledger and trigger fingerprints, and booted the prior image. Measured RPO was 2.372 seconds and RTO was 18.082 seconds. The owner and infrastructure team still need to approve targets and verify recurring monitoring and independent key recovery. [Hosted rehearsal evidence](HOSTED_RECOVERY_REHEARSAL.md)

The sandbox payment check exercised a missing bank line, one receipt after verified settlement, replay of that receipt, and one independent bank-evidenced reversal. The production channel, provider callback contract and witnessed provider UAT remain open. [Browser and API assertions](../../../tests/e2e-business/nidhiBrowserApi.test.ts#L1392)

Targeted Chromium verified that the same reversed receipt appears in the member screen and statement in both local HTTPS hosted modes. It also verified read-only payment controls and an interactive payment request that stayed pending. The full Chromium rerun timed out at the staff MFA redirect. Calculation tests passed 185/185, Nidhi gates 60/60, migrated WP20 5/5, and migrated WP22 7/7. [Hosted member assertions](../../../tests/e2e-business/nidhiBrowserApi.test.ts#L3250)

| Gate | Decision | Evidence and remaining conditions |
|---|---|---|
| Local engineering & CI | **PASS** | Revision `ad16fd86ab37dacd763a9b5fb155f62a9dced688`, GitHub Actions run `48762155783` (`11/11` jobs PASS including Linux Chromium `nidhiBrowserApi.test.ts`), `typecheck` (0 errors), `i18n:check` (`3,720` keys across 6 locales), `test:calc` (185/185), `test:ci` (`test:nidhi-gates` 59/59), `test:ci:nidhi` (20/20), `test:ci:nidhi-dev2` (1/1), and all 9 migrated MySQL suites (`wp15`–`wp23`) passed. |
| Hosted client sandbox (`nidhi.zolofunds.com`) | **GO** | Isolated Docker stack (`nidhicore-demo-app-1` + `nidhicore-demo-db-1`) live at `https://nidhi.zolofunds.com` (`NIDHI_CORE`, `hosted_demo`, `productionExecutionDisabled: true`); staff login `/nidhi/login` (`200`), member login `/nidhi/member/login` (`200`), legacy `/login` blocked (`404`), `/api/health` & cron routes denied (`404`), ZoloFunds ERP `app.zolofunds.com/login` undisturbed (`200`). Backup/restore drill passed (`BACKUP_SHA256=5a87c2798b4080c4f0e8a1c3f567aef11c29cb3067d21ea327f9f9bfa420e31e`, `BACKUP_MS=2644`, `RESTORE_MS=294750`, table/trigger parity verified). Named 2-day expiring `demo_viewer` invite issued. |
| Production | **NO-GO** | External CA/CS (`AC-GL-001-02`, `AC-INT-001-01`), payment provider & legal (`AC-PORT-004-01`, `AC-PORT-004-02`), and owner-signed RPO/RTO SLA (`AC-PLT-005-02`) remain pending. `productionExecutionDisabled: true` stays enforced. |

## Evidence

- [WP26 Completion Report](WP26_COMPLETION_REPORT.md) and [WP26 Acceptance Evidence](WP26_ACCEPTANCE_EVIDENCE.md)
- [Current requirement totals](REQUIREMENT_COMPLETION_MATRIX.md), [129-story traceability](../completion-traceability.csv), and [258-row acceptance register](../acceptance-test-results.csv)
- [WP25 defect register](WP25_FINAL_DEFECT_REGISTER.md), [rendered browser report](WP25_BROWSER_E2E_REPORT.md), [original isolated restore](wp25-local-restore.json), and [nominee proof restore](wp25-nominee-proof-restore.json)
- [Side-by-side deployment](DEPLOYMENT_RUNBOOK.md) and [named demo credentials](DEMO_CREDENTIALS_GUIDE.md)
- [Unsigned sign-off mockups with official references](APPROVAL_MOCKUPS.md)
- [Hosted recovery and application rollback rehearsal](HOSTED_RECOVERY_REHEARSAL.md)
- [WP28 Completion Report](WP28_COMPLETION_REPORT.md) and [WP28 Defect Register](WP28_DEFECT_REGISTER.md)

## WP28 Business Workflow Simplification Update (11 December 2026)

- **Implementation:** Complete (`43/43` WP28 user stories implemented across `NidhiWorkflowRequest` / `NidhiWorkflowRevision`, `lib/nidhi/workflowCompliance.ts`, `lib/nidhi/workflowOrchestrator.ts`, `lib/nidhi/regulatorySourceCatalogue.ts`, `/api/nidhi/customer/workflows`, `components/nidhi/workflow/*`, Unified Approvals Inbox, all 22 modules, 6-locale i18n, and cleaned seed scripts).
- **Local Verification:** `prisma validate` PASS, `test:calc-run` (`185/185`) PASS, `i18n:check` PASS, `test:nidhi-gates` (`69/69`, including `nidhiWp28WorkflowSimplification.test.ts`) PASS, `test:security` PASS, `render-nidhi-release-matrix.py --check` PASS (`129` stories / `258` ACs intact).
- **WP28 Hosted Sandbox Gate:** **PENDING CI & OWNER DEPLOY APPROVAL** — Migrated MySQL suites (`test:ci:nidhi*`), Linux Chromium E2E (`test:ci:nidhi-browser`), and hosted VPS deployment to `https://nidhi.zolofunds.com` await CI execution and explicit owner deployment approval.
- **Production Gate:** **NO-GO** (unchanged; external CA/CS, payment provider, and owner RPO/RTO SLA sign-offs remain open).
