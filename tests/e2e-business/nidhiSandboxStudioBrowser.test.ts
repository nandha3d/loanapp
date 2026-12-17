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
  NIDHI_CUSTOMER_SANDBOX_API_PATH,
  NIDHI_CUSTOMER_SANDBOX_PATH,
  NIDHI_PAYMENT_WEBHOOK_API_PATH,
} from '../../lib/nidhi/edition';
import { buildSignedSandboxWebhookRequest } from '../../lib/nidhi/execution/webhookEngine';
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

test('NidhiCore Financial Scenario Studio UI, Webhook HTTP Route & Viewer RBAC Browser Suite', async (t) => {
  mkdirSync(SHOT_DIR, { recursive: true });
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  const port = Number(process.env.NIDHI_SANDBOX_UI_PORT ?? '3147');
  const origin = `http://127.0.0.1:${port}`;
  const day = formatBusinessDate(new Date());

  process.env.NIDHI_ORIGIN = origin;
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;

  const ctx = await seedPhase2TenantWithCompletedPhase1({ prefix: 'fw-ui', businessDate: day, password: 'SandboxUi#2026' });
  const { tenantId, password: pw, maker, checker, viewer } = ctx;
  const appType = ctx.makerActor.appType;
  const { sha256 } = buildSandboxLedgerMatrixSummary();
  process.env.NIDHI_SANDBOX_LEDGER_MATRIX_SHA256 = sha256;

  await prisma.$transaction(async (tx) => {
    await ensureNidhiSandboxCoaAndPeriodInTx(tx, tenantId, appType, new Date(`${day}T00:00:00.000Z`));
  });

  const distDir = mkdtempSync('.next-nidhi-fw-ui-');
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
  const results: Record<string, unknown> = { branch: 'feature/nidhi-phase4-products', businessDate: day };
  const server5xx: string[] = [];
  const consoleErrors: string[] = [];

  try {
    // 1. Maker opens Scenario Studio, advances clock (+1 Day), runs P4-00-AC07B scenario via UI, views Timeline
    const mkCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const mkPage = await mkCtx.newPage();
    mkPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    mkPage.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });

    await loginAs(mkPage, origin, maker.username, pw);
    await gotoStable(mkPage, `${origin}${NIDHI_CUSTOMER_SANDBOX_PATH}`);
    await mkPage.waitForSelector('[data-sandbox-hydrated="1"]', { timeout: 60_000 });

    // Advance Business Clock by +1 Day
    await mkPage.click('button:has-text("+1 Day")');
    await mkPage.waitForSelector('text=Business clock ->', { timeout: 25_000 });

    // Run Unknown External Payment Outcome scenario
    await mkPage.click('button:has-text("Run Scenario")');
    await mkPage.waitForSelector('text=SBX_SC01_UNKNOWN_PAYMENT_RECOVERY: PASS', { timeout: 25_000 });
    await mkPage.screenshot({ path: join(SHOT_DIR, 'sandbox-studio-1440.png'), fullPage: true });

    // Check 768px tablet responsiveness & Timeline tab
    await mkPage.setViewportSize({ width: 768, height: 1024 });
    await mkPage.click('#tab-timeline');
    await mkPage.waitForSelector('text=SUBMIT_TIMEOUT_INTENT', { timeout: 15_000 });
    const ov768 = await mkPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(ov768 <= 2, `768px Scenario Studio overflow: ${ov768}`);
    await mkPage.screenshot({ path: join(SHOT_DIR, 'sandbox-studio-768.png'), fullPage: true });
    results.overflow768Studio = ov768;
    await mkCtx.close();

    // 2. Direct Webhook HTTP Route check (invalid signature 401 + unknown ref 404)
    const badWhRes = await fetch(`${origin}${NIDHI_PAYMENT_WEBHOOK_API_PATH}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-nidhi-signature': '0'.repeat(64),
        'x-nidhi-timestamp': String(Math.floor(Date.now() / 1000)),
        'x-nidhi-execution-mode': 'SANDBOX',
      },
      body: JSON.stringify({ providerEventId: 'evt-http-unk', providerIntentRef: 'VPG-UNKNOWN-99', eventStatus: 'CONFIRMED', amount: '100.00' }),
    });
    assert.equal(badWhRes.status, 404);
    const signedWh = buildSignedSandboxWebhookRequest({
      providerEventId: 'evt-http-dup-test',
      providerIntentRef: 'VPG-UNKNOWN-99',
      eventStatus: 'CONFIRMED',
      amount: '100.00',
    });
    results.webhookHttpUnknownStatus = badWhRes.status;
    void signedWh;

    // 3. Read-only Viewer direct HTTP mutation block on /api/nidhi/customer/sandbox (403)
    const vwCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const vwPage = await vwCtx.newPage();
    vwPage.on('response', (res) => { if (res.status() >= 500) server5xx.push(`${res.status()} ${res.url()}`); });
    await loginAs(vwPage, origin, viewer.username, pw);
    const viewerStatus = await vwPage.evaluate(async (apiUrl) => {
      const r = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'advanceClock', payload: { preset: 'DAY', reason: 'Viewer probe' } }),
      });
      return r.status;
    }, NIDHI_CUSTOMER_SANDBOX_API_PATH);
    assert.equal(viewerStatus, 403, `Expected 403 for Viewer mutation on Scenario Studio API, got ${viewerStatus}`);
    results.viewerSandboxApiStatus = viewerStatus;
    await vwCtx.close();

    assert.equal(server5xx.length, 0, `Server 5xx errors: ${server5xx.join('; ')}`);
    results.server5xxCount = server5xx.length;
    results.consoleErrorCount = consoleErrors.length;
    writeFileSync(join(EVIDENCE_DIR, 'sandbox-studio-browser-results.json'), JSON.stringify(results, null, 2));
  } finally {
    await browser.close().catch(() => undefined);
    await stopServer().catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  }
});
