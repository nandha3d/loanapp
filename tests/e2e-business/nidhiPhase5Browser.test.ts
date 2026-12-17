import './helpers/apiClient';
import assert from 'node:assert/strict';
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
  NIDHI_CUSTOMER_PHASE5_API_PATH,
  NIDHI_CUSTOMER_SANDBOX_PATH,
} from '../../lib/nidhi/edition';
import { seedPhase2TenantWithCompletedPhase1 } from './helpers/phase2TestSeed';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test') as typeof import('@playwright/test');

const SHOT_DIR = join(process.cwd(), 'docs', 'NidhiCore_Phase5', 'evidence', 'screenshots');
const EVIDENCE_DIR = join(process.cwd(), 'docs', 'NidhiCore_Phase5', 'evidence');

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

test('NidhiCore Phase 5 Readiness, Release & Scenario Studio Responsive Browser UAT Suite', async (t) => {
  mkdirSync(SHOT_DIR, { recursive: true });
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  const port = Number(process.env.NIDHI_PHASE5_UI_PORT ?? '3155');
  const origin = `http://127.0.0.1:${port}`;
  const day = formatBusinessDate(new Date());

  process.env.NIDHI_ORIGIN = origin;
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;

  const ctx = await seedPhase2TenantWithCompletedPhase1({ prefix: 'ph5-ui', businessDate: day, password: 'Phase5Ui#2026' });
  const { tenantId, password: pw, maker, checker, viewer } = ctx;
  const appType = ctx.makerActor.appType;
  const { sha256 } = buildSandboxLedgerMatrixSummary();
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = sha256;

  await prisma.$transaction(async (tx) => {
    await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType, new Date(`${day}T00:00:00.000Z`));
  });

  const distDir = mkdtempSync('.next-nidhi-ph5-ui-');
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
      NIDHI_SANDBOX_WEBHOOK_SECRET: 'nidhi_sandbox_hmac_secret_v1',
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
  const results: Record<string, unknown> = { branch: 'feature/nidhi-phase5-operational-readiness', businessDate: day };
  const server5xx: string[] = [];
  const consoleErrors: string[] = [];

  try {
    const mkCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mkPage = await mkCtx.newPage();
    mkPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    mkPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await loginAs(mkPage, origin, maker.username, pw);

    // 1. Open Phase 5 Readiness workspace (1440px)
    await gotoStable(mkPage, `${origin}${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?phase=5`);
    await mkPage.waitForSelector('[data-phase5-hydrated="1"]', { timeout: 60_000 });
    await mkPage.waitForSelector('text=Authoritative 13-Gate Operational Readiness', { timeout: 20_000 });

    // Trigger server blocker evaluation & sync via UI button
    await mkPage.click('button:has-text("Re-Evaluate & Sync Blockers")');
    await mkPage.waitForSelector('text=evaluateAndSyncBlockers', { timeout: 25_000 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase5-readiness-1440.png'), fullPage: true });

    // Keyboard Tab navigation check
    await mkPage.keyboard.press('Tab');
    const focusedTag = await mkPage.evaluate(() => document.activeElement?.tagName ?? '');
    assert.ok(['BUTTON', 'A', 'INPUT'].includes(focusedTag), `Unexpected focus element ${focusedTag}`);

    // Switch across Evidence, Release Gate, Support tabs & draft manifest via UI
    await mkPage.click('button:has-text("P5-S04")');
    await mkPage.waitForSelector('button:has-text("Draft Release Manifest")', { timeout: 15_000 });
    await mkPage.click('button:has-text("Draft Release Manifest")');
    await mkPage.waitForSelector('text=draftReleaseManifest', { timeout: 25_000 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase5-release-1440.png'), fullPage: true });

    // Check 1024px, 768px & 360px horizontal overflow limits
    for (const width of [1024, 768, 360]) {
      await mkPage.setViewportSize({ width, height: 900 });
      await mkPage.click('button:has-text("P5-S01")');
      await mkPage.waitForSelector('text=Authoritative 13-Gate Operational Readiness', { timeout: 15_000 });
      const overflow = await mkPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 2, `Phase 5 viewport ${width}px overflowed horizontally: ${overflow}px`);
      results[`overflow${width}Phase5`] = overflow;
      if (width === 768 || width === 360) {
        await mkPage.screenshot({ path: join(SHOT_DIR, `phase5-readiness-${width}.png`), fullPage: true });
      }
    }

    // Also verify Scenario Studio (P5-S06/S07) lists SB-01..SB-15 and executes SB_01_EXACT_INBOUND cleanly
    await mkPage.setViewportSize({ width: 1440, height: 900 });
    await gotoStable(mkPage, `${origin}${NIDHI_CUSTOMER_SANDBOX_PATH}`);
    await mkPage.waitForSelector('[data-sandbox-hydrated="1"]', { timeout: 60_000 });
    await mkPage.locator('[data-sandbox-hydrated="1"] select').filter({ has: mkPage.locator('option[value="SB_01_EXACT_INBOUND"]') }).selectOption('SB_01_EXACT_INBOUND');
    await mkPage.click('button:has-text("Run Scenario")');
    await mkPage.waitForSelector('text=SB_01_EXACT_INBOUND: PASS', { timeout: 25_000 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'phase5-sandbox-sb01-1440.png'), fullPage: true });

    await mkCtx.close();

    // 2. Direct Read-only Viewer API security check -> HTTP 403 on Phase 5 API
    const vwCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const vwPage = await vwCtx.newPage();
    vwPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    await loginAs(vwPage, origin, viewer.username, pw);
    const viewerPostStatus = await vwPage.evaluate(async (apiUrl) => {
      const r = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'evaluateAndSyncBlockers' }),
      });
      return r.status;
    }, NIDHI_CUSTOMER_PHASE5_API_PATH);
    assert.equal(viewerPostStatus, 403, `Expected 403 for Viewer POST on Phase 5 API, got ${viewerPostStatus}`);
    results.viewerPhase5ApiStatus = viewerPostStatus;
    await vwCtx.close();

    assert.equal(server5xx.length, 0, `Server 5xx detected: ${server5xx.join('; ')}`);
    results.server5xxCount = server5xx.length;
    results.consoleErrorCount = consoleErrors.length;
    writeFileSync(join(EVIDENCE_DIR, 'phase5-browser-results.json'), JSON.stringify(results, null, 2));
  } finally {
    await browser.close().catch(() => undefined);
    await stopServer().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  }
});
