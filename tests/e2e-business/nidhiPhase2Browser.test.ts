import './helpers/apiClient';
import assert from 'node:assert/strict';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, type BrowserContext, type Locator, type Page } from '@playwright/test';
import prisma from '../../lib/db';
import { getDictionarySync } from '../../lib/i18n';
import { buildSandboxLedgerMatrixSummary } from '../../lib/nidhi/activation';
import {
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
} from '../../lib/nidhi/edition';
import { dispatchPhase2Action } from '../../lib/nidhi/phase2Setup';
import { seedPhase2TenantWithCompletedPhase1 } from './helpers/phase2TestSeed';

const require = createRequire(import.meta.url);
const SCREENSHOT_DIR = join(
  process.cwd(),
  'docs',
  'NidhiCore_Phase2_PRD_User_Stories',
  'NidhiCore_Phase2',
  'evidence',
  'screenshots',
);

async function gotoStable(page: Page, url: string) {
  try {
    return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('ERR_ABORTED')) throw err;
    await new Promise((r) => setTimeout(r, 300));
    return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 90_000 });
  }
}

async function waitForServer(url: string, timeoutMs = 180_000, getLogs?: () => string, isExited?: () => boolean) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (isExited?.()) {
      throw new Error(`Next.js server exited prematurely.\nServer output:\n${getLogs?.().slice(-2000) ?? ''}`);
    }
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8_000) });
      if (res.status < 500) return;
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 750));
  }
  const logTail = getLogs ? `\nServer output:\n${getLogs().slice(-2000)}` : '';
  throw new Error(`Timed out waiting for ${url}${logTail}`);
}

function manageBrowserServer(proc: ChildProcess, distDir: string) {
  const closed =
    proc.exitCode !== null || proc.signalCode !== null
      ? Promise.resolve()
      : new Promise<void>((resolve) => {
          proc.once('exit', () => resolve());
          proc.once('close', () => resolve());
        });
  let stop: Promise<void> | undefined;
  return () =>
    (stop ??= (async () => {
      if (proc.pid && proc.exitCode === null && proc.signalCode === null) {
        if (process.platform === 'win32') {
          try {
            await promisify(execFile)('taskkill.exe', ['/pid', String(proc.pid), '/t', '/f'], { timeout: 10_000 });
          } catch (error) {
            if (proc.exitCode === null && proc.signalCode === null) throw error;
          }
        } else {
          proc.kill('SIGTERM');
        }
      }
      let timeout: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          closed,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(() => reject(new Error('Next.js server did not close within 20s')), 20_000);
            timeout.unref();
          }),
        ]);
      } finally {
        clearTimeout(timeout);
      }
      await rm(distDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
    })());
}

async function loginAs(page: Page, origin: string, username: string, passwordPlain: string) {
  await gotoStable(page, `${origin}/nidhi/login`);
  await page.waitForSelector('form[data-hydrated="1"]', { timeout: 90_000 });
  await page.fill('#nidhi-username', username);
  await page.fill('#nidhi-password', passwordPlain);
  await Promise.all([
    page.waitForURL(`${origin}${NIDHI_CUSTOMER_APP_PATH}`, { timeout: 90_000 }),
    page.click('button[type="submit"]'),
  ]);
}

async function openPhase2Setup(page: Page, origin: string, tab?: string) {
  await gotoStable(page, `${origin}${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=2`);
  await page.waitForSelector('[data-phase2-hydrated="1"]', { timeout: 90_000 });
  if (tab) {
    await page.click(`[data-testid="phase2-tab-${tab}"]`);
  }
}

async function expectSavedNotice(page: Page, savedMsg: string, stepLabel: string) {
  const notice = page.locator('.nidhi-notice').first();
  await notice.waitFor({ state: 'visible', timeout: 20_000 });
  const text = (await notice.innerText()).trim();
  assert.ok(text.includes(savedMsg), `[${stepLabel}] Expected saved notice "${savedMsg}", got "${text}"`);
}

async function uploadSyntheticPdf(scope: Page | Locator, name: string) {
  const fileInput = scope.locator('input[type="file"]').first();
  await fileInput.setInputFiles({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from(`%PDF-1.4\n% ${name} synthetic verification artifact\n%%EOF\n`, 'utf8'),
  });
  await scope.getByText(name, { exact: true }).waitFor({ timeout: 25_000 });
}

test('Phase 2 Company Operational Infrastructure Chromium E2E Suite (P2-S01..P2-S18)', async (t) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const port = Number(process.env.NIDHI_PHASE2_E2E_PORT ?? '3122');
  const origin = `http://127.0.0.1:${port}`;
  const todayIso = new Date().toISOString().slice(0, 10);

  process.env.NIDHI_ORIGIN = origin;
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;

  const ctx = await seedPhase2TenantWithCompletedPhase1({
    prefix: 'ph2-ui',
    businessDate: todayIso,
    password: 'Ph2UiPass#2026',
  });
  const { tenantId, password, maker, checker, teller, viewer, makerActor, checkerActor, brHo, baseline } = ctx;
  const { sha256 } = buildSandboxLedgerMatrixSummary();
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = sha256;

  // Map remaining non-form COA roles via Maker+Checker so P2-S09 UI maps the final role (bank_account) to complete 17/17 coverage interactively
  const coaRows = await prisma.account.findMany({ where: { tenantId, isActive: true, deletedAt: null } });
  const byCode = new Map(coaRows.map((a) => [a.code, a]));
  const extraIncome = coaRows.find((a) => a.classType === 'income') ?? await prisma.account.create({ data: { tenantId, code: 'PEN_INC', name: 'Penalty Income', classType: 'income', subType: 'fee', normalSide: 'credit', isActive: true } });
  const savLiab = byCode.get('SAVINGS_LIABILITY') ?? await prisma.account.create({ data: { tenantId, code: '2125', name: 'Savings Liability', classType: 'liability', subType: 'deposit', normalSide: 'credit', isActive: true } });
  const preMap: Record<string, string> = {
    branch_cash: byCode.get('1101')!.id,
    agent_cash: byCode.get('1102')!.id,
    loan_receivable: byCode.get('1310')!.id,
    loan_interest_receivable: byCode.get('1320')!.id,
    share_subscription_pending: byCode.get('2170')!.id,
    share_capital: byCode.get('3110')!.id,
    fd_liability: byCode.get('2110')!.id,
    rd_liability: byCode.get('2120')!.id,
    savings_liability: savLiab.id,
    interest_payable: byCode.get('2130')!.id,
    matured_payable: byCode.get('2140')!.id,
    unclaimed_payable: byCode.get('2150')!.id,
    tds_payable: byCode.get('2210')!.id,
    interbranch_clearing: byCode.get('1390')!.id,
    interest_expense: byCode.get('5110')!.id,
    penalty_income: extraIncome.id,
  };
  for (const [roleKey, accountId] of Object.entries(preMap)) {
    const m = (await dispatchPhase2Action(makerActor, { action: 'proposeCoaMapping', roleKey, accountId, effectiveFrom: todayIso, reason: `Pre-map ${roleKey}` })) as { id: string };
    await dispatchPhase2Action(checkerActor, { action: 'reviewCoaMapping', mappingId: m.id, actionDecision: 'APPROVE', notes: 'Approved in pre-seed' });
  }

  const distDir = mkdtempSync('.next-nidhi-ph2-e2e-');
  const testConfig = join(distDir, 'tsconfig.json');
  writeFileSync(testConfig, JSON.stringify({ extends: '../tsconfig.json' }));
  const nextBin = require.resolve('next/dist/bin/next');
  const serverProc = spawn(process.execPath, [nextBin, 'dev', '--webpack', '-p', String(port), '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      NEXT_DIST_DIR: distDir,
      NEXT_TEST_TSCONFIG: testConfig,
      NIDHI_CUSTOMER_WORKSPACE: 'local_demo',
      NIDHI_ISOLATED_TEST_MODE: '1',
      NIDHI_TENANT_ID: tenantId,
      NIDHI_ORIGIN: origin,
      AUTH_URL: origin,
      NEXTAUTH_URL: origin,
      NIDHI_SANDBOX_LEDGER_MATRIX_SHA256: sha256,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLogs = '';
  serverProc.stdout?.on('data', (chunk) => { serverLogs += chunk.toString(); });
  serverProc.stderr?.on('data', (chunk) => { serverLogs += chunk.toString(); });
  t.after(manageBrowserServer(serverProc, distDir));
  await waitForServer(`${origin}/nidhi/login`, 180_000, () => serverLogs, () => serverProc.exitCode !== null);

  const browser = await chromium.launch({ headless: true });
  const copy = getDictionarySync('en').nidhi;
  const consoleErrors: string[] = [];
  const http500s: string[] = [];

  const attachListeners = (page: Page, roleLabel: string) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(`[${roleLabel}] ${msg.text()}`);
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(`[${roleLabel}:pageerror] ${err.message}`);
    });
    page.on('response', (res) => {
      if (res.status() >= 500) http500s.push(`[${roleLabel}] ${res.status()} ${res.url()}`);
    });
  };

  let activeDebugPage: Page | null = null;
  try {
    const ctxMaker: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const ctxChecker: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const ctxTeller: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const page: Page = await ctxMaker.newPage();
    activeDebugPage = page;
    const checkerPage: Page = await ctxChecker.newPage();
    const tellerPage: Page = await ctxTeller.newPage();
    page.setDefaultTimeout(60_000);
    checkerPage.setDefaultTimeout(60_000);
    tellerPage.setDefaultTimeout(60_000);
    attachListeners(page, 'maker');
    attachListeners(checkerPage, 'checker');
    attachListeners(tellerPage, 'teller');

    await loginAs(page, origin, maker.username, password);
    await loginAs(checkerPage, origin, checker.username, password);
    await loginAs(tellerPage, origin, teller.username, password);

    // Pre-compile Phase 2 Setup route once via Checker before Maker tests the Company CTA <Link> transition
    await openPhase2Setup(checkerPage, origin, 'overview');

    // Company Landing CTA -> Phase 2 Setup (?phase=2) & P2-S01 Dashboard
    await gotoStable(page, `${origin}${NIDHI_CUSTOMER_COMPANY_PATH}`);
    await page.waitForLoadState('load');
    await page.waitForLoadState('networkidle').catch(() => {});
    const cta = page.locator('[data-testid="company-phase2-setup-cta"]');
    await cta.waitFor({ state: 'visible', timeout: 45_000 });
    await Promise.all([
      page.waitForURL(/\/nidhi\/app\/company\/setup\?.*phase=2/, { timeout: 90_000 }),
      cta.click(),
    ]);
    await page.waitForSelector('[data-phase2-hydrated="1"]', { timeout: 90_000 });
    await page.waitForSelector('[data-testid="screen-p2-s01"]');
    const s01Head = await page.locator('[data-testid="phase2-case-header"]').innerText();
    assert.ok(s01Head.includes('NOT AUTHORIZED'));
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s01-overview-initial.png'), fullPage: true });

    // P2-S02 Task Review Queue screen check
    await page.click('[data-testid="phase2-tab-tasks"]');
    await page.waitForSelector('[data-testid="screen-p2-s02"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s02-task-queue.png'), fullPage: true });

    // ── SECTION 05: BRANCHES, LIMITS & STAFF (P2-S03..P2-S07) ──
    await page.click('[data-testid="phase2-tab-sec05"]');
    await page.waitForSelector('[data-testid="screen-p2-s03"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s03-branch-register.png'), fullPage: true });

    // P2-S04 Branch Eligibility Wizard -> Plan Eligible New Branch in Same District (Ambattur)
    await page.locator('[data-testid="phase2-section-05"]').getByRole('tab', { name: /P2-S04/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s04"]');
    const s04 = page.locator('[data-testid="screen-p2-s04"]');
    await s04.locator('input[name="branchCode"]').fill('AMB1');
    await s04.locator('input[name="branchName"]').fill('Ambattur Town Branch');
    await s04.locator('input[name="address"]').fill('88 MTH Road, Ambattur');
    await s04.locator('label', { hasText: copy.ph2ThreeYrProfitLabel }).locator('input[type="checkbox"]').check();
    await s04.locator('label', { hasText: copy.ph2FilingsCurrentLabel }).locator('input[type="checkbox"]').check();
    await s04.locator('label', { hasText: copy.ph2FilingRefLabel }).locator('input').fill('AOC4-AMB-2026');
    await uploadSyntheticPdf(s04, 'branch-eligibility-aoc4.pdf');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s04-branch-eligibility-wizard.png'), fullPage: true });
    await s04.getByRole('button', { name: copy.ph2ProposeBranchBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S04 proposeBranch');

    // P2-S05 Maker proposes HO Branch Limit -> Checker Approves Branch & Limit in P2-S05
    await page.locator('[data-testid="phase2-section-05"]').getByRole('tab', { name: /P2-S05/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s05"]');
    const s05 = page.locator('[data-testid="screen-p2-s05"]');
    await s05.getByRole('button', { name: copy.ph2ProposeLimitBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S05 proposeLimit');

    await openPhase2Setup(checkerPage, origin, 'sec05');
    await checkerPage.locator('[data-testid="phase2-section-05"]').getByRole('tab', { name: /P2-S05/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p2-s05"]');
    const ckS05 = checkerPage.locator('[data-testid="screen-p2-s05"]');
    await ckS05.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input').fill('Verified Ambattur same-district Rule 10 eligibility and HO limit.');
    await ckS05.getByRole('button', { name: copy.ph2ApproveBranchBtn }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S05 approveBranch');
    await ckS05.getByRole('button', { name: copy.approveButton }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S05 approveLimit');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s05-branch-approval-limits.png'), fullPage: true });

    // P2-S06 Staff Directory & Named Invite + P2-S07 Scoped Authority & Handover
    await page.locator('[data-testid="phase2-section-05"]').getByRole('tab', { name: /P2-S06/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s06"]');
    const s06 = page.locator('[data-testid="screen-p2-s06"]');
    await s06.locator('label', { hasText: 'Staff Full Name' }).locator('input').fill('Karthik UI Operator');
    await s06.locator('label', { hasText: 'Username' }).locator('input').fill(`karthik_ui_${tenantId.slice(-4)}`);
    await s06.locator('label', { hasText: 'Phone' }).locator('input').fill('9876543219');
    await s06.locator('label', { hasText: 'Email' }).locator('input').fill(`karthik.ui@${tenantId}.local`);
    await s06.getByRole('button', { name: 'Invite Named Staff' }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S06 inviteStaff');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s06-staff-directory-invite.png'), fullPage: true });

    await page.locator('[data-testid="phase2-section-05"]').getByRole('tab', { name: /P2-S07/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s07"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s07-authority-handover.png'), fullPage: true });

    // ── SECTION 06: BANK, COA, OPENING BALANCES, PERIODS, STATEMENTS, TELLER (P2-S08..P2-S13) ──
    await openPhase2Setup(page, origin, 'sec06');
    await page.waitForSelector('[data-testid="screen-p2-s08"]');
    const s08 = page.locator('[data-testid="screen-p2-s08"]');
    await s08.getByRole('button', { name: copy.ph2ProposeBankBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S08 proposeBank');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s08-bank-registry.png'), fullPage: true });

    await openPhase2Setup(checkerPage, origin, 'sec06');
    await checkerPage.waitForSelector('[data-testid="screen-p2-s08"]');
    await checkerPage.locator('[data-testid="screen-p2-s08"]').getByRole('button', { name: copy.approveButton }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S08 approveBank');

    // P2-S09 Map remaining `bank_account` role -> Submit Zero-Balance Opening Snapshot -> Checker Approves both
    await page.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S09/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s09"]');
    const s09 = page.locator('[data-testid="screen-p2-s09"]');
    await s09.locator('label', { hasText: copy.ph2CoaAccountSelectLabel }).locator('select').selectOption(byCode.get('1201')!.id);
    await s09.getByRole('button', { name: copy.ph2MapCoaRoleBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S09 mapCoaRole');
    await s09.getByRole('button', { name: copy.ph2SubmitOpeningBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S09 submitOpening');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s09-coa-opening-balances.png'), fullPage: true });

    await openPhase2Setup(checkerPage, origin, 'sec06');
    await checkerPage.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S09/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p2-s09"]');
    const ckS09 = checkerPage.locator('[data-testid="screen-p2-s09"]');
    await ckS09.getByRole('button', { name: copy.approveButton, exact: true }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S09 approveCoa');
    await ckS09.getByRole('button', { name: copy.ph2ApproveOpeningBtn }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S09 approveOpening');

    // P2-S10 Calendar & Periods + Reload fresh canonicalBanks before P2-S11 Statement Staging & Confirmation
    await openPhase2Setup(page, origin, 'sec06');
    await page.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S10/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s10"]');
    await page.locator('[data-testid="screen-p2-s10"]').getByRole('button', { name: copy.ph2CreatePeriodBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S10 createPeriod');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s10-calendar-periods.png'), fullPage: true });

    await page.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S11/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s11"]');
    await page.locator('[data-testid="screen-p2-s11"]').getByRole('button', { name: 'Stage Sandbox Statement (No Posting)' }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S11 stageStatement');
    await openPhase2Setup(checkerPage, origin, 'sec06');
    await checkerPage.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S11/ }).click();
    await checkerPage.locator('[data-testid="screen-p2-s11"]').getByRole('button', { name: 'Confirm Evidence' }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S11 confirmStatement');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s11-statements-matching.png'), fullPage: true });

    // P2-S12 Teller Opens Session + P2-S13 Verification Summary
    await openPhase2Setup(tellerPage, origin, 'sec06');
    await tellerPage.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S12/ }).click();
    await tellerPage.waitForSelector('[data-testid="screen-p2-s12"]');
    await tellerPage.locator('[data-testid="screen-p2-s12"]').getByRole('button', { name: new RegExp(`Open Teller Session`) }).click();
    await expectSavedNotice(tellerPage, copy.ph2ActionSavedMsg, 'P2-S12 openTellerSession');
    await tellerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s12-teller-vault.png'), fullPage: true });

    await openPhase2Setup(page, origin, 'sec06');
    await page.locator('[data-testid="phase2-section-06"]').getByRole('tab', { name: /P2-S13/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s13"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s13-verification-close.png'), fullPage: true });

    // ── SECTION 07: MEMBERSHIP, SHARE POLICY, CAPITAL & ONBOARDING (P2-S14..P2-S18) ──
    await page.click('[data-testid="phase2-tab-sec07"]');
    await page.waitForSelector('[data-testid="screen-p2-s14"]');
    await page.locator('[data-testid="screen-p2-s14"]').getByRole('button', { name: copy.ph2ProposeShareTermsBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S14 proposeShareTerms');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s14-membership-share-policy.png'), fullPage: true });

    await page.locator('[data-testid="phase2-section-07"]').getByRole('tab', { name: /P2-S15/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s15"]');
    await page.locator('[data-testid="screen-p2-s15"]').getByRole('button', { name: copy.ph2ProposeCapitalBtn }).click();
    await expectSavedNotice(page, copy.ph2ActionSavedMsg, 'P2-S15 proposeCapitalCeiling');

    await openPhase2Setup(checkerPage, origin, 'sec07');
    await checkerPage.locator('[data-testid="phase2-section-07"]').getByRole('tab', { name: /P2-S15/ }).click();
    await checkerPage.locator('[data-testid="screen-p2-s15"]').getByRole('button', { name: copy.approveButton }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S15 approveCapitalCeiling');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s15-authorized-capital.png'), fullPage: true });

    await checkerPage.locator('[data-testid="phase2-section-07"]').getByRole('tab', { name: /P2-S16/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p2-s16"]');
    await checkerPage.locator('[data-testid="screen-p2-s16"]').getByRole('button', { name: copy.approveButton }).first().click();
    await expectSavedNotice(checkerPage, copy.ph2ActionSavedMsg, 'P2-S16 approveShareTerms');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s16-policy-review-diff.png'), fullPage: true });

    // P2-S17 Onboarding Integration & P2-S18 Additional Share Purchase Request
    await openPhase2Setup(page, origin, 'sec07');
    await page.locator('[data-testid="phase2-section-07"]').getByRole('tab', { name: /P2-S17/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s17"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s17-onboarding-integration.png'), fullPage: true });

    await page.locator('[data-testid="phase2-section-07"]').getByRole('tab', { name: /P2-S18/ }).click();
    await page.waitForSelector('[data-testid="screen-p2-s18"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s18-share-purchase-holdings.png'), fullPage: true });

    // ── Final P2-S01 Dashboard READY_FOR_NEXT_PHASE & Production Lock + 360px Mobile Responsive Check ──
    await openPhase2Setup(checkerPage, origin, 'overview');
    const finalHead = await checkerPage.locator('[data-testid="phase2-case-header"]').innerText();
    assert.ok(finalHead.includes('READY_FOR_NEXT_PHASE'), `Expected READY_FOR_NEXT_PHASE in header: ${finalHead}`);
    assert.ok(finalHead.includes('NOT AUTHORIZED'), 'Production lock badge must remain NOT AUTHORIZED');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-s01-overview-ready.png'), fullPage: true });

    await checkerPage.setViewportSize({ width: 360, height: 780 });
    await checkerPage.waitForTimeout(300);
    const mobileOverflow = await checkerPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    assert.ok(mobileOverflow.scrollW <= mobileOverflow.clientW + 2, `Mobile 360px overflow: ${mobileOverflow.scrollW} > ${mobileOverflow.clientW}`);
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p2-mobile-360px.png'), fullPage: true });

    // ── Read-Only Viewer Check ──
    const ctxViewer: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const viewerPage: Page = await ctxViewer.newPage();
    attachListeners(viewerPage, 'viewer');
    await loginAs(viewerPage, origin, viewer.username, password);
    await openPhase2Setup(viewerPage, origin, 'overview');
    const vwHead = await viewerPage.locator('[data-testid="phase2-case-header"]').innerText();
    assert.ok(vwHead.includes(copy.ph2ReadOnlyNotice));
    assert.ok(vwHead.includes('READY_FOR_NEXT_PHASE'));

    assert.deepEqual(consoleErrors, [], `Browser console/page errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(http500s, [], `HTTP 5xx errors: ${http500s.join('; ')}`);

    // Verify existing baseline records remain untouched (15 shares on mem1, 2 seeded members, 2 nominees, 4 seeded JEs)
    const [memCount, nomCount, mem1Shares] = await Promise.all([
      prisma.nidhiMemberProfile.count({ where: { tenantId } }),
      prisma.nidhiMemberNominee.count({ where: { tenantId } }),
      prisma.nidhiShareAllotment.aggregate({ where: { tenantId, memberProfileId: baseline.mem1.id }, _sum: { shareCount: true } }),
    ]);
    assert.equal(memCount, 2);
    assert.equal(nomCount, 2);
    assert.equal(mem1Shares._sum.shareCount, 15);
  } catch (err) {
    const diagUrl = activeDebugPage?.url() ?? 'n/a';
    const diagText = activeDebugPage ? await activeDebugPage.locator('body').innerText().catch(() => '') : '';
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `${msg}\n[DIAG url=${diagUrl}]\n[DIAG hasSec05=${await (activeDebugPage?.locator('[data-testid="phase2-section-05"]').count() ?? 0)}]\n[DIAG consoleErrors=${JSON.stringify(consoleErrors)}]\n[DIAG http500s=${JSON.stringify(http500s)}]\n[DIAG bodyMid=${diagText.slice(600, 2200)}]\n[DIAG serverTail=${serverLogs.slice(-1200)}]`,
      { cause: err },
    );
  } finally {
    await browser.close();
  }
});
