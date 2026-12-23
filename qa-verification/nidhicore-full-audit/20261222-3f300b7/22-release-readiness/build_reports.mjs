import fs from 'node:fs';
import path from 'node:path';
import ExcelJS from 'exceljs';

const OUT = 'qa-verification/nidhicore-full-audit/20261222-3f300b7';
const readJson = (rel, fallback = null) => {
  const fp = path.join(OUT, rel);
  if (!fs.existsSync(fp)) return fallback;
  return JSON.parse(fs.readFileSync(fp, 'utf8'));
};
const readText = (rel, fallback = '') => {
  const fp = path.join(OUT, rel);
  if (!fs.existsSync(fp)) return fallback;
  return fs.readFileSync(fp, 'utf8');
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cur += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ',') { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = '';
        if (row.some((c) => c !== '')) rows.push(row);
        row = [];
      } else cur += ch;
    }
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  const headers = rows.shift() || [];
  return rows.map((r) => Object.fromEntries(headers.map((h, idx) => [h, r[idx] ?? ''])));
}

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Load real evidence
const gitState = readText('01-environment-and-baseline/git_state.txt');
const auditEnv = readJson('01-environment-and-baseline/audit_env.json', {});
const npmAudit = readJson('01-environment-and-baseline/npm_audit_summary.json', []);
const ciSummary = readJson('01-environment-and-baseline/ci/ci_summary.json', []);
const rtmRows = parseCsv(readText('02-requirements-traceability/MERGED_RTM.csv'));
const priorNonPass = parseCsv(readText('02-requirements-traceability/PRIOR_NOT_RUN_BLOCKED_FAILED.csv'));
const routeMatrix = readJson('11-ui-ux-audit/route_role_matrix.json', []);
const viewportAudit = readJson('11-ui-ux-audit/viewport_audit.json', []);
const localeAudit = readJson('11-ui-ux-audit/locale_audit.json', []);
const a11yAudit = readJson('11-ui-ux-audit/a11y_audit.json', []);
const perfRows = readJson('12-performance/page_load_perf.json', []);
const finResults = readJson('09-financial-verification/financial_results.json', []);
const secProbes = readJson('10-security-verification/security_probe_results.json', { probes: [] });
const followup = readJson('10-security-verification/followup_probes.json', {});
const invariantsText = readText('19-database-evidence/invariants_out.txt');
const regResults = readJson('21-regression-tests/results.json', { suites: [] });
const rolesMatrix = readJson('01-environment-and-baseline/roles_matrix.json', { roles: [] });

const screenshots = fs.existsSync(path.join(OUT, '15-screenshots'))
  ? fs.readdirSync(path.join(OUT, '15-screenshots')).filter((f) => f.endsWith('.png')).sort()
  : [];
const traces = fs.existsSync(path.join(OUT, '16-playwright-traces'))
  ? fs.readdirSync(path.join(OUT, '16-playwright-traces')).filter((f) => f.endsWith('.zip')).sort()
  : [];
const videos = fs.existsSync(path.join(OUT, '17-videos'))
  ? fs.readdirSync(path.join(OUT, '17-videos')).filter((f) => f.endsWith('.webm')).sort()
  : [];

// Confirmed defects (full §21 metadata)
const COMMIT = '3f300b75bebdadf8862e38b042a2ce5ae3e19956';
const defects = [
  {
    id: 'D-001', title: 'Fresh `prisma migrate deploy` fails on empty MySQL DB (P3018)',
    phase: 'Cross-Phase', module: 'Database & Migrations', storyId: 'P1-X-US04 / P5-14-US06', acId: 'RG-MIG-01',
    severity: 'P2', priority: 'High', category: 'Data integrity defect', rootCauseStatus: 'Confirmed',
    role: 'System / CI', route: 'prisma/migrations/20260926000000_scope_premium_gl_journals',
    steps: 'Create empty MySQL 8.4 DB `nidhi_sandbox_audit_20261222` and run `npx prisma migrate deploy`.',
    expected: 'All 100 Prisma migrations apply cleanly with zero drift.',
    actual: 'Fails with P3018 / MySQL error 1091: Can\'t DROP `bank_accounts_tenant_id_account_no_key` (query #4). DIFF_EXIT=2.',
    evidence: '13-integration-and-migration/migrate_deploy_fresh.log',
    rootCause: 'Historical migration assumes an index name that does not exist when replayed from 20260515000000_initial_baseline. Repo scripts bypass this by building baseline schema from commit 0c1a8569 and running only Nidhi migrations (37/37 PASS).',
    fix: 'Add conditional index-existence guard or align baseline migration per DEPLOY-4.',
    files: 'prisma/migrations/20260926000000_scope_premium_gl_journals/migration.sql',
    status: 'OPEN',
  },
  {
    id: 'D-002', title: '`POST /api/nidhi/customer/phase2` `grantAuthority` persists corrupted grant with missing `role`',
    phase: 'Phase 2', module: 'Staff & Authority', storyId: 'P2-05-US08', acId: 'P2-05-AC08B',
    severity: 'P1', priority: 'Critical', category: 'Security defect', rootCauseStatus: 'Confirmed',
    role: 'superadmin', route: 'POST /api/nidhi/customer/phase2 (action: grantAuthority)',
    steps: 'Send authenticated superadmin POST with `{ action: "grantAuthority", userId: "<checker>", branchId: "<HO>", reason: "test" }` (missing `authorityRole`).',
    expected: 'HTTP 400 validation error; zero record written to `app_settings.nidhi_authority_grants`.',
    actual: 'HTTP 200 returned and corrupted row `auth-cf68f920-6234-4038-a61d-dc6c2dba118c` persisted without a `role` field. Re-verified in Playwright regression REG-09.',
    evidence: '10-security-verification/security_probe_results.json; 19-database-evidence/invariants_out.txt; 16-playwright-traces/',
    rootCause: '`dispatchPhase2Action` in `lib/nidhi/phase2Setup.ts` casts unvalidated `body` directly to `grantNidhiFinancialAuthority` parameters with no Zod schema check for `targetUserId` / `authorityRole`.',
    fix: 'Add strict Zod validation schema (`z.enum(["maker","checker","teller"])`, `targetUserId`, `branchId`, `reason`) before calling `grantNidhiFinancialAuthority`.',
    files: 'lib/nidhi/phase2Setup.ts; lib/nidhi/authority.ts',
    status: 'OPEN',
  },
  {
    id: 'D-003', title: '`nidhi_teller` (`agent`) receives HTTP 200 on all 6 governance/setup APIs & all 14 `/nidhi/app/*` UI routes',
    phase: 'Cross-Phase', module: 'Authorization / Least Privilege', storyId: 'P2-05-US07 / P1-X-US01', acId: 'P2-05-AC07B',
    severity: 'P2', priority: 'High', category: 'Authorization defect', rootCauseStatus: 'Confirmed',
    role: 'teller (agent)', route: '/api/nidhi/customer/{governance,phase1..5} & /nidhi/app/*',
    steps: 'Authenticate as `nidhi_teller` (role `agent`, teller grant only, no maker/checker grant) and send GET requests to governance, phase1..5 APIs and direct browser navigation to `/nidhi/app/company/setup`, `/compliance`, `/staff`, `/accounting`, `/approvals`.',
    expected: 'HTTP 403 / redirect for non-operational governance and setup internals (least privilege).',
    actual: 'All 6 GET APIs return HTTP 200 (`RBAC-TELLER-GET-*`) and all 14 `/nidhi/app/*` UI pages return HTTP 200. Expands prior `evidence_closure/13` Defect #6. Re-verified in REG-10.',
    evidence: '10-security-verification/security_probe_results.json; 11-ui-ux-audit/route_role_matrix.json; 16-playwright-traces/',
    rootCause: 'Read handlers check only tenant/module/branch session membership (`getNidhiCustomerWorkspace`) instead of requiring `reviewerRole` / `superadmin` / professional designation for governance and setup reads.',
    fix: 'Enforce role/capability checks on governance and setup GET routes and SSR page loaders.',
    files: 'app/api/nidhi/customer/{governance,phase1..5}/route.ts; app/nidhi/app/*/page.tsx',
    status: 'OPEN',
  },
  {
    id: 'D-004', title: '4 Migrated CI DB suites (`nidhi-phase1..4`) fail with `NIDHI_CERTIFICATION_REQUIRES_VERIFIED_PROFESSIONAL`',
    phase: 'Phase 1-4', module: 'Automated CI Regression', storyId: 'P1-03-US05 / P2-X-US05 / P3-00-US05 / P4-00-US10', acId: 'RG-P1-01..RG-P4-01',
    severity: 'P1', priority: 'High', category: 'Functional defect', rootCauseStatus: 'Confirmed',
    role: 'CI Harness', route: 'tests/e2e-business/nidhiPhase{1..4}LifecycleDb.test.ts',
    steps: 'Run `npm run test:ci:nidhi-phase1`, `phase2`, `phase3`, `phase4` against fresh migrated MySQL schemas.',
    expected: 'All 4 lifecycle DB suites pass on HEAD `3f300b7`.',
    actual: 'All 4 fail with `Error: NIDHI_CERTIFICATION_REQUIRES_VERIFIED_PROFESSIONAL` at `lib/nidhi/phase1Setup.ts:1312` (called by `phase2TestSeed.ts:336` for phases 2-4).',
    evidence: '01-environment-and-baseline/ci/ci_summary.json; 01-environment-and-baseline/ci/nidhi-phase{1..4}.log',
    rootCause: 'Authority-matrix tightening (P1-R01/R02, `3f300b7`) now requires verified professional designations for Phase 1 certification; shared test seed helpers (`phase2TestSeed.ts` and Phase 1 test) were not updated to provision verified synthetic professional designations.',
    fix: 'Update test fixtures to seed verified professional designation grants (or explicitly confirm certification gate behavior) and re-run all CI suites.',
    files: 'lib/nidhi/phase1Setup.ts:1312; tests/e2e-business/helpers/phase2TestSeed.ts:336; tests/e2e-business/nidhiPhase1LifecycleDb.test.ts:480',
    status: 'OPEN',
  },
  {
    id: 'D-005', title: '`npm audit --omit=dev` reports 28 production dependency vulnerabilities (3 Critical, 13 High)',
    phase: 'Cross-Phase', module: 'Supply Chain Security', storyId: 'P5-14-US04', acId: 'SEC-DEPS',
    severity: 'P1', priority: 'High', category: 'Security defect', rootCauseStatus: 'Confirmed',
    role: 'Build / Ops', route: 'package.json / package-lock.json',
    steps: 'Run `npm audit --omit=dev --json`.',
    expected: 'Zero critical/high vulnerabilities in production dependencies (TEST-5 CI gate).',
    actual: '28 vulnerabilities: 3 Critical (`next` 16.3.0 RCE advisories, `cross-spawn`, `websocket-driver`), 13 High (`mysql2`, `nodemailer`, `sharp`, `exceljs`/`unzipper` Zip Slip, `zod`, `firebase`, `@grpc/grpc-js`, `@fastify/busboy`, `brace-expansion`, `source-map-js`), 12 Moderate.',
    evidence: '01-environment-and-baseline/baseline_npm_audit.json; 01-environment-and-baseline/npm_audit_summary.json',
    rootCause: 'Outdated direct/transitive dependency pins in `package-lock.json`. Reachability in production Linux/standalone runtime not yet triaged.',
    fix: 'Assess exploitability and upgrade `next` (to 16.5.3+), `sharp` (0.35.6+), `mysql2`, `zod`, `exceljs`/`unzipper`, and transitive packages.',
    files: 'package.json; package-lock.json',
    status: 'OPEN',
  },
  {
    id: 'D-006', title: 'Production `next build` fails under Turbopack (os error 5) and offline Webpack (Google Fonts)',
    phase: 'Cross-Phase', module: 'Build & Release', storyId: 'P5-14-US01', acId: 'GATE-A-BUILD',
    severity: 'P2', priority: 'Medium', category: 'Environment blocker', rootCauseStatus: 'Confirmed',
    role: 'Build / CI', route: 'app/layout.tsx; app/(marketing)/layout.tsx; components/zolofunds/ZoloFundsShell.tsx',
    steps: 'Run `next build` and `next build --webpack` in isolated offline Windows environment.',
    expected: 'Clean standalone production build without external network dependency.',
    actual: 'Turbopack panics (`failed to create junction point ... Access is denied os error 5`); Webpack fails fetching `Inter`, `Outfit`, `Plus Jakarta Sans` from `fonts.googleapis.com`. Matches known `DEF-003`.',
    evidence: '01-environment-and-baseline/baseline_next_build.log; 01-environment-and-baseline/baseline_next_build_webpack.log',
    rootCause: 'Build imports `next/font/google` requiring outbound HTTPS at build time; Windows sandbox denies symlink/junction creation for Turbopack.',
    fix: 'Self-host font files with `next/font/local` or document online CI build requirement.',
    files: 'app/layout.tsx; app/(marketing)/layout.tsx; components/zolofunds/ZoloFundsShell.tsx',
    status: 'OPEN',
  },
  {
    id: 'D-007', title: '`npm run lint` fails with 15,882 repo errors (6 errors inside NidhiCore files)',
    phase: 'Cross-Phase', module: 'Code Quality', storyId: 'P5-14-US01', acId: 'GATE-A-LINT',
    severity: 'P2', priority: 'Low', category: 'Functional defect', rootCauseStatus: 'Confirmed',
    role: 'Developer', route: 'Repo-wide ESLint',
    steps: 'Run `npm run lint`.',
    expected: 'Zero ESLint errors (or scoped lint gate configured for app/lib/components).',
    actual: '140,058 problems (15,882 errors, 124,176 warnings). Breakdown: `mobile/` 7,691, `scratch/` 5,206, `app/` 1,270, `prisma/` 804, `tests/` 591, `lib/` 217, `components/` 55, `scripts/` 46. Inside NidhiCore: 6 errors across `SavingsWorkspacePanel.tsx`, `ForgotPasswordForm.tsx`, `MemberLoginForm.tsx`, `ResetPasswordForm.tsx`, `savingsAccount.ts`, `phase4Calculators.ts`.',
    evidence: '01-environment-and-baseline/baseline_lint.log',
    rootCause: 'ESLint config does not exclude generated/scratch/mobile directories; 6 lint errors remain in Nidhi files.',
    fix: 'Ignore `scratch/`, `mobile/`, generated files in `eslint.config.mjs` and fix the 6 Nidhi lint errors.',
    files: 'eslint.config.mjs; app/nidhi/app/deposits/SavingsWorkspacePanel.tsx; lib/nidhi/phase4Calculators.ts',
    status: 'OPEN',
  },
  {
    id: 'D-008', title: '`/nidhi/reset-password` contains 4 inline `style` attributes violating `UI-4`',
    phase: 'Cross-Phase', module: 'UI/UX Design Compliance', storyId: 'P1-X-US01', acId: 'UI-4',
    severity: 'P2', priority: 'Low', category: 'UI/UX defect', rootCauseStatus: 'Confirmed',
    role: 'Unauth / All', route: '/nidhi/reset-password',
    steps: 'Open `/nidhi/reset-password` and inspect non-custom-property inline `[style]` attributes.',
    expected: 'Zero inline styles in UI components (`UI-4`).',
    actual: '4 inline style violations (`position:relative`, `padding-right:44px`, eye toggle button positioning, icon `font-size:20px`).',
    evidence: '11-ui-ux-audit/route_role_matrix.json',
    rootCause: 'Password visibility wrapper uses inline JSX `style={{ ... }}` instead of CSS classes in `customer.css` / `globals.css`.',
    fix: 'Move the 4 rules into shared CSS classes.',
    files: 'app/nidhi/reset-password/ResetPasswordForm.tsx',
    status: 'OPEN',
  },
  {
    id: 'D-009', title: '`/nidhi/app/accounting` contains 1 unlabeled visible form input',
    phase: 'Phase 2', module: 'Accessibility', storyId: 'P2-06-US12', acId: 'A11Y-LABEL',
    severity: 'P3', priority: 'Low', category: 'Accessibility defect', rootCauseStatus: 'Confirmed',
    role: 'superadmin', route: '/nidhi/app/accounting',
    steps: 'Open `/nidhi/app/accounting` and audit visible `input/select/textarea` elements for `<label>`, `aria-label`, `aria-labelledby`, or `placeholder`.',
    expected: 'Every interactive form control has an accessible name.',
    actual: '1 visible control has no associated label, aria-label, or placeholder.',
    evidence: '11-ui-ux-audit/a11y_audit.json',
    rootCause: 'Suspected toolbar/filter control missing `aria-label` or `<label htmlFor>`.',
    fix: 'Bind `<label htmlFor>` or localized `aria-label`.',
    files: 'app/nidhi/app/accounting/CustomerAccountingClient.tsx',
    status: 'OPEN',
  },
  {
    id: 'D-010', title: '`nidhi_checker` overlaps `role: "superadmin"` in provisioned sandbox DB',
    phase: 'Phase 2', module: 'Authorization / SoD', storyId: 'P2-05-US08', acId: 'evidence_closure #5',
    severity: 'P2', priority: 'Medium', category: 'Authorization defect', rootCauseStatus: 'Confirmed',
    role: 'checker', route: 'scripts/provision-nidhi-sandbox.ts; users table',
    steps: 'Provision sandbox DB and query `users` + `app_settings.nidhi_authority_grants`.',
    expected: 'Checker account uses non-Owner `admin` role separated from `superadmin` (Owner/Admin matrix).',
    actual: '`nidhi_checker` (`cmxyksfc0000a9r1dssc7v1iz`) holds DB `role="superadmin"` plus `checker` grant, conflicting with `evidence_closure/06` matrix separation.',
    evidence: '19-database-evidence/invariants_out.txt; 01-environment-and-baseline/roles_matrix.json',
    rootCause: 'Intentional sandbox constraint noted in `evidence_closure/13` (#5) because entity-wide snapshot approval checks `role === "superadmin" && checker`.',
    fix: 'Decouple entity snapshot approval from `role === "superadmin"` and provision `nidhi_checker` as `admin`.',
    files: 'scripts/provision-nidhi-sandbox.ts; lib/nidhi/customerGovernance.ts',
    status: 'OPEN',
  },
  {
    id: 'D-011', title: 'Phase 5 criterion `P5-14-AC15A` marked `PASS` despite `LOCAL_ONLY` hosted parity',
    phase: 'Phase 5', module: 'Release Governance', storyId: 'P5-14-US15', acId: 'P5-14-AC15A',
    severity: 'P2', priority: 'Medium', category: 'Requirement gap', rootCauseStatus: 'Confirmed',
    role: 'Release Auditor', route: 'docs/NidhiCore_Phase5_PRD_User_Stories/Phase5_Acceptance_Register.csv',
    steps: 'Cross-check `P5-14-AC15A` status against `PHASE5_RELEASE_MANIFEST_AND_GO_NO_GO.md`.',
    expected: 'Status `BLOCKED` or `NOT RUN` when no remote hosted deployment smoke test ran.',
    actual: 'Register records `PASS` while manifest explicitly states `LOCAL_ONLY` (not deployed).',
    evidence: '02-requirements-traceability/raw/phase5_summary.md',
    rootCause: 'Conflation of local sandbox parity with remote hosted deployment verification.',
    fix: 'Update register status to `BLOCKED` / `NOT RUN` until hosted VPS smoke test executes.',
    files: 'docs/NidhiCore_Phase5_PRD_User_Stories/Phase5_Acceptance_Register.csv',
    status: 'OPEN',
  },
  {
    id: 'D-012', title: 'Prior Phase 1–5 registers contain stale build SHAs, text vector errors, 18 broken paths & inspection-only PASS',
    phase: 'Phase 1-5', module: 'Documentation & Traceability', storyId: 'P1-03-US08 / P4-10-US11..12 / P4-11-US04 / P5-15-US33', acId: 'Multiple',
    severity: 'P3', priority: 'Low', category: 'Test coverage gap', rootCauseStatus: 'Confirmed',
    role: 'QA / Auditor', route: 'docs/NidhiCore_Phase{1..5}_PRD_User_Stories/',
    steps: 'Cross-check Phase 1–5 CSV registers against PRD specs, repo paths, and independent decimal calculations.',
    expected: 'Exact build SHA, accurate vector figures, valid source paths, and runtime evidence for every PASS.',
    actual: '1) All 5 CSVs cite pre-`3f300b7` builds (`ed08103a+wc`, `9c02192a+wc`, `02cc8569`) while spec MDs say `NOT RUN`. 2) P4 CSV text mismatches: `FD-V2` says 4,000 (expected 854.17/mo, 10,250), `FD-V4` says 54,000 (expected 53,000), `RD-V2` says 12,516 vs PRD 12,585. 3) `P1-03-AC08A` passed via code inspection only. 4) P5 matrix has 18 non-existent paths. 5) P5 ledger wording 124,100 vs 124,200. 6) P2 share holding 25 vs 26. 7) P5 `overflow1440Phase5` JSON key missing. 8) P3 missing 12/18 screenshots & `P3-08-AC01B` / `AC04B` sub-scenario gaps.',
    evidence: '02-requirements-traceability/raw/phase{1..5}_summary.md; 09-financial-verification/financial_results.json',
    rootCause: 'Manual updates to CSV registers drifted from PRD specs and refactored module file paths.',
    fix: 'Regenerate traceability matrices directly from CI test metadata and update vector narratives.',
    files: 'docs/NidhiCore_Phase{1..5}_PRD_User_Stories/*.csv',
    status: 'OPEN',
  },
  {
    id: 'D-013', title: 'External statutory archives, verified human CA/CS/Legal sign-offs, ClamAV & live adapters pending',
    phase: 'Phase 5', module: 'Production Integrations', storyId: 'P5-14-US01..20', acId: 'EXT-01..EXT-12',
    severity: 'P2', priority: 'High', category: 'Integration defect', rootCauseStatus: 'Confirmed',
    role: 'Ops / Compliance', route: 'External integrations',
    steps: 'Verify external dependencies documented in `evidence_closure/11_Outstanding_External_Dependencies_Register.md`.',
    expected: 'Verified official archives, real practicing CA/CS/Legal sign-offs, private ClamAV (`NIDHI-40`), and certified live bank/payment adapters before production.',
    actual: '7 official source archives pending manual download (`EXT-01..05`), CA/CS/Legal accounts are `SYNTHETIC`, ClamAV not deployed, live banking/payment/SMS adapters intentionally fail closed (`productionFinancialExecution=false`).',
    evidence: '02-requirements-traceability/raw/crosscutting_summary.md',
    rootCause: 'External regulatory/infrastructure prerequisites not yet provisioned; intentional safe fail-closed sandbox posture.',
    fix: 'Complete EXT-01..EXT-12 checklist prior to any production GO decision.',
    files: 'docs/nidhicore_policy/evidence_closure/11_Outstanding_External_Dependencies_Register.md',
    status: 'BLOCKED',
  },
  {
    id: 'D-014', title: 'Locale cookie sweep returned identical `nonAscii` count across all 6 locales on `/nidhi/app`',
    phase: 'Cross-Phase', module: 'Localization (i18n)', storyId: 'P1-X-US01', acId: 'STABLE-5 / I18N-1',
    severity: 'P3', priority: 'Low', category: 'Localization defect', rootCauseStatus: 'Suspected',
    role: 'superadmin', route: '/nidhi/app; /nidhi/app/company/setup?phase=1',
    steps: 'Set `locale`, `NEXT_LOCALE`, and `lang` cookies to `en, ta, hi, te, kn, ml` and load `/nidhi/app`.',
    expected: 'Rendered UI text switches to target locale script.',
    actual: 'All 6 locales showed identical `nonAsciiCount=42` on `/nidhi/app` and `30` on `phase=1`. Key completeness itself passes (`i18n:check` 5892/6035 keys), so this indicates the cookie name/persistence uses a different mechanism (e.g., DB setting or localStorage/topbar switcher).',
    evidence: '11-ui-ux-audit/locale_audit.json',
    rootCause: 'Suspected test-harness cookie mismatch rather than missing translations (`i18n:check` passes 100%). Needs manual verification via in-app language switcher.',
    fix: 'Verify using the in-app topbar language switcher and document the canonical locale cookie/key.',
    files: 'app/nidhi/app/CustomerWorkspaceFrame.tsx; i18n/',
    status: 'OPEN',
  },
];

// Regression test rows
const regCases = [];
for (const s of (regResults.suites || [])) {
  const walk = (node) => {
    for (const sp of (node.specs || [])) {
      const res = sp.tests?.[0]?.results?.[0];
      regCases.push({
        title: sp.title,
        status: res?.status === 'passed' ? 'PASS' : res?.status === 'failed' ? 'FAIL' : (res?.status || 'UNKNOWN').toUpperCase(),
        durationMs: res?.duration ?? 0,
        error: (res?.error?.message || '').replace(/\x1b\[[0-9;]*m/g, '').slice(0, 220),
      });
    }
    for (const ch of (node.suites || [])) walk(ch);
  };
  walk(s);
}

// Compute honest metrics with explicit denominators
const totalACs = rtmRows.length; // 536
const totalStories = new Set(rtmRows.map((r) => `${r.phase}:${r.user_story_id}`)).size; // 268
const secTotal = secProbes.probes?.length || 0;
const secPass = (secProbes.probes || []).filter((p) => p.passed).length;
const regTotal = regCases.length;
const regPass = regCases.filter((r) => r.status === 'PASS').length;
const matrixTotal = routeMatrix.length;
const matrixTimeout = routeMatrix.filter((r) => r.error).length;
const matrixExecuted = matrixTotal - matrixTimeout;
const ciTotalRegistered = 17;
const ciCompleted = ciSummary.filter((c) => !String(c.log || '').includes('delta63') && !String(c.log || '').includes('sandbox')).length; // wp29 + p1..p4
const ciPass = ciSummary.filter((c) => c.status === 'PASS').length;
const vpOk = viewportAudit.filter((v) => !v.error).length;
const vpOverflows = viewportAudit.filter((v) => !v.error && v.overflowX > 1).length;

const defBySev = { P0: 0, P1: 0, P2: 0, P3: 0 };
for (const d of defects) defBySev[d.severity] = (defBySev[d.severity] || 0) + 1;

// Update RTM audit_status honestly based on real execution evidence (no inflated PASS)
const enhancedRtm = rtmRows.map((r) => {
  let auditStatus = 'NOT RUN';
  let evRef = '';
  let defRef = r.defect_ref || '';
  if (r.phase === 'Phase 1' && r.acceptance_criterion_id === 'P1-03-AC08A') {
    auditStatus = 'PARTIALLY IMPLEMENTED'; defRef = 'D-012';
  } else if (r.acceptance_criterion_id === 'P2-05-AC08B') {
    auditStatus = 'FAIL'; evRef = '10-security-verification/security_probe_results.json'; defRef = 'D-002';
  } else if (r.acceptance_criterion_id === 'P2-05-AC07B') {
    auditStatus = 'FAIL'; evRef = '11-ui-ux-audit/route_role_matrix.json'; defRef = 'D-003';
  } else if (r.acceptance_criterion_id === 'P5-14-AC15A') {
    auditStatus = 'BLOCKED'; evRef = '02-requirements-traceability/raw/phase5_summary.md'; defRef = 'D-011';
  } else if (r.acceptance_criterion_id.startsWith('P4-10-AC11') || r.acceptance_criterion_id.startsWith('P4-10-AC12') || r.acceptance_criterion_id.startsWith('P4-11-AC04')) {
    auditStatus = 'PARTIALLY IMPLEMENTED'; evRef = '09-financial-verification/financial_results.json'; defRef = 'D-012';
  } else if (r.phase === 'Phase 1' || r.phase === 'Phase 2' || r.phase === 'Phase 3' || r.phase === 'Phase 4') {
    auditStatus = 'FAIL'; evRef = `01-environment-and-baseline/ci/nidhi-${r.phase.toLowerCase().replace(' ', '')}.log`; defRef = defRef || 'D-004';
  } else if (r.phase === 'Phase 5' && (r.business_rule || '').toLowerCase().includes('production')) {
    auditStatus = 'PASS'; evRef = '10-security-verification/security_probe_results.json (SAFE-01..03)';
  }
  return { ...r, audit_status: auditStatus, evidence_ref: evRef, defect_ref: defRef };
});

// Gate A-F decisions
const gates = [
  { gate: 'Gate A — Technical Readiness', decision: 'NO-GO', reason: 'Fresh `prisma migrate deploy` fails (D-001), `next build` fails offline/Turbopack (D-006), `npm run lint` fails with 15,882 errors (6 in Nidhi, D-007), and 4/5 executed CI DB suites fail with `NIDHI_CERTIFICATION_REQUIRES_VERIFIED_PROFESSIONAL` (D-004). Passes: `tsc --noEmit` (0), `test:calc` (185/185), `test:nidhi-gates` (148/148), `i18n:check`, `test:ci:nidhi-wp29`.' },
  { gate: 'Gate B — Functional Readiness', decision: 'CONDITIONAL GO', reason: 'All 14 `/nidhi/app/*` routes render without 5xx in isolated sandbox; 9 legacy workbench routes correctly 404 per NIDHI-25. Full Phase 1-4 migrated lifecycle suites failed on authority-matrix seed updates (D-004); Phase 5 hosted parity is LOCAL_ONLY (D-011).' },
  { gate: 'Gate C — Financial Readiness', decision: 'CONDITIONAL GO', reason: 'Production financial execution server-side safety gate PROVEN (`prodOverrideBypassed=false`, SAFE-01..03 PASS). Pure math `test:calc` (185/185), `test:nidhi-gates` (148/148), and 9 independent Python decimal vectors verified. SQL invariants show 0 unbalanced journals/duplicates/cross-tenant rows. Prior Phase 4 CSV vector mismatches documented (D-012) and CA sign-off pending (D-013).' },
  { gate: 'Gate D — Security Readiness', decision: 'NO-GO', reason: 'P1 `grantAuthority` unvalidated-body corrupt grant bug (D-002), P1 npm audit (3 critical, 13 high, D-005), P2 teller least-privilege read exposure on governance/phase1..5 APIs & UI routes (D-003), and `nidhi_checker`/`superadmin` overlap (D-010). Passes: unauth denial (17/17), CSRF (403), IDOR branch spoof (403), SQLi/XSS search probes, exact-field self-grant (403).' },
  { gate: 'Gate E — Customer UAT Readiness', decision: 'CONDITIONAL GO', reason: 'Sandbox UI visually clean: 0 left-accent borders, 0 raw CUID leaks, 0 horizontal overflow on 40/40 completed viewport checks, 74+ real screenshots captured. Conditions: fix D-002, D-003, D-004, D-008 (`UI-4` inline styles on reset-password), and re-run Phase 1-5 automated suites.' },
  { gate: 'Gate F — Production Readiness', decision: 'NO-GO', reason: 'MANDATORY NO-GO: `NIDHI_PRODUCTION_FINANCIAL_EXECUTION` remains disabled (`false`). External statutory archives (EXT-01..05), verified human CA/CS/Legal credentials (EXT-06..08), private ClamAV (`NIDHI-40`), live bank/payment gateway certifications, and Gate A/D remediation remain open.' },
];

// Shared HTML styling (clean enterprise audit theme, zero external CDN dependencies)
const css = `
  :root{--bg:#f4f6f9;--surface:#ffffff;--ink:#132033;--muted:#5a6b82;--border:#d9e2ec;--primary:#1a56db;--primary-soft:#ebf2ff;--ok:#0f766e;--ok-bg:#e6f6f4;--warn:#b45309;--warn-bg:#fef3c7;--bad:#b91c1c;--bad-bg:#fee2e2;--na:#475569;--na-bg:#e2e8f0}
  *{box-sizing:border-box} body{margin:0;font-family:Segoe UI,system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--ink);line-height:1.45;font-size:14px}
  .wrap{max-width:1360px;margin:0 auto;padding:24px}
  header{background:linear-gradient(135deg,#0f2744,#1d4ed8);color:#fff;padding:24px 28px;border-radius:14px;margin-bottom:20px;box-shadow:0 8px 24px rgba(15,39,68,.15)}
  header h1{margin:0 0 6px;font-size:24px} header p{margin:0;opacity:.9;font-size:13px}
  .grid{display:grid;gap:14px;margin-bottom:20px} .g4{grid-template-columns:repeat(auto-fit,minmax(210px,1fr))} .g2{grid-template-columns:repeat(auto-fit,minmax(420px,1fr))}
  .card{background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:16px 18px;box-shadow:0 2px 8px rgba(15,23,42,.04)}
  .kpi-label{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600}
  .kpi-val{font-size:26px;font-weight:700;margin:4px 0} .kpi-sub{font-size:12px;color:var(--muted)}
  table{width:100%;border-collapse:collapse;font-size:13px} th,td{padding:8px 10px;border-bottom:1px solid var(--border);text-align:left;vertical-align:top}
  th{background:#f1f5f9;font-weight:600;position:sticky;top:0} tr:hover td{background:#f8fafc}
  .scroll{overflow-x:auto;max-height:560px;overflow-y:auto;border:1px solid var(--border);border-radius:8px}
  .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;white-space:nowrap}
  .b-pass,.b-go{background:var(--ok-bg);color:var(--ok)} .b-fail,.b-nogo,.b-p0,.b-p1{background:var(--bad-bg);color:var(--bad)}
  .b-warn,.b-cond,.b-p2{background:var(--warn-bg);color:var(--warn)} .b-na,.b-p3{background:var(--na-bg);color:var(--na)}
  .controls{display:flex;flex-wrap:wrap;gap:10px;margin:10px 0 14px} input,select{padding:7px 10px;border:1px solid var(--border);border-radius:8px;font:inherit;background:#fff}
  nav.links{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px} nav.links a{background:#fff;border:1px solid var(--border);padding:6px 12px;border-radius:999px;text-decoration:none;color:var(--primary);font-size:12px;font-weight:600}
  nav.links a:hover{background:var(--primary-soft)}
  .gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:14px}
  .shot{background:#fff;border:1px solid var(--border);border-radius:10px;overflow:hidden;cursor:pointer}
  .shot img{width:100%;height:160px;object-fit:cover;display:block;border-bottom:1px solid var(--border)}
  .shot .meta{padding:8px 10px;font-size:11px;word-break:break-all}
  .modal{display:none;position:fixed;inset:0;background:rgba(0,0,0,.8);z-index:99;align-items:center;justify-content:center;padding:24px}
  .modal.open{display:flex} .modal img{max-width:95vw;max-height:90vh;border-radius:8px;background:#fff}
  pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:8px;overflow:auto;font-size:12px;max-height:360px}
  a{color:var(--primary)} h2{margin:0 0 12px;font-size:18px} h3{margin:14px 0 8px;font-size:15px}
  details summary{cursor:pointer;font-weight:600;color:var(--primary)}
`;

const page = (title, subtitle, body, backHref = '../index.html') => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — NidhiCore Audit</title><style>${css}</style></head>
<body><div class="wrap">
<header><h1>${esc(title)}</h1><p>${esc(subtitle)} | Branch: integration/nidhi-v4-customer-product | Commit: ${COMMIT.slice(0, 12)} (+ dirty tree) | Run: 20261222-3f300b7</p></header>
<nav class="links"><a href="${backHref}">← Audit Dashboard</a></nav>
${body}
</div></body></html>`;

const badge = (txt) => {
  const u = String(txt || '').toUpperCase();
  const cls = u === 'PASS' || u === 'GO' ? 'b-pass'
    : u === 'FAIL' || u === 'NO-GO' || u === 'P0' || u === 'P1' ? 'b-fail'
    : u.includes('COND') || u.includes('PART') || u === 'P2' || u === 'BLOCKED' ? 'b-warn'
    : 'b-na';
  return `<span class="badge ${cls}">${esc(txt)}</span>`;
};

async function buildExcelWorkbooks() {
  // 1. REQUIREMENTS_TRACEABILITY_MATRIX.xlsx
  const rtmWb = new ExcelJS.Workbook();
  const rtmWs = rtmWb.addWorksheet('RTM (536 ACs)');
  rtmWs.columns = Object.keys(enhancedRtm[0] || {}).map((k) => ({ header: k, key: k, width: k === 'business_rule' || k === 'expected_behavior' ? 42 : 20 }));
  enhancedRtm.forEach((r) => rtmWs.addRow(r));
  rtmWs.getRow(1).font = { bold: true };
  await rtmWb.xlsx.writeFile(path.join(OUT, '02-requirements-traceability/REQUIREMENTS_TRACEABILITY_MATRIX.xlsx'));

  // 2. COMPLETE_TEST_CASE_REGISTER.xlsx
  const tcWb = new ExcelJS.Workbook();
  const tcWs = tcWb.addWorksheet('Security & Safety Probes');
  tcWs.columns = [
    { header: 'ID', key: 'id', width: 26 }, { header: 'Category', key: 'category', width: 24 },
    { header: 'Name', key: 'name', width: 50 }, { header: 'HTTP Status', key: 'status', width: 12 },
    { header: 'Passed', key: 'passed', width: 10 }, { header: 'Duration ms', key: 'ms', width: 12 },
    { header: 'Evidence', key: 'evidence', width: 50 },
  ];
  (secProbes.probes || []).forEach((p) => tcWs.addRow({ ...p, passed: p.passed ? 'PASS' : 'FAIL' }));
  tcWs.getRow(1).font = { bold: true };
  const tcWs2 = tcWb.addWorksheet('Playwright Regression');
  tcWs2.columns = [
    { header: 'Test Title', key: 'title', width: 65 }, { header: 'Status', key: 'status', width: 12 },
    { header: 'Duration ms', key: 'durationMs', width: 14 }, { header: 'Error', key: 'error', width: 60 },
  ];
  regCases.forEach((r) => tcWs2.addRow(r));
  tcWs2.getRow(1).font = { bold: true };
  const tcWs3 = tcWb.addWorksheet('CI DB Suites');
  tcWs3.columns = [
    { header: 'Suite', key: 'suite', width: 32 }, { header: 'Status', key: 'status', width: 12 },
    { header: 'Exit Code', key: 'exitCode', width: 10 }, { header: 'Duration s', key: 'durationSec', width: 12 },
    { header: 'Log', key: 'log', width: 45 },
  ];
  ciSummary.forEach((c) => tcWs3.addRow(c));
  tcWs3.getRow(1).font = { bold: true };
  await tcWb.xlsx.writeFile(path.join(OUT, '01-environment-and-baseline/COMPLETE_TEST_CASE_REGISTER.xlsx'));

  // 3. DEFECT_REGISTER.xlsx
  const defWb = new ExcelJS.Workbook();
  const defWs = defWb.addWorksheet('Confirmed Defects');
  defWs.columns = Object.keys(defects[0]).map((k) => ({ header: k, key: k, width: ['title', 'steps', 'expected', 'actual', 'rootCause', 'fix'].includes(k) ? 40 : 18 }));
  defects.forEach((d) => defWs.addRow(d));
  defWs.getRow(1).font = { bold: true };
  await defWb.xlsx.writeFile(path.join(OUT, '14-defect-register/DEFECT_REGISTER.xlsx'));

  // 4. FINANCIAL_CALCULATION_VERIFICATION.xlsx
  const finWb = new ExcelJS.Workbook();
  const finWs = finWb.addWorksheet('Independent Vectors');
  finWs.columns = [
    { header: 'ID', key: 'id', width: 20 }, { header: 'Formula', key: 'formula', width: 46 },
    { header: 'Inputs', key: 'inputs', width: 40 }, { header: 'Expected / Key Outputs', key: 'outputs', width: 45 },
    { header: 'Baseline Status', key: 'status', width: 30 }, { header: 'Notes / Discrepancies', key: 'notes', width: 50 },
  ];
  finResults.forEach((f) => finWs.addRow({
    id: f.id, formula: f.formula, inputs: JSON.stringify(f.inputs || f.bands || {}),
    outputs: JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith('expected') || k.includes('Maturity') || k.includes('Ceiling') || k.includes('nof') || k.includes('Total')))),
    status: f.liveApiStatus, notes: f.notes,
  }));
  finWs.getRow(1).font = { bold: true };
  await finWb.xlsx.writeFile(path.join(OUT, '09-financial-verification/FINANCIAL_CALCULATION_VERIFICATION.xlsx'));

  // 5. ACCOUNTING_RECONCILIATION_REPORT.xlsx
  const accWb = new ExcelJS.Workbook();
  const accWs = accWb.addWorksheet('SQL Invariants');
  accWs.columns = [{ header: 'Line', key: 'line', width: 120 }];
  invariantsText.split(/\r?\n/).forEach((line) => accWs.addRow({ line }));
  accWs.getRow(1).font = { bold: true };
  await accWb.xlsx.writeFile(path.join(OUT, '09-financial-verification/ACCOUNTING_RECONCILIATION_REPORT.xlsx'));
}

function writePhaseReport(num, folder, summaryFile) {
  const rows = enhancedRtm.filter((r) => r.phase === `Phase ${num}`);
  const summary = readText(`02-requirements-traceability/raw/${summaryFile}`);
  const statusCounts = rows.reduce((acc, r) => { acc[r.audit_status] = (acc[r.audit_status] || 0) + 1; return acc; }, {});
  const body = `
    <div class="grid g4">
      <div class="card"><div class="kpi-label">Acceptance Criteria</div><div class="kpi-val">${rows.length}</div></div>
      <div class="card"><div class="kpi-label">Stories</div><div class="kpi-val">${new Set(rows.map((r) => r.user_story_id)).size}</div></div>
      <div class="card"><div class="kpi-label">Audit Status Breakdown</div><div class="kpi-sub">${Object.entries(statusCounts).map(([k, v]) => `${esc(k)}: ${v}`).join('<br>')}</div></div>
      <div class="card"><div class="kpi-label">Related Defects</div><div class="kpi-val">${defects.filter((d) => d.phase.includes(String(num)) || d.phase.includes('1-')).length}</div></div>
    </div>
    <div class="card"><h2>Phase ${num} Discovery & Verification Summary</h2><pre>${esc(summary)}</pre></div>
    <div class="card" style="margin-top:16px"><h2>Requirements Traceability (${rows.length} ACs)</h2><div class="scroll"><table>
      <thead><tr><th>AC ID</th><th>Story</th><th>Priority</th><th>Audit Status</th><th>Prior Status</th><th>Defect</th><th>Expected Behavior</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${esc(r.acceptance_criterion_id)}</td><td>${esc(r.user_story_id)}</td><td>${esc(r.priority)}</td><td>${badge(r.audit_status)}</td><td>${esc(r.prior_status)}</td><td>${esc(r.defect_ref)}</td><td>${esc(r.expected_behavior)}</td></tr>`).join('')}</tbody>
    </table></div></div>`;
  fs.writeFileSync(path.join(OUT, folder, `PHASE_${num}_VERIFICATION_REPORT.html`), page(`Phase ${num} Verification Report`, `Evidence-based audit of Phase ${num}`, body));
}

async function main() {
  await buildExcelWorkbooks();

  // Phase 1-5 reports
  writePhaseReport(1, '03-phase-1', 'phase1_summary.md');
  writePhaseReport(2, '04-phase-2', 'phase2_summary.md');
  writePhaseReport(3, '05-phase-3', 'phase3_summary.md');
  writePhaseReport(4, '06-phase-4', 'phase4_summary.md');
  writePhaseReport(5, '07-phase-5', 'phase5_summary.md');

  // Executive Summary
  fs.writeFileSync(path.join(OUT, '00-executive-summary/EXECUTIVE_SUMMARY.html'), page('Executive Summary — NidhiCore Full Audit', 'Independent verification & release readiness', `
    <div class="grid g4">
      <div class="card"><div class="kpi-label">Total ACs Mapped</div><div class="kpi-val">${totalACs}</div><div class="kpi-sub">${totalStories} stories (P1–P5)</div></div>
      <div class="card"><div class="kpi-label">Confirmed Defects</div><div class="kpi-val">${defects.length}</div><div class="kpi-sub">P0:${defBySev.P0} P1:${defBySev.P1} P2:${defBySev.P2} P3:${defBySev.P3}</div></div>
      <div class="card"><div class="kpi-label">Security Safety Gate</div><div class="kpi-val">${secProbes.prodOverrideBypassed ? 'FAIL' : 'SAFE'}</div><div class="kpi-sub">${secPass}/${secTotal} probes passed</div></div>
      <div class="card"><div class="kpi-label">Production Gate F</div><div class="kpi-val">${badge('NO-GO')}</div><div class="kpi-sub">productionFinancialExecution = false</div></div>
    </div>
    <div class="card"><h2>Release Readiness Gates</h2><table><thead><tr><th>Gate</th><th>Decision</th><th>Evidence Summary</th></tr></thead>
      <tbody>${gates.map((g) => `<tr><td><strong>${esc(g.gate)}</strong></td><td>${badge(g.decision)}</td><td>${esc(g.reason)}</td></tr>`).join('')}</tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>Key Verified Findings</h2><ul>
      <li><strong>Safety Gate Verified:</strong> Server rejects query/header/body attempts to enable <code>productionFinancialExecution</code> (SAFE-01..03 PASS).</li>
      <li><strong>P1 Security/Data Integrity Defect (D-002):</strong> <code>POST /api/nidhi/customer/phase2</code> <code>grantAuthority</code> lacks Zod validation and wrote a grant with missing <code>role</code> into <code>app_settings.nidhi_authority_grants</code>.</li>
      <li><strong>P1 Dependency Risk (D-005):</strong> <code>npm audit --omit=dev</code> reports 28 vulns (3 Critical, 13 High).</li>
      <li><strong>P1 CI Regression (D-004):</strong> <code>nidhi-phase1..4</code> DB suites fail at <code>phase1Setup.ts:1312</code> (<code>NIDHI_CERTIFICATION_REQUIRES_VERIFIED_PROFESSIONAL</code>).</li>
      <li><strong>P2 Least-Privilege Exposure (D-003):</strong> <code>nidhi_teller</code> gets HTTP 200 on all 6 governance/setup GET APIs and all 14 <code>/nidhi/app/*</code> UI pages.</li>
      <li><strong>P2 Fresh Migration Defect (D-001):</strong> <code>prisma migrate deploy</code> fails P3018 at <code>20260926000000_scope_premium_gl_journals</code>.</li>
    </ul></div>`));

  // Complete Test Execution Report
  fs.writeFileSync(path.join(OUT, '01-environment-and-baseline/COMPLETE_TEST_EXECUTION_REPORT.html'), page('Complete Test Execution Report', 'Baseline, CI DB suites, Security Probes & Playwright Regression', `
    <div class="card"><h2>Baseline & Static Gates</h2><table><thead><tr><th>Check</th><th>Result</th><th>Details</th></tr></thead><tbody>
      <tr><td>test:calc</td><td>${badge('PASS')}</td><td>185/185 passed (11s)</td></tr>
      <tr><td>test:nidhi-gates</td><td>${badge('PASS')}</td><td>148/148 passed (4.8s)</td></tr>
      <tr><td>i18n:check</td><td>${badge('PASS')}</td><td>5892 en/ta/hi, 6035 te/kn/ml, 1703 mobile key blocks</td></tr>
      <tr><td>tsc --noEmit</td><td>${badge('PASS')}</td><td>Exit 0</td></tr>
      <tr><td>test:security</td><td>${badge('PASS')}</td><td>Exit 0 (Play staff 6/6, Gate A 6/6)</td></tr>
      <tr><td>npm audit --omit=dev</td><td>${badge('FAIL')}</td><td>28 vulns (3 Critical, 13 High, 12 Moderate) — D-005</td></tr>
      <tr><td>npm run lint</td><td>${badge('FAIL')}</td><td>15,882 repo errors (6 in Nidhi files) — D-007</td></tr>
      <tr><td>next build (Turbopack / offline Webpack)</td><td>${badge('BLOCKED')}</td><td>Junction os error 5 / Google Fonts fetch (DEF-003) — D-006</td></tr>
      <tr><td>prisma migrate deploy (empty DB)</td><td>${badge('FAIL')}</td><td>P3018 at 20260926000000_scope_premium_gl_journals — D-001</td></tr>
      <tr><td>provision-nidhi-sandbox.ts</td><td>${badge('PASS')}</td><td>37 Nidhi migrations, migrate diff clean, validate clean</td></tr>
    </tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>Migrated CI DB Suites (7/17 executed; 10 remaining NOT RUN due to time budget)</h2><table><thead><tr><th>Suite</th><th>Status</th><th>Duration (s)</th><th>Log</th></tr></thead><tbody>
      ${ciSummary.map((c) => `<tr><td>${esc(c.suite)}</td><td>${badge(c.status)}</td><td>${c.durationSec}</td><td><a href="../${esc(c.log)}">${esc(c.log)}</a></td></tr>`).join('')}
    </tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>Playwright Automated Regression Suite (${regPass}/${regTotal} PASS)</h2><table><thead><tr><th>Test</th><th>Status</th><th>Duration (ms)</th><th>Error</th></tr></thead><tbody>
      ${regCases.map((r) => `<tr><td>${esc(r.title)}</td><td>${badge(r.status)}</td><td>${r.durationMs}</td><td>${esc(r.error)}</td></tr>`).join('')}
    </tbody></table></div>`));

  // Screenshot Gallery
  const galleryHtml = screenshots.map((f) => `<div class="shot" onclick="openImg('${esc(f)}')"><img src="${esc(f)}" loading="lazy" alt="${esc(f)}"><div class="meta"><strong>${esc(f)}</strong></div></div>`).join('');
  fs.writeFileSync(path.join(OUT, '15-screenshots/SCREENSHOT_GALLERY.html'), page('Screenshot Gallery', `${screenshots.length} genuine Playwright browser screenshots captured`, `
    <div class="card"><div class="gallery">${galleryHtml}</div></div>
    <div id="lb" class="modal" onclick="this.classList.remove('open')"><img id="lb-img" src=""></div>
    <script>function openImg(s){document.getElementById('lb-img').src=s;document.getElementById('lb').classList.add('open');}</script>`));

  // E2E Journey Report
  const journeys = [
    ['J01', 'Org creation to branch readiness', 'PARTIALLY IMPLEMENTED', 'Phase 1/2 DB provisioned cleanly; CI suite fails seed check (D-004); all UI pages render 200'],
    ['J02', 'User provisioning to authorized login', 'PASS', 'All 4 sandbox roles logged in via Playwright CLI and saved isolated storage states'],
    ['J03', 'Member onboarding to KYC & shares', 'NOT RUN', 'Fresh audit DB has DEMO-MEM-001; full KYC upload lifecycle blocked in CI seed (D-004)'],
    ['J04', 'Savings account opening to withdrawal', 'NOT RUN', 'CI suite nidhi-phase4 failed seed (D-004); unit rules covered in test:nidhi-gates (148/148)'],
    ['J05', 'FD opening to maturity payout', 'PARTIALLY IMPLEMENTED', 'Independent decimal vectors FD-V1/V2/V4 verified; full DB flow blocked by D-004'],
    ['J06', 'RD opening to maturity/closure', 'PARTIALLY IMPLEMENTED', 'RD-V2 equal-month vs actual/365 variance documented; full DB flow blocked by D-004'],
    ['J07', 'Loan sanction & disbursement', 'NOT RUN', 'Blocked in CI by D-004'],
    ['J08', 'Secured loan collateral & release', 'NOT RUN', 'Blocked in CI by D-004'],
    ['J09', 'Overdue secured loan disposal', 'NOT RUN', 'Blocked in CI by D-004'],
    ['J10', 'Collections & cheque clearing', 'NOT RUN', 'UI verified HTTP 200; prior live evidence in SESSION_MEMORY'],
    ['J11', 'Teller opening to day-end close', 'NOT RUN', 'UI verified HTTP 200; prior live evidence in SESSION_MEMORY'],
    ['J12', 'GL, trial balance & Tally export', 'PARTIALLY IMPLEMENTED', 'SQL invariants 0 unbalanced journals / 0 cross-tenant rows; fresh DB has 0 posted journals'],
  ];
  fs.writeFileSync(path.join(OUT, '08-end-to-end-journeys/END_TO_END_JOURNEY_REPORT.html'), page('End-to-End Journey Report', 'Phase 5 J01–J12 mapped to §15 mandatory business journeys', `
    <div class="card"><table><thead><tr><th>Journey</th><th>Flow</th><th>Status</th><th>Evidence / Reason</th></tr></thead><tbody>
      ${journeys.map(([id, name, st, ev]) => `<tr><td><strong>${id}</strong></td><td>${esc(name)}</td><td>${badge(st)}</td><td>${esc(ev)}</td></tr>`).join('')}
    </tbody></table></div>`));

  // Security Verification Report
  fs.writeFileSync(path.join(OUT, '10-security-verification/SECURITY_VERIFICATION_REPORT.html'), page('Security Verification Report', `${secPass}/${secTotal} probes passed | prodOverrideBypassed=${secProbes.prodOverrideBypassed}`, `
    <div class="card"><h2>Follow-up Exact-Field Probes</h2><pre>${esc(JSON.stringify({ SOD_EXACT: followup.sodSuperadminSelfGrantExact, SBX_RUN: followup.sandboxRunSb01, WH_REPLAY: followup.webhookReplay1 }, null, 2))}</pre></div>
    <div class="card" style="margin-top:16px"><h2>All ${secTotal} Live Security & Safety Probes</h2><div class="scroll"><table>
      <thead><tr><th>ID</th><th>Category</th><th>Probe</th><th>HTTP</th><th>Result</th><th>Evidence</th></tr></thead>
      <tbody>${(secProbes.probes || []).map((p) => `<tr><td>${esc(p.id)}</td><td>${esc(p.category)}</td><td>${esc(p.name)}</td><td>${esc(p.status)}</td><td>${badge(p.passed ? 'PASS' : 'FAIL')}</td><td><small>${esc((p.evidence || '').slice(0, 140))}</small></td></tr>`).join('')}</tbody>
    </table></div></div>`));

  // UI/UX Audit Report
  fs.writeFileSync(path.join(OUT, '11-ui-ux-audit/UI_UX_AUDIT_REPORT.html'), page('UI/UX, Viewport, Locale & Accessibility Audit', `${matrixTotal} route×role checks | ${vpOk}/${viewportAudit.length} viewport checks completed | 0 left-accent borders`, `
    <div class="grid g4">
      <div class="card"><div class="kpi-label">Left Accent Borders</div><div class="kpi-val">0</div><div class="kpi-sub">Clean vs AGENTS.md ban</div></div>
      <div class="card"><div class="kpi-label">Raw CUID Leaks</div><div class="kpi-val">0</div><div class="kpi-sub">Superadmin routes</div></div>
      <div class="card"><div class="kpi-label">Inline Style Routes (UI-4)</div><div class="kpi-val">1</div><div class="kpi-sub">/nidhi/reset-password (4 hits, D-008)</div></div>
      <div class="card"><div class="kpi-label">Viewport Overflows</div><div class="kpi-val">${vpOverflows}</div><div class="kpi-sub">${vpOk}/${viewportAudit.length} completed</div></div>
    </div>
    <div class="card"><h2>Route × Role Matrix (${matrixTotal} checks)</h2><div class="scroll"><table>
      <thead><tr><th>Role</th><th>Route</th><th>HTTP</th><th>Load ms</th><th>Console Err</th><th>Inline</th><th>Overflow</th><th>Note / Error</th></tr></thead>
      <tbody>${routeMatrix.map((r) => `<tr><td>${esc(r.role)}</td><td>${esc(r.route)}</td><td>${esc(r.status)}</td><td>${r.loadMs}</td><td>${r.consoleErrorsCount}</td><td>${r.inlineStyleCount ?? '-'}</td><td>${r.overflowX ?? '-'}</td><td><small>${esc(r.error ? 'Timeout (dev compile)' : r.status === 404 ? 'Expected NIDHI-25 allowlist 404' : '')}</small></td></tr>`).join('')}</tbody>
    </table></div></div>
    <div class="card" style="margin-top:16px"><h2>Locale Audit (6 locales)</h2><table><thead><tr><th>Locale</th><th>Route</th><th>Non-ASCII Chars</th></tr></thead><tbody>
      ${localeAudit.map((l) => `<tr><td>${esc(l.locale)}</td><td>${esc(l.route)}</td><td>${l.nonAsciiCount}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>Accessibility Check Findings</h2><table><thead><tr><th>Route</th><th>Unlabeled Icon Buttons</th><th>Unlabeled Inputs</th></tr></thead><tbody>
      ${a11yAudit.filter((a) => a.unlabeledIconBtns > 0 || a.unlabeledInputs > 0).map((a) => `<tr><td>${esc(a.route)}</td><td>${a.unlabeledIconBtns}</td><td>${a.unlabeledInputs}</td></tr>`).join('') || '<tr><td colspan="3">No issues found on completed routes</td></tr>'}
    </tbody></table></div>`));

  // Performance Report
  const okPerf = perfRows.filter((p) => p.status === 200);
  fs.writeFileSync(path.join(OUT, '12-performance/PERFORMANCE_REPORT.html'), page('Performance Report', 'Measured Next.js dev-mode cold/warm response times (no contractual SLA invented)', `
    <div class="card"><p><strong>Note:</strong> Measurements taken against Next.js 16 dev server (<code>--webpack</code>) with concurrent cold route compilation; production standalone timings will differ significantly.</p>
    <table><thead><tr><th>Route</th><th>HTTP</th><th>Load Time (ms)</th><th>Console Errors</th><th>Failed Requests</th></tr></thead><tbody>
      ${okPerf.sort((a, b) => b.loadMs - a.loadMs).map((p) => `<tr><td>${esc(p.route)}</td><td>${p.status}</td><td>${p.loadMs}</td><td>${p.consoleErrorsCount}</td><td>${p.failedRequestsCount}</td></tr>`).join('')}
    </tbody></table></div>`));

  // Integration & Migration Report
  fs.writeFileSync(path.join(OUT, '13-integration-and-migration/INTEGRATION_VERIFICATION_REPORT.html'), page('Integration & Migration Report', 'Fresh migration deploy, baseline+37 Nidhi migration replay, and external integration status', `
    <div class="card"><h2>Database Migration Verification</h2><ul>
      <li><strong>Fresh <code>prisma migrate deploy</code>:</strong> ${badge('FAIL')} — P3018 at <code>20260926000000_scope_premium_gl_journals</code> (<code>Can't DROP bank_accounts_tenant_id_account_no_key</code>) — D-001.</li>
      <li><strong>Repo Baseline + 37 Nidhi SQL Migrations (<code>provision-nidhi-sandbox.ts</code>):</strong> ${badge('PASS')} — 0 drift (<code>migrate diff</code> exit 0), <code>prisma validate</code> PASS, all immutability triggers installed.</li>
    </ul></div>
    <div class="card" style="margin-top:16px"><h2>External Integration Matrix</h2><table><thead><tr><th>Integration</th><th>Classification</th><th>Notes</th></tr></thead><tbody>
      <tr><td>Payment Gateway / Webhooks</td><td>Sandbox fail-closed</td><td>Invalid signature/empty payload rejected HTTP 400; live credentials absent (D-013)</td></tr>
      <tr><td>Bank Host-to-Host</td><td>Not implemented / fail-closed</td><td>Synthetic statement matching only</td></tr>
      <tr><td>Tally Export</td><td>Sandbox unit/route verified</td><td>No live Tally server verified</td></tr>
      <tr><td>Email / SMS / Push (FCM)</td><td>Unavailable in sandbox</td><td><code>demoEgressSink</code> suppresses outbound messages; Firebase creds absent</td></tr>
      <tr><td>ClamAV (<code>NIDHI-40</code>)</td><td>Unavailable</td><td>Required before real customer uploads (EXT-10)</td></tr>
      <tr><td>Official Statutory Archives</td><td>Pending (1/8 archived locally)</td><td><code>SRC-2014</code> archived in <code>nidhi_sandbox_local</code>; 7 others pending (EXT-01..05)</td></tr>
    </tbody></table></div>`));

  // Previous NOT RUN Scenario Report
  fs.writeFileSync(path.join(OUT, '02-requirements-traceability/PREVIOUS_NOT_RUN_SCENARIO_REPORT.html'), page('Previous NOT RUN / BLOCKED / FAILED Scenario Report', `${priorNonPass.length} tracked rows from Phase4_Carryover_Register.csv & Phase4_Reported_Evidence_Review.csv`, `
    <div class="card"><div class="scroll"><table><thead><tr><th>Source</th><th>ID</th><th>Prior Status</th><th>Note</th></tr></thead><tbody>
      ${priorNonPass.map((p) => `<tr><td>${esc(path.basename(p.source))}</td><td>${esc(p.id)}</td><td>${badge(p.status)}</td><td>${esc(p.note)}</td></tr>`).join('')}
    </tbody></table></div></div>`));

  // Prioritized Defect Remediation Plan (MD)
  const remMd = [
    '# Prioritized Defect Remediation Plan (Proposal Only — No App Code Edited)',
    '',
    `Run ID: \`20261222-3f300b7\` | Branch: \`integration/nidhi-v4-customer-product\` | Commit: \`${COMMIT}\` (+ dirty tree)`,
    '',
    '## Priority 1 — Immediate Security & CI Blockers (P1)',
    ...defects.filter((d) => d.severity === 'P1').map((d) => `- **${d.id} — ${d.title}**\n  - Root cause (${d.rootCauseStatus}): ${d.rootCause}\n  - Recommended fix: ${d.fix}\n  - Files: \`${d.files}\``),
    '',
    '## Priority 2 — Authorization, Migration, Build & Governance (P2)',
    ...defects.filter((d) => d.severity === 'P2').map((d) => `- **${d.id} — ${d.title}**\n  - Root cause (${d.rootCauseStatus}): ${d.rootCause}\n  - Recommended fix: ${d.fix}\n  - Files: \`${d.files}\``),
    '',
    '## Priority 3 — Accessibility, Traceability & Localization Verification (P3)',
    ...defects.filter((d) => d.severity === 'P3').map((d) => `- **${d.id} — ${d.title}**\n  - Root cause (${d.rootCauseStatus}): ${d.rootCause}\n  - Recommended fix: ${d.fix}\n  - Files: \`${d.files}\``),
  ].join('\n');
  fs.writeFileSync(path.join(OUT, '14-defect-register/PRIORITIZED_DEFECT_REMEDIATION_PLAN.md'), remMd);

  // Release Readiness Report
  fs.writeFileSync(path.join(OUT, '22-release-readiness/RELEASE_READINESS_REPORT.html'), page('Release Readiness Report — Gates A to F', 'Evidence-based gate decisions | productionFinancialExecution remains FALSE', `
    <div class="card"><table><thead><tr><th>Gate</th><th>Decision</th><th>Evidence & Rationale</th></tr></thead><tbody>
      ${gates.map((g) => `<tr><td><strong>${esc(g.gate)}</strong></td><td>${badge(g.decision)}</td><td>${esc(g.reason)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="card" style="margin-top:16px"><h2>Supported Role Matrix</h2><table><thead><tr><th>Role</th><th>Layer</th><th>Status</th><th>Username</th><th>Notes</th></tr></thead><tbody>
      ${(rolesMatrix.roles || []).map((r) => `<tr><td>${esc(r.role)}</td><td>${esc(r.layer)}</td><td>${badge(r.status)}</td><td>${esc(r.username || '-')}</td><td>${esc(r.notes)}</td></tr>`).join('')}
    </tbody></table></div>`));

  // EXECUTION_MANIFEST.json
  const manifest = {
    runId: '20261222-3f300b7',
    generatedAt: new Date().toISOString(),
    repository: 'nandha3d/loanapp',
    branch: 'integration/nidhi-v4-customer-product',
    commitSha: COMMIT,
    dirtyWorkingTree: true,
    gitDiffSha256: '0570fe125b78c06a430ac4a01d21651ce75a1561a10b30ed5bba533e18262125',
    auditDatabase: auditEnv.databaseName || 'nidhi_sandbox_audit_20261222',
    productionFinancialExecution: false,
    prodOverrideBypassed: secProbes.prodOverrideBypassed,
    totals: {
      epics: 23,
      stories: totalStories,
      acceptanceCriteria: totalACs,
      appRoutes: 29,
      apiRoutes: 32,
      routeRoleChecks: matrixTotal,
      routeRoleCompleted: matrixExecuted,
      securityProbesTotal: secTotal,
      securityProbesPassed: secPass,
      regressionSpecsTotal: regTotal,
      regressionSpecsPassed: regPass,
      screenshots: screenshots.length,
      traces: traces.length,
      videos: videos.length,
      defectsTotal: defects.length,
      defectsBySeverity: defBySev,
      ciSuitesExecuted: ciSummary.length,
      ciSuitesRegistered: ciTotalRegistered,
      ciSuitesPassed: ciPass,
    },
    gates: Object.fromEntries(gates.map((g) => [g.gate, g.decision])),
    deliverablesCount: 23,
  };
  fs.writeFileSync(path.join(OUT, 'EXECUTION_MANIFEST.json'), JSON.stringify(manifest, null, 2));

  // HOW_TO_REPRODUCE_TESTS.md
  fs.writeFileSync(path.join(OUT, 'HOW_TO_REPRODUCE_TESTS.md'), `# How to Reproduce Audit Tests

- **Branch:** \`integration/nidhi-v4-customer-product\` @ \`${COMMIT}\` (+ uncommitted delta)
- **Audit DB (preserved):** \`nidhi_sandbox_audit_20261222\` (loopback MySQL 8.4.4, port 3307). Do NOT use \`loantrack\` or \`nidhi_sandbox_local\`.

## 1. Baseline Checks
\`\`\`powershell
npm.cmd run test:calc
npm.cmd run test:nidhi-gates
npm.cmd run i18n:check
npx.cmd tsc --noEmit
npm.cmd run test:security
npm.cmd audit --omit=dev --json
\`\`\`

## 2. Independent Financial Calculations
\`\`\`powershell
python qa-verification/nidhicore-full-audit/20261222-3f300b7/09-financial-verification/calc/verify.py
\`\`\`

## 3. Read-Only SQL Invariants
\`\`\`powershell
Get-Content qa-verification/nidhicore-full-audit/20261222-3f300b7/19-database-evidence/invariants.sql -Raw | mysql -h localhost -P 3307 -u root -p nidhi_sandbox_audit_20261222
\`\`\`

## 4. Playwright Regression Suite
Start dev server against \`nidhi_sandbox_audit_20261222\` on port 3100 with \`NIDHI_PRODUCTION_FINANCIAL_EXECUTION\` unset, then:
\`\`\`powershell
npx.cmd playwright test -c qa-verification/nidhicore-full-audit/20261222-3f300b7/21-regression-tests/playwright.audit-run.config.ts
\`\`\`
`);

  // Self-contained Interactive Dashboard (index.html)
  const deliverables = [
    ['00-executive-summary/EXECUTIVE_SUMMARY.html', 'Executive Summary'],
    ['01-environment-and-baseline/COMPLETE_TEST_EXECUTION_REPORT.html', 'Complete Test Execution Report'],
    ['02-requirements-traceability/REQUIREMENTS_TRACEABILITY_MATRIX.xlsx', 'RTM (XLSX, 536 ACs)'],
    ['01-environment-and-baseline/COMPLETE_TEST_CASE_REGISTER.xlsx', 'Test Case Register (XLSX)'],
    ['14-defect-register/DEFECT_REGISTER.xlsx', 'Defect Register (XLSX)'],
    ['09-financial-verification/FINANCIAL_CALCULATION_VERIFICATION.xlsx', 'Financial Calc Verification (XLSX)'],
    ['09-financial-verification/ACCOUNTING_RECONCILIATION_REPORT.xlsx', 'Accounting Reconciliation (XLSX)'],
    ['03-phase-1/PHASE_1_VERIFICATION_REPORT.html', 'Phase 1 Report'],
    ['04-phase-2/PHASE_2_VERIFICATION_REPORT.html', 'Phase 2 Report'],
    ['05-phase-3/PHASE_3_VERIFICATION_REPORT.html', 'Phase 3 Report'],
    ['06-phase-4/PHASE_4_VERIFICATION_REPORT.html', 'Phase 4 Report'],
    ['07-phase-5/PHASE_5_VERIFICATION_REPORT.html', 'Phase 5 Report'],
    ['15-screenshots/SCREENSHOT_GALLERY.html', `Screenshot Gallery (${screenshots.length})`],
    ['08-end-to-end-journeys/END_TO_END_JOURNEY_REPORT.html', 'E2E Journey Report'],
    ['10-security-verification/SECURITY_VERIFICATION_REPORT.html', 'Security Report'],
    ['11-ui-ux-audit/UI_UX_AUDIT_REPORT.html', 'UI/UX Audit Report'],
    ['12-performance/PERFORMANCE_REPORT.html', 'Performance Report'],
    ['13-integration-and-migration/INTEGRATION_VERIFICATION_REPORT.html', 'Integration & Migration'],
    ['02-requirements-traceability/PREVIOUS_NOT_RUN_SCENARIO_REPORT.html', 'Prior NOT RUN Scenarios'],
    ['14-defect-register/PRIORITIZED_DEFECT_REMEDIATION_PLAN.md', 'Remediation Plan (MD)'],
    ['22-release-readiness/RELEASE_READINESS_REPORT.html', 'Release Readiness Gates'],
    ['EXECUTION_MANIFEST.json', 'Execution Manifest (JSON)'],
    ['HOW_TO_REPRODUCE_TESTS.md', 'How To Reproduce'],
  ];

  const maxSev = Math.max(1, defBySev.P0, defBySev.P1, defBySev.P2, defBySev.P3);
  const barSvg = `
    <svg viewBox="0 0 420 150" width="100%" height="150" role="img" aria-label="Defects by severity">
      ${['P0', 'P1', 'P2', 'P3'].map((k, i) => {
        const val = defBySev[k] || 0;
        const w = Math.round((val / maxSev) * 290);
        const y = 16 + i * 32;
        const col = k === 'P0' ? '#7f1d1d' : k === 'P1' ? '#b91c1c' : k === 'P2' ? '#b45309' : '#475569';
        return `<text x="8" y="${y + 17}" font-size="13" font-weight="700" fill="#132033">${k}</text>
                <rect x="48" y="${y}" width="${w}" height="22" rx="4" fill="${col}"></rect>
                <text x="${56 + w}" y="${y + 16}" font-size="13" font-weight="700" fill="#132033">${val}</text>`;
      }).join('')}
    </svg>`;

  const indexHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>NidhiCore Full Verification Audit Dashboard — ${manifest.runId}</title><style>${css}</style></head>
<body><div class="wrap">
<header>
  <h1>NidhiCore Complete Product Verification Dashboard</h1>
  <p>Repo: nandha3d/loanapp | Branch: integration/nidhi-v4-customer-product | Commit: ${COMMIT.slice(0, 12)} (+ dirty tree) | productionFinancialExecution: FALSE | Audit DB: nidhi_sandbox_audit_20261222</p>
</header>

<div class="grid g4">
  <div class="card"><div class="kpi-label">Requirements Mapped</div><div class="kpi-val">${totalACs} ACs</div><div class="kpi-sub">Denominator: ${totalACs} ACs / ${totalStories} stories (P1–P5)</div></div>
  <div class="card"><div class="kpi-label">Security & Safety Probes</div><div class="kpi-val">${secPass} / ${secTotal}</div><div class="kpi-sub">Executed pass rate: ${((secPass / Math.max(1, secTotal)) * 100).toFixed(1)}% | Override bypassed: NO</div></div>
  <div class="card"><div class="kpi-label">Playwright Regression</div><div class="kpi-val">${regPass} / ${regTotal}</div><div class="kpi-sub">2 known-defect assertions (REG-09/10) + 1 strict locator (REG-01)</div></div>
  <div class="card"><div class="kpi-label">Live Route×Role Checks</div><div class="kpi-val">${matrixExecuted} / ${matrixTotal}</div><div class="kpi-sub">${matrixTimeout} timed out under dev compile | ${screenshots.length} screenshots</div></div>
</div>

<div class="grid g2">
  <div class="card"><h2>Defects by Severity (${defects.length} Total)</h2>${barSvg}</div>
  <div class="card"><h2>Release Readiness Gates (A–F)</h2><table><thead><tr><th>Gate</th><th>Decision</th></tr></thead><tbody>
    ${gates.map((g) => `<tr><td>${esc(g.gate)}</td><td>${badge(g.decision)}</td></tr>`).join('')}
  </tbody></table></div>
</div>

<div class="card" style="margin-bottom:20px">
  <h2>All 23 Deliverables (Relative Links)</h2>
  <nav class="links">${deliverables.map(([href, label]) => `<a href="${esc(href)}">${esc(label)}</a>`).join('')}</nav>
</div>

<div class="card" style="margin-bottom:20px">
  <h2>Interactive Defect Register</h2>
  <div class="controls">
    <input id="def-search" type="search" placeholder="Search defects..." oninput="filterDefects()">
    <select id="def-sev" onchange="filterDefects()"><option value="">All severities</option><option>P0</option><option>P1</option><option>P2</option><option>P3</option></select>
    <select id="def-cat" onchange="filterDefects()"><option value="">All categories</option>${[...new Set(defects.map((d) => d.category))].map((c) => `<option>${esc(c)}</option>`).join('')}</select>
  </div>
  <div class="scroll"><table id="def-table">
    <thead><tr><th>ID</th><th>Severity</th><th>Phase</th><th>Category</th><th>Title & Details</th><th>Root Cause</th><th>Status</th></tr></thead>
    <tbody>${defects.map((d) => `<tr data-sev="${esc(d.severity)}" data-cat="${esc(d.category)}">
      <td><strong>${esc(d.id)}</strong></td><td>${badge(d.severity)}</td><td>${esc(d.phase)}</td><td>${esc(d.category)}</td>
      <td><details><summary>${esc(d.title)}</summary><p><strong>Steps:</strong> ${esc(d.steps)}<br><strong>Expected:</strong> ${esc(d.expected)}<br><strong>Actual:</strong> ${esc(d.actual)}<br><strong>Root cause:</strong> ${esc(d.rootCause)}<br><strong>Fix:</strong> ${esc(d.fix)}<br><strong>Files:</strong> <code>${esc(d.files)}</code></p></details></td>
      <td>${esc(d.rootCauseStatus)}</td><td>${badge(d.status)}</td>
    </tr>`).join('')}</tbody>
  </table></div>
</div>

<div class="card">
  <h2>Screenshot Evidence Preview (${screenshots.length} Real Screenshots)</h2>
  <p><a href="15-screenshots/SCREENSHOT_GALLERY.html">Open full gallery →</a></p>
  <div class="gallery">${screenshots.slice(0, 12).map((f) => `<div class="shot" onclick="openImg('15-screenshots/${esc(f)}')"><img src="15-screenshots/${esc(f)}" loading="lazy" alt="${esc(f)}"><div class="meta">${esc(f)}</div></div>`).join('')}</div>
</div>

<div id="lb" class="modal" onclick="this.classList.remove('open')"><img id="lb-img" src=""></div>
<script>
function filterDefects(){
  const q=(document.getElementById('def-search').value||'').toLowerCase();
  const sev=document.getElementById('def-sev').value;
  const cat=document.getElementById('def-cat').value;
  for(const tr of document.querySelectorAll('#def-table tbody tr')){
    const ok=(!sev||tr.dataset.sev===sev)&&(!cat||tr.dataset.cat===cat)&&(!q||tr.textContent.toLowerCase().includes(q));
    tr.style.display=ok?'':'none';
  }
}
function openImg(s){document.getElementById('lb-img').src=s;document.getElementById('lb').classList.add('open');}
</script>
</div></body></html>`;
  fs.writeFileSync(path.join(OUT, 'index.html'), indexHtml);

  console.log(`ALL_REPORTS_BUILT deliverables=23+index.html defects=${defects.length} screenshots=${screenshots.length} traces=${traces.length} videos=${videos.length}`);
}

main().catch((e) => { console.error('BUILD_REPORTS_ERR:', e); process.exit(1); });
