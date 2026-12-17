import './helpers/apiClient';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import type { Page } from '@playwright/test';
import prisma from '../../lib/db';
import { formatBusinessDate } from '../../lib/businessTime';
import { buildSandboxLedgerMatrixSummary, ensureNidhiSandboxCoaAndPeriodInTx } from '../../lib/nidhi/activation';
import {
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_DEPOSITS_API_PATH,
  NIDHI_CUSTOMER_DEPOSITS_PATH,
  NIDHI_CUSTOMER_PHASE4_API_PATH,
} from '../../lib/nidhi/edition';
import { seedPhase2TenantWithCompletedPhase1 } from './helpers/phase2TestSeed';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test') as typeof import('@playwright/test');

const SHOT_DIR = join(process.cwd(), 'docs', 'NidhiCore_Phase4', 'evidence', 'screenshots');
const EVIDENCE_DIR = join(process.cwd(), 'docs', 'NidhiCore_Phase4', 'evidence');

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
  throw new Error(`Timed out waiting for ${url}`);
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
            timeout = setTimeout(() => reject(new Error('Next.js server timeout')), 20_000);
            timeout.unref();
          }),
        ]);
      } finally {
        clearTimeout(timeout);
        proc.stdout?.destroy();
        proc.stderr?.destroy();
        proc.unref();
      }
      await rm(distDir, { recursive: true, force: true, maxRetries: 4, retryDelay: 150 }).catch(() => undefined);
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

test('NidhiCore Phase 4 Delta-63 Interactive Maker/Checker, 768px/Keyboard & Direct API Security Suite', async (t) => {
  mkdirSync(SHOT_DIR, { recursive: true });
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  const port = Number(process.env.NIDHI_PHASE4_D63_PORT ?? '3146');
  const origin = `http://127.0.0.1:${port}`;
  const day = '2026-05-15';

  process.env.NIDHI_ORIGIN = origin;
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;

  const ctx = await seedPhase2TenantWithCompletedPhase1({ prefix: 'ph4-d63ui', businessDate: day, password: 'Phase4Ui#2026' });
  const { tenantId, brHo, password: pw, maker, checker, viewer } = ctx;
  const appType = ctx.makerActor.appType;
  const { sha256 } = buildSandboxLedgerMatrixSummary();
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = sha256;

  await prisma.$transaction(async (tx) => {
    await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType, new Date(`${day}T00:00:00.000Z`));
    await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType, new Date(`${formatBusinessDate(new Date())}T00:00:00.000Z`));
  });
  await prisma.nidhiWithholdingPolicy.create({
    data: {
      tenantId,
      appType,
      policyCode: 'tds-p4-ui',
      legislationRef: 'ITA_2025_SEC_393',
      residencyType: 'RESIDENT',
      thresholdAmount: '40000.00',
      ratePct: '10.00',
      missingPanRatePct: '20.00',
      appliesFrom: new Date('2026-01-01T00:00:00.000Z'),
      appliesUntil: new Date('2029-12-31T00:00:00.000Z'),
      evidenceHash: createHash('sha256').update('tds-p4-ui').digest('hex'),
      makerId: maker.id,
      checkerId: checker.id,
      approvedAt: new Date(`${day}T00:00:00.000Z`),
      status: 'ACTIVE',
    },
  });
  await prisma.nidhiDisclosureTemplateRevision.create({
    data: {
      tenantId,
      appType,
      branchId: brHo.id,
      templateCode: 'disc-sav-ui',
      category: 'SAVINGS_AGREEMENT',
      depositKind: 'SAV',
      language: 'en',
      revisionNumber: 1,
      status: 'ACTIVE',
      effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
      effectiveTo: new Date('2029-12-31T00:00:00.000Z'),
      title: 'Savings Disclosure UI',
      regulatoryClauseRefsJson: ['Rule 12'],
      requiredNoticesJson: ['Sandbox only'],
      bodyMarkdown: 'Standard savings disclosure.',
      mergeFieldsJson: ['accountNumber'],
      evidenceHash: createHash('sha256').update('disc-sav-ui').digest('hex'),
      makerId: maker.id,
      checkerId: checker.id,
      approvedAt: new Date(`${day}T00:00:00.000Z`),
    },
  });

  const distDir = mkdtempSync('.next-nidhi-ph4-d63-');
  const testConfig = join(distDir, 'tsconfig.json');
  writeFileSync(testConfig, JSON.stringify({ extends: '../tsconfig.json' }));
  const nextBin = require.resolve('next/dist/bin/next');

  let serverOut = '';
  const server = spawn(process.execPath, [nextBin, 'dev', '-p', String(port), '-H', '127.0.0.1', '--webpack'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      NEXT_DIST_DIR: distDir,
      NEXT_TEST_TSCONFIG: testConfig,
      NIDHI_ORIGIN: origin,
      AUTH_URL: origin,
      NEXTAUTH_URL: origin,
      NIDHI_POLICY_MAKER_ID: maker.id,
      NIDHI_POLICY_CHECKER_ID: checker.id,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout?.on('data', (d: Buffer) => { serverOut += d.toString(); });
  server.stderr?.on('data', (d: Buffer) => { serverOut += d.toString(); });

  const stopServer = manageBrowserServer(server, distDir);
  t.after(async () => {
    await stopServer().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  });

  await waitForServer(`${origin}/nidhi/login`, 180_000, () => serverOut, () => server.exitCode !== null);

  const browser = await chromium.launch({ headless: true });
  const results: Record<string, unknown> = { branch: 'feature/nidhi-phase4-products', businessDate: day };
  const server5xx: string[] = [];

  try {
    // 1. Maker interactive draft + direct API negative test
    const mkCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mkPage = await mkCtx.newPage();
    mkPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    await loginAs(mkPage, origin, maker.username, pw);

    await gotoStable(mkPage, `${origin}${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=4`);
    await mkPage.waitForSelector('[data-phase4-hydrated="1"]', { timeout: 60_000 });
    await mkPage.click('button:has-text("Save Savings Scheme Draft")');
    await mkPage.waitForSelector('text=saveSavingsSchemeDraft', { timeout: 25_000 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase4-maker-submit-1440.png'), fullPage: true });

    // 768px Tablet Viewport + Keyboard focus verification (P4-00-AC11A)
    await mkPage.setViewportSize({ width: 768, height: 1024 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase4-readiness-768.png'), fullPage: true });
    const ov768Readiness = await mkPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(ov768Readiness <= 2, `768px readiness overflow: ${ov768Readiness}`);
    await mkPage.locator('h1').first().click();
    await mkPage.keyboard.press('Tab');
    await mkPage.keyboard.press('Tab');
    const focusedTag = await mkPage.evaluate(() => document.activeElement?.tagName ?? 'NONE');
    assert.notEqual(focusedTag, 'BODY', 'Keyboard Tab must move focus onto interactive element');

    await gotoStable(mkPage, `${origin}${NIDHI_CUSTOMER_DEPOSITS_PATH}?tab=savings`);
    await mkPage.waitForSelector('[data-savings-hydrated="1"]', { timeout: 60_000 });
    const ov768Savings = await mkPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(ov768Savings <= 2, `768px savings overflow: ${ov768Savings}`);
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase4-savings-768.png'), fullPage: true });

    // Submit the drafted scheme via UI button on Savings workspace
    const submitBtn = mkPage.getByRole('button', { name: /Submit/i }).first();
    await submitBtn.waitFor({ state: 'visible', timeout: 20_000 });
    await submitBtn.click();
    await mkPage.waitForSelector('text=SUBMITTED', { timeout: 20_000 });

    // Maker self-approval HTTP negative check (P4-00-AC02B / P4-12-AC03B)
    const mkRows = await mkPage.evaluate(async (apiUrl) => {
      const r = await fetch(`${apiUrl}`, { method: 'GET' });
      return r.json();
    }, NIDHI_CUSTOMER_DEPOSITS_API_PATH);
    const createdScheme = (mkRows?.data?.savingsSchemes ?? mkRows?.savingsSchemes ?? [])[0];
    assert.ok(createdScheme?.id, 'Created savings scheme must exist after UI save');
    const makerApproveRes = await mkPage.evaluate(async ({ apiUrl, id }) => {
      const res = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'reviewSavingsSchemeVersion', schemeVersionId: id, decision: 'APPROVE' }),
      });
      return { status: res.status, body: await res.json() };
    }, { apiUrl: NIDHI_CUSTOMER_DEPOSITS_API_PATH, id: createdScheme.id });
    assert.ok(makerApproveRes.status >= 400, `Expected 4xx on Maker approval, got ${makerApproveRes.status}`);
    results.makerDirectApiSelfApproveStatus = makerApproveRes.status;
    await mkCtx.close();

    // 2. Read-only Viewer direct HTTP negative path (P4-00-AC11B / P4-00-AC03B)
    const vwCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const vwPage = await vwCtx.newPage();
    vwPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    await loginAs(vwPage, origin, viewer.username, pw);
    const viewerMutation = await vwPage.evaluate(async ({ p4Url, depUrl }) => {
      const r1 = await fetch(p4Url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'saveSavingsSchemeDraft', scheme: { schemeCode: 'vw-deny', name: 'Denied', effectiveFrom: '2026-05-01', effectiveTo: '2027-05-01', evidenceHash: 'a'.repeat(64) } }),
      });
      const r2 = await fetch(depUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: 'openSavingsAccount', memberProfileId: 'm1', accountNumber: 'SAV-VW-99', productCode: 'sav-std-01', initialDeposit: '500.00' }),
      });
      return { r1: r1.status, r2: r2.status };
    }, { p4Url: NIDHI_CUSTOMER_PHASE4_API_PATH, depUrl: NIDHI_CUSTOMER_DEPOSITS_API_PATH });
    assert.ok(viewerMutation.r1 >= 400 && viewerMutation.r2 >= 400, `Expected 4xx on Viewer HTTP POSTs: ${JSON.stringify(viewerMutation)}`);
    results.viewerDirectApiStatus = viewerMutation;
    await vwCtx.close();

    // 3. Independent Checker approves submitted savings scheme & captures screenshot
    const ckCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const ckPage = await ckCtx.newPage();
    ckPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    await loginAs(ckPage, origin, checker.username, pw);
    await gotoStable(ckPage, `${origin}${NIDHI_CUSTOMER_DEPOSITS_PATH}?tab=savings`);
    await ckPage.waitForSelector('[data-savings-hydrated="1"]', { timeout: 60_000 });
    const approveBtn = ckPage.getByRole('button', { name: /Approve/i }).first();
    await approveBtn.waitFor({ state: 'visible', timeout: 25_000 });
    await approveBtn.click();
    await ckPage.waitForSelector('text=ACTIVE', { timeout: 25_000 });
    results.checkerUiApproved = true;
    await ckPage.screenshot({ path: join(SHOT_DIR, 'phase4-checker-approved-1440.png'), fullPage: true });
    await ckCtx.close();

    assert.equal(server5xx.length, 0, `Server 5xx errors: ${server5xx.join('; ')}`);
    results.keyboardFocusedTag = focusedTag;
    results.overflow768Readiness = ov768Readiness;
    results.overflow768Savings = ov768Savings;
    results.server5xxCount = server5xx.length;
    writeFileSync(join(EVIDENCE_DIR, 'delta63-browser-results.json'), JSON.stringify(results, null, 2));
  } finally {
    await browser.close().catch(() => undefined);
    await stopServer().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  }
});
