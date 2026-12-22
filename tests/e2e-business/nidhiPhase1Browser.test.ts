import assert from 'node:assert/strict';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { hash } from 'bcryptjs';
import prisma from '../../lib/db';
import { grantNidhiFinancialAuthority } from '../../lib/nidhi/authority';
import { getDictionarySync } from '../../lib/i18n';
import {
  getNidhiEdition,
  NIDHI_CUSTOMER_APP_PATH,
  NIDHI_CUSTOMER_COMPANY_PATH,
  NIDHI_CUSTOMER_COMPANY_SETUP_PATH,
  NIDHI_CUSTOMER_WORKSPACE_FLAG,
} from '../../lib/nidhi/edition';
import { deriveSecondPrecedingYearMonth } from '../../lib/nidhi/phase1Calculators';
import type { NidhiPolicyActor } from '../../lib/nidhi/policyStore';
import { proposeClauseRevision, publishRegulatoryBundle, reviewClauseRevision } from '../../lib/nidhi/regulatory/bundleService';
import { STARTER_STATUTORY_CLAUSES } from '../../lib/nidhi/regulatory/clauseCatalogue';
import { importRegulatorySourceArtifact, reviewRegulatorySourceArtifact } from '../../lib/nidhi/regulatory/sourceLibrary';
import { seedPhase1MultiBranchBaseline } from './helpers/phase1TestSeed';

const require = createRequire(import.meta.url);
const SCREENSHOT_DIR = join(process.cwd(), 'docs', 'NidhiCore_Phase1_PRD_User_Stories', 'evidence', 'screenshots');

async function gotoStable(page: Page, url: string) {
  try {
    return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('ERR_ABORTED')) throw err;
    await new Promise((r) => setTimeout(r, 300));
    return await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  }
}

async function waitForServer(url: string, timeoutMs = 120_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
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

async function reloadAndOpenTab(page: Page, tab?: string) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('[data-phase1-hydrated="1"]', { timeout: 30_000 });
  if (tab) {
    await page.click(`[data-testid="phase1-tab-${tab}"]`);
  }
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

test('Phase 1 Company Foundation & Statutory Setup Chromium E2E Suite (P1-S01..P1-S14)', async (t) => {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const port = Number(process.env.NIDHI_PHASE1_E2E_PORT ?? '3121');
  const origin = `http://127.0.0.1:${port}`;
  const businessDate = new Date().toISOString().slice(0, 10);
  const secPrevMonth = deriveSecondPrecedingYearMonth(businessDate);
  const lastWorkingDay = `${secPrevMonth}-28`;

  process.env.DEPLOYMENT_EDITION = 'NIDHI_CORE';
  process.env.NIDHI_ENVIRONMENT = 'sandbox';
  process.env.NIDHI_TENANT_ID = 'synthetic-ph1-ui';
  process.env.NIDHI_ORIGIN = origin;
  process.env.AUTH_URL = origin;
  process.env.NEXTAUTH_URL = origin;
  process.env.NIDHI_CUSTOMER_WORKSPACE = 'local_demo';
  process.env.NIDHI_ISOLATED_TEST_MODE = '1';

  const edition = getNidhiEdition();
  assert.ok(edition);
  const tenantId = edition.tenantId;
  const appType = 'microlending';
  const pwPlain = 'Ph1UiPass#2026';
  const pwHash = await hash(pwPlain, 8);

  await prisma.rateLimit.deleteMany({});
  await prisma.tenant.upsert({
    where: { id: tenantId },
    update: { status: 'active', deletedAt: null },
    create: { id: tenantId, slug: tenantId, name: 'Navodaya Phase1 UI Ltd', status: 'active' },
  });
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG } },
    create: { tenantId, key: NIDHI_CUSTOMER_WORKSPACE_FLAG, value: '1', group: 'features' },
    update: { value: '1' },
  });
  await prisma.tenantSubscription.upsert({
    where: { tenantId },
    update: { status: 'active', plan: 'pro', premiumAccountingEnabled: true, enabledModules: '["microlending"]' },
    create: { tenantId, status: 'active', plan: 'pro', premiumAccountingEnabled: true, enabledModules: '["microlending"]' },
  });

  const brHo = await prisma.branch.create({
    data: { id: 'ph1-ui-ho', tenantId, name: 'Chennai HO', code: 'HO', status: 'active', enabledModules: 'microlending' },
  });
  const brCbe = await prisma.branch.create({
    data: { id: 'ph1-ui-cbe', tenantId, name: 'Coimbatore Branch', code: 'CBE', status: 'active', enabledModules: 'microlending' },
  });
  const checker = await prisma.user.create({
    data: { id: 'ph1-ui-checker', tenantId, appType, branchId: brHo.id, name: 'Arvind Checker', email: 'ck@ph1.local', phone: '9880020001', username: 'ph1_checker', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });
  const maker = await prisma.user.create({
    data: { id: 'ph1-ui-maker', tenantId, appType, branchId: brHo.id, name: 'Divya Maker', email: 'mk@ph1.local', phone: '9880020002', username: 'ph1_maker', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });
  const viewer = await prisma.user.create({
    data: { id: 'ph1-ui-viewer', tenantId, appType, branchId: brHo.id, name: 'Meera Viewer', email: 'vw@ph1.local', phone: '9880020003', username: 'ph1_viewer', passwordHash: pwHash, role: 'superadmin', status: 'active' },
  });
  const viewerPayload = JSON.stringify([
    { userId: viewer.id, expiresAt: null, grantedAt: new Date().toISOString(), grantedBy: checker.id },
  ]);
  await prisma.appSetting.upsert({
    where: { tenantId_key: { tenantId, key: 'nidhi_demo_viewer_users' } },
    create: { tenantId, key: 'nidhi_demo_viewer_users', value: viewerPayload, group: 'nidhi' },
    update: { value: viewerPayload },
  });
  process.env.NIDHI_POLICY_MAKER_ID = maker.id;
  process.env.NIDHI_POLICY_CHECKER_ID = checker.id;

  await prisma.branch.updateMany({ where: { tenantId }, data: { superadminId: checker.id } });
  const { mem1: m1, seededJournalIds } = await seedPhase1MultiBranchBaseline({
    tenantId,
    brHoId: brHo.id,
    brSecondId: brCbe.id,
    makerId: maker.id,
    checkerId: checker.id,
    businessDate,
    lastWorkingDay,
  });

  await grantNidhiFinancialAuthority({ tenantId, appType, userId: checker.id, role: 'superadmin' }, { targetUserId: maker.id, authorityRole: 'maker', branchId: brHo.id, reason: 'ph1-ui-mk' });
  await grantNidhiFinancialAuthority({ tenantId, appType, userId: maker.id, role: 'superadmin' }, { targetUserId: checker.id, authorityRole: 'checker', branchId: brHo.id, reason: 'ph1-ui-ck' });

  const makerActor: NidhiPolicyActor = { tenantId, appType, branchId: brHo.id, userId: maker.id, role: 'superadmin' };
  const checkerActor: NidhiPolicyActor = { tenantId, appType, branchId: brHo.id, userId: checker.id, role: 'superadmin' };

  // Seed WP29 sources & starter clauses so P1-S04, P1-S06 & P1-S07 render real archived law
  const pdf = Buffer.from('%PDF-1.4\n% Nidhi Rules 2014 Official Archive\n%%EOF\n', 'utf8');
  const art = await importRegulatorySourceArtifact(makerActor, { sourceCode: 'SRC-UI-2014', title: 'Nidhi Rules, 2014', issuer: 'MCA', notificationNumber: 'G.S.R. 258(E)', language: 'en', sourceClass: 'PRINCIPAL_RULES', notificationDate: '2014-03-31', commencementDate: '2014-04-01', originalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf', finalUrl: 'https://thc.nic.in/Central%20Governmental%20Rules/Nidhi%20Rules%2C2014.pdf', httpStatus: 200, contentType: 'application/pdf', contentBase64: pdf.toString('base64'), pageCount: 1, verifiedPages: [{ page: 1, label: 'Rule 1', excerpt: 'Short title' }] });
  await reviewRegulatorySourceArtifact(checkerActor, { artifactId: art.id, reviewState: 'SIMULATION_REVIEWED', reviewerRole: 'COMPLIANCE_CHECKER', reviewNotes: 'UI source check' });
  const revIds: string[] = [];
  for (const spec of STARTER_STATUTORY_CLAUSES) {
    const rev = await proposeClauseRevision(makerActor, { clauseCode: spec.clauseCode, legacyGroup: spec.legacyGroup, controlClass: spec.controlClass, executionMode: spec.executionMode, citation: spec.citation, title: spec.title, paraphrase: spec.paraphrase, sourceArtifactId: art.id, sourceCode: 'SRC-UI-2014', sourcePage: '1', effectiveFrom: '2014-04-01', applicableCohorts: spec.applicableCohorts, commands: spec.commands, handlerKey: spec.handlerKey, handlerVersion: spec.handlerVersion, parameters: spec.parameters, evidenceContract: spec.evidenceContract });
    await reviewClauseRevision(checkerActor, { clauseRevisionId: rev.id, reviewStatus: 'SIMULATION_REVIEWED' });
    revIds.push(rev.id);
  }
  await publishRegulatoryBundle(checkerActor, { bundleCode: 'BUNDLE-PH1-UI', title: 'Phase 1 UI Bundle', legalRegime: 'NIDHI_RULES_2014', effectiveFrom: '2014-04-01', clauseRevisionIds: revIds, publishMode: 'PUBLISHED_SANDBOX' });

  const distDir = mkdtempSync('.next-nidhi-ph1-e2e-');
  const nextBin = require.resolve('next/dist/bin/next');
  const serverProc = spawn(process.execPath, [nextBin, 'dev', '--webpack', '-p', String(port), '-H', '127.0.0.1'], {
    env: {
      ...process.env,
      NODE_ENV: 'development',
      NEXT_DIST_DIR: distDir,
      NIDHI_CUSTOMER_WORKSPACE: 'local_demo',
      NIDHI_ISOLATED_TEST_MODE: '1',
      NIDHI_TENANT_ID: tenantId,
      NIDHI_ORIGIN: origin,
      AUTH_URL: origin,
      NEXTAUTH_URL: origin,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(manageBrowserServer(serverProc, distDir));
  await waitForServer(`${origin}/nidhi/login`, 120_000);

  const browser = await chromium.launch({ headless: true });
  const copy = getDictionarySync('en').nidhi;

  try {
    // ── MAKER FLOW ──
    const ctxMaker: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const page: Page = await ctxMaker.newPage();
    page.setDefaultTimeout(60_000);
    const consoleErrors: string[] = [];
    const http500s: string[] = [];
    page.on('pageerror', (e) => consoleErrors.push(e.message));
    page.on('response', (res) => { if (res.status() >= 500) http500s.push(`${res.status()} ${res.url()}`); });

    await loginAs(page, origin, 'ph1_maker', pwPlain);

    // P1-S01 via Company & Branches CTA
    await gotoStable(page, `${origin}${NIDHI_CUSTOMER_COMPANY_PATH}`);
    await page.waitForSelector('[data-testid="company-setup-cta"]', { timeout: 60_000 });
    await Promise.all([
      page.waitForURL(`**${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}**`, { timeout: 90_000 }),
      page.click('[data-testid="company-setup-cta"]'),
    ]);
    await page.waitForSelector('[data-phase1-hydrated="1"]');
    await page.waitForSelector('[data-testid="screen-p1-s01"]');
    assert.ok((await page.locator('[data-testid="phase1-case-header"]').innerText()).includes('NOT AUTHORIZED'));
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s01-overview-initial.png'), fullPage: true });

    // ── Section 01: Legal Identity Wizard (P1-S02) ──
    await page.click('[data-testid="phase1-tab-legal"]');
    await page.waitForSelector('[data-testid="screen-p1-s02"]');
    const s02 = page.locator('[data-testid="screen-p1-s02"]');
    await s02.locator('input[name="legalName"]').fill('Navodaya Phase1 UI Ltd');
    await s02.locator('input[name="registrationNumber"]').fill('U65990TN2017PLC116235');
    await s02.locator('input[name="incorporationDate"]').fill('2017-06-15');
    await s02.getByRole('button', { name: copy.ph1NextStepBtn }).click();
    await s02.locator('input[name="registeredAddress"]').fill('12 Anna Salai, Guindy');
    await s02.locator('input[name="registeredState"]').fill('Tamil Nadu');
    await s02.locator('input[name="registeredDistrict"]').fill('Chennai');
    await s02.locator('input[name="registeredPin"]').fill('600032');
    await s02.locator('input[name="timezone"]').fill('Asia/Kolkata');
    await s02.getByRole('button', { name: copy.ph1SaveDraftBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });
    await reloadAndOpenTab(page, 'legal');
    await page.waitForSelector('[data-testid="screen-p1-s02"]');
    await s02.getByRole('tab', { name: copy.ph1StepDirectorsDocs }).click();
    // Add Director
    const dirInputs = s02.locator('.ph1-subpanel').first();
    await dirInputs.locator('label', { hasText: copy.ph1DirectorNameLabel }).locator('input').fill('Sundar Rajan');
    await dirInputs.locator('label', { hasText: copy.ph1DinOrRefLabel }).locator('input').fill('DIN00112233');
    await dirInputs.locator('label', { hasText: copy.ph1AppointedOnLabel }).locator('input').fill('2017-06-15');
    await dirInputs.getByRole('button', { name: copy.ph1AddDirectorBtn }).click();
    // Upload 4 mandatory documents
    const docPanel = s02.locator('.ph1-subpanel').nth(1);
    for (const purpose of ['INCORPORATION_CERTIFICATE', 'MOA_AOA', 'REGISTERED_OFFICE', 'BOARD_AUTHORITY']) {
      await docPanel.locator('select').selectOption(purpose);
      await uploadSyntheticPdf(docPanel, `${purpose.toLowerCase()}.pdf`);
    }
    await s02.getByRole('button', { name: copy.ph1NextStepBtn }).click();
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s02-legal-wizard.png'), fullPage: true });
    await s02.getByRole('button', { name: copy.ph1SubmitForReviewBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // ── Section 02: Official Source Document Viewer (P1-S05), Applicability (P1-S04), Compare (P1-S06) ──
    await page.click('[data-testid="phase1-tab-applicability"]');
    await page.waitForSelector('[data-testid="screen-p1-s05"]');
    const sec02 = page.locator('[data-testid="phase1-section-02"]');
    await sec02.getByRole('button', { name: /P1-S05/ }).click();
    await page.waitForSelector('[data-testid="screen-p1-s05"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s05-sources.png'), fullPage: true });
    await sec02.getByRole('button', { name: /P1-S06/ }).click();
    await page.waitForSelector('[data-testid="screen-p1-s06"]');
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s06-policy-compare.png'), fullPage: true });

    await sec02.getByRole('button', { name: /P1-S04/ }).click();
    await page.waitForSelector('[data-testid="screen-p1-s04"]');
    const s05 = page.locator('[data-testid="screen-p1-s04"]');
    await s05.locator('label', { hasText: copy.wp29LegalNameLabel }).locator('input').fill('Navodaya Phase1 UI Ltd');
    await s05.locator('label', { hasText: copy.wp29IncorpDateLabel }).locator('input').fill('2017-06-15');
    await s05.locator('label', { hasText: copy.wp29RegisteredStateLabel }).locator('input').fill('Tamil Nadu');
    await s05.locator('label', { hasText: copy.wp29RegisteredDistrictLabel }).locator('input').fill('Chennai');
    await s05.locator('label', { hasText: copy.customerEffectiveFromLabel }).locator('input').fill('2026-04-01');
    await s05.getByRole('button', { name: copy.ph1NextStepBtn }).click();

    await s05.locator('label', { hasText: copy.wp29DeclarationStatusLabel }).locator('select').selectOption('DECLARED');
    await s05.locator('label', { hasText: copy.wp29GazetteRefLabel }).locator('input').fill('G.S.R. 258(E)');
    await s05.locator('label', { hasText: copy.ph1GazetteDateLabel }).locator('input').fill('2018-04-01');
    await s05.locator('label', { hasText: copy.ph1Ndh4RefLabel }).locator('input').fill('SRN-NDH4-UI-01');
    await s05.locator('label', { hasText: copy.ph1Ndh4DateLabel }).locator('input').fill('2018-03-01');
    await s05.locator('label', { hasText: copy.ph1CommencementFilingRefLabel }).locator('input').fill('NDH-1-UI-01');
    await s05.locator('label', { hasText: copy.wp29CommencementVerifiedLabel }).locator('select').selectOption('YES');
    await s05.locator('label', { hasText: copy.wp29FitAndProperVerifiedLabel }).locator('select').selectOption('YES');
    await s05.locator('label', { hasText: copy.wp29ThreeProfitYearsLabel }).locator('select').selectOption('YES');
    await s05.locator('label', { hasText: copy.wp29OperatingStatusLabel }).locator('select').selectOption('SANDBOX_ACTIVE');
    await uploadSyntheticPdf(s05, 'applicability-gazette.pdf');
    await s05.getByRole('button', { name: copy.ph1NextStepBtn }).click();

    // Step 3: rate benchmarks
    await s05.locator('label', { hasText: copy.wp29ExternalRateCapLabel }).locator('input').fill('12.50');
    await s05.locator('label', { hasText: copy.wp29ExternalRateSourceRefLabel }).locator('input').fill('RBI-NBFC-RATE-2026');
    await s05.locator('label', { hasText: copy.ph1RateWindowFromLabel }).locator('input').fill('2026-01-01');
    await s05.locator('label', { hasText: copy.ph1RateWindowToLabel }).locator('input').fill('2027-03-31');
    await s05.getByRole('button', { name: copy.ph1NextStepBtn }).click();
    // Step 4: summary & submit
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s05-applicability-wizard.png'), fullPage: true });
    await s05.getByRole('button', { name: copy.ph1SubmitForReviewBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // ── Section 03: Financials & NOF (P1-S08, P1-S09) ──
    await page.click('[data-testid="phase1-tab-financials"]');
    await page.waitForSelector('[data-testid="screen-p1-s08"]');
    const s08 = page.locator('[data-testid="screen-p1-s08"]');
    await s08.getByLabel(copy.ph1StmtPeriodFromLabel, { exact: true }).fill('2025-04-01');
    await s08.getByLabel(copy.ph1StmtPeriodToLabel, { exact: true }).fill('2026-03-31');
    await s08.locator('label', { hasText: copy.customerPaidUpEquityLabel }).locator('input').fill('1200000.00');
    await s08.locator('label', { hasText: copy.wp29FreeReservesLabel }).locator('input').fill('1000000.00');
    await s08.locator('label', { hasText: copy.wp29AccumulatedLossesLabel }).locator('input').fill('100000.00');
    await s08.locator('label', { hasText: copy.wp29IntangibleAssetsLabel }).locator('input').fill('100000.00');
    await s08.locator('label', { hasText: copy.ph1ExcludedCapitalLabel }).locator('input').fill('0.00');
    await s08.locator('label', { hasText: copy.wp29AuditedDepositsLabel }).locator('input').fill('5000000.00');
    await s08.getByLabel(copy.customerPeriodFromLabel, { exact: true }).fill('2026-04-01');
    await s08.getByLabel(copy.customerPeriodToLabel, { exact: true }).fill('2027-03-31');
    await s08.locator('label', { hasText: copy.ph1NpaAvailabilityLabel }).locator('select').selectOption('KNOWN');
    await s08.locator('label', { hasText: copy.customerNpaGrossLabel }).locator('input').fill('0.00');
    await s08.locator('label', { hasText: copy.customerNpaProvisionLabel }).locator('input').fill('0.00');
    await s08.locator('label', { hasText: copy.customerSourceDocRefLabel }).locator('input').fill('CA-UDIN-UI-01');
    await s08.locator('label', { hasText: copy.customerCaReviewerLabel }).locator('input').fill('CA-REG-7788');
    await s08.locator('label', { hasText: copy.customerCsReviewerLabel }).locator('input').fill('CS-REG-9900');
    await s08.locator('label', { hasText: copy.ph1ProfessionalReviewStatusLabel }).locator('select').selectOption('CA_PROFESSIONALLY_SIGNED');
    await uploadSyntheticPdf(s08, 'audited-balance-sheet.pdf');
    await s08.getByRole('button', { name: copy.ph1ComputeServerNofBtn }).click();
    await page.waitForFunction(() => document.body.innerText.includes('2000000.00'));
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s08-financials-nof.png'), fullPage: true });
    await s08.getByRole('button', { name: copy.ph1SubmitForReviewBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    await page.locator('[data-testid="phase1-section-03"]').getByRole('button', { name: /P1-S09/ }).click();
    await page.waitForSelector('[data-testid="screen-p1-s09"]');
    assert.ok((await page.locator('[data-testid="screen-p1-s09"]').innerText()).includes('5000000.00'));
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s09-reconciliation.png'), fullPage: true });

    // ── Section 04 (Maker): Propose Working Day Calendar (P1-S11) ──
    await page.click('[data-testid="phase1-tab-reserve"]');
    await page.waitForSelector('[data-testid="screen-p1-s11"]');
    const s11 = page.locator('[data-testid="screen-p1-s11"]');
    await s11.locator('label', { hasText: copy.ph1CalendarMonthLabel }).locator('input').fill(secPrevMonth);
    await s11.locator('label', { hasText: copy.ph1LastWorkingDayLabel }).locator('input').fill(lastWorkingDay);
    await s11.locator('label', { hasText: copy.ph1CalendarRationaleLabel }).locator('input').fill('RBI & State Negotiable Instruments Clearing Calendar');
    await s11.getByRole('button', { name: copy.ph1ProposeCalendarBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // ── CHECKER APPROVAL FLOW ──
    const ctxChecker: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const checkerPage: Page = await ctxChecker.newPage();
    checkerPage.on('pageerror', (e) => consoleErrors.push(e.message));
    checkerPage.on('response', (res) => { if (res.status() >= 500) http500s.push(`${res.status()} ${res.url()}`); });

    await loginAs(checkerPage, origin, 'ph1_checker', pwPlain);
    await gotoStable(checkerPage, `${origin}${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}?section=legal&screen=P1-S03`);
    await checkerPage.waitForSelector('[data-phase1-hydrated="1"]', { timeout: 30_000 });
    await checkerPage.waitForSelector('[data-testid="screen-p1-s03"]');
    const s03 = checkerPage.locator('[data-testid="screen-p1-s03"]');
    await s03.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('textarea, input').fill('COI, MOA, Registered Office and Board documents verified.');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s03-legal-review.png'), fullPage: true });
    await s03.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // Checker approves Section 02 Applicability & runs P1-S07 Command Preview
    await checkerPage.click('[data-testid="phase1-tab-applicability"]');
    await checkerPage.locator('[data-testid="phase1-section-02"]').getByRole('button', { name: /P1-S07/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p1-s07"]');
    const s07 = checkerPage.locator('[data-testid="screen-p1-s07"]');
    await s07.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input, textarea').fill('Cohort COHORT_2014_2019 & Rule 5/11 declarations verified.');
    await s07.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });
    await s07.getByRole('button', { name: copy.ph1RunCommandPreviewBtn }).click();
    await checkerPage.waitForTimeout(800);
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s07-applicability-review.png'), fullPage: true });

    // Checker approves Section 03 Financials & NOF (P1-S10)
    await checkerPage.click('[data-testid="phase1-tab-financials"]');
    await checkerPage.locator('[data-testid="phase1-section-03"]').getByRole('button', { name: /P1-S10/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p1-s10"]');
    const s10 = checkerPage.locator('[data-testid="screen-p1-s10"]');
    await s10.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input, textarea').fill('CA audited NOF ₹20,00,000 reconciled with capital schedule.');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s10-financials-review.png'), fullPage: true });
    await s10.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // Checker approves Section 04 Working-Day Calendar (P1-S11)
    await checkerPage.click('[data-testid="phase1-tab-reserve"]');
    await checkerPage.waitForSelector('[data-testid="screen-p1-s11"]');
    const ckS11 = checkerPage.locator('[data-testid="screen-p1-s11"]');
    await ckS11.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input, textarea').fill('RBI working day confirmed for month-end reference.');
    await ckS11.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // ── MAKER ADDS SHORTFALL SCHEDULE (P1-S12) -> CHECKER APPROVES FACTUAL SHORTFALL (P1-S13) ──
    await reloadAndOpenTab(page, 'reserve');
    await page.waitForSelector('[data-testid="screen-p1-s11"]');
    assert.ok((await page.locator('[data-testid="screen-p1-s11"]').innerText()).includes('5000000.00'));
    await page.locator('[data-testid="phase1-section-04"]').getByRole('button', { name: /P1-S12/ }).click();
    await page.waitForSelector('[data-testid="screen-p1-s12"]');
    const s12 = page.locator('[data-testid="screen-p1-s12"]');
    const addForm = s12.locator('form').first();
    await addForm.locator('label', { hasText: copy.ph1InstitutionNameLabel }).locator('input').fill('State Bank of India');
    await addForm.locator('label', { hasText: copy.ph1InstrumentRefLabel }).locator('input').fill('SBI-UI-300K');
    await addForm.locator('label', { hasText: copy.ph1OwnerEntityLabel }).locator('input').fill('Navodaya Phase1 UI Ltd');
    await addForm.locator('label', { hasText: copy.customerCollectionAmountLabel }).locator('input').fill('300000.00');
    await addForm.locator('label', { hasText: copy.ph1ValuationDateLabel }).locator('input').fill(lastWorkingDay);
    await addForm.locator('label', { hasText: copy.ph1MaturityDateLabel }).locator('input').fill('2027-10-28');
    await uploadSyntheticPdf(addForm, 'sbi-fdr-300k.pdf');
    await addForm.getByRole('button', { name: copy.ph1AddInvestmentBtn }).click();
    await page.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s12-reserve-schedule.png'), fullPage: true });
    await s12.getByRole('button', { name: copy.ph1SubmitReserveScheduleBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    await reloadAndOpenTab(checkerPage, 'reserve');
    await checkerPage.locator('[data-testid="phase1-section-04"]').getByRole('button', { name: /P1-S13/ }).click();
    await checkerPage.waitForSelector('[data-testid="screen-p1-s13"]');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s11-reserve-ref-shortfall.png'), fullPage: true });
    const ckS13 = checkerPage.locator('[data-testid="screen-p1-s13"]');
    await ckS13.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input, textarea').fill('Factual reserve snapshot approved showing ₹2,00,000 shortfall.');
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s13-reserve-review.png'), fullPage: true });
    await ckS13.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // Maker adds second ₹3,00,000 unencumbered FD -> total ₹6,00,000 (₹1,00,000 surplus) -> Checker approves
    await reloadAndOpenTab(page, 'reserve');
    await page.locator('[data-testid="phase1-section-04"]').getByRole('button', { name: /P1-S12/ }).click();
    await addForm.locator('label', { hasText: copy.ph1InstitutionNameLabel }).locator('input').fill('Canara Bank');
    await addForm.locator('label', { hasText: copy.ph1InstrumentRefLabel }).locator('input').fill('CNR-UI-300K');
    await addForm.locator('label', { hasText: copy.ph1OwnerEntityLabel }).locator('input').fill('Navodaya Phase1 UI Ltd');
    await addForm.locator('label', { hasText: copy.customerCollectionAmountLabel }).locator('input').fill('300000.00');
    await addForm.locator('label', { hasText: copy.ph1ValuationDateLabel }).locator('input').fill(lastWorkingDay);
    await addForm.locator('label', { hasText: copy.ph1MaturityDateLabel }).locator('input').fill('2027-10-28');
    await uploadSyntheticPdf(addForm, 'canara-fdr-300k.pdf');
    await addForm.getByRole('button', { name: copy.ph1AddInvestmentBtn }).click();
    await s12.getByRole('button', { name: copy.ph1SubmitReserveScheduleBtn }).click();
    await page.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    await reloadAndOpenTab(checkerPage, 'reserve');
    await checkerPage.locator('[data-testid="phase1-section-04"]').getByRole('button', { name: /P1-S13/ }).click();
    await ckS13.locator('label', { hasText: copy.ph1ReviewNotesLabel }).locator('input, textarea').fill('Second unencumbered FDR verified — ₹1,00,000 surplus achieved.');
    await ckS13.getByRole('button', { name: copy.approveButton }).click();
    await checkerPage.locator('.nidhi-notice', { hasText: copy.ph1ActionSavedMsg }).waitFor({ timeout: 20_000 });

    // ── P1-S14: Readiness & Phase 2 Handoff Dashboard (4/4 PASS + Production disabled) ──
    await checkerPage.click('[data-testid="phase1-tab-readiness"]');
    await checkerPage.waitForSelector('[data-testid="screen-p1-s14"]');
    const headerText = await checkerPage.locator('[data-testid="phase1-case-header"]').innerText();
    assert.ok(headerText.includes('4 / 4'));
    assert.ok(headerText.includes('READY_FOR_NEXT_PHASE'));
    assert.ok(headerText.includes('NOT AUTHORIZED'));
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-s14-readiness-ready.png'), fullPage: true });

    // Mobile responsive check (360px) — zero horizontal overflow
    await checkerPage.setViewportSize({ width: 360, height: 780 });
    await checkerPage.waitForTimeout(300);
    const mobileOverflow = await checkerPage.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    assert.ok(mobileOverflow.scrollW <= mobileOverflow.clientW + 2, `Mobile overflow at 360px: ${mobileOverflow.scrollW} > ${mobileOverflow.clientW}`);
    await checkerPage.screenshot({ path: join(SCREENSHOT_DIR, 'p1-mobile-360px.png'), fullPage: true });

    // ── Read-Only Viewer Check ──
    const ctxViewer: BrowserContext = await browser.newContext({ viewport: { width: 1440, height: 920 } });
    const viewerPage: Page = await ctxViewer.newPage();
    await loginAs(viewerPage, origin, 'ph1_viewer', pwPlain);
    await gotoStable(viewerPage, `${origin}${NIDHI_CUSTOMER_COMPANY_SETUP_PATH}`);
    await viewerPage.waitForSelector('[data-phase1-hydrated="1"]', { timeout: 30_000 });
    await viewerPage.waitForSelector('[data-testid="phase1-case-header"]');
    const vwHeader = await viewerPage.locator('[data-testid="phase1-case-header"]').innerText();
    assert.ok(vwHeader.includes('4 / 4'));
    assert.ok(vwHeader.includes(copy.ph1ReadOnlySectionNotice));

    // Verify zero console errors & zero 500s
    assert.deepEqual(consoleErrors, [], `Browser console/page errors: ${consoleErrors.join('; ')}`);
    assert.deepEqual(http500s, [], `HTTP 5xx errors: ${http500s.join('; ')}`);

    // Verify existing member/nominee/15-shares/cert/journal records remain untouched (P1-X-US04)
    const [mCnt, nCnt, allotAgg, jeCnt] = await Promise.all([
      prisma.nidhiMemberProfile.count({ where: { tenantId } }),
      prisma.nidhiMemberNominee.count({ where: { tenantId } }),
      prisma.nidhiShareAllotment.aggregate({ where: { tenantId, appType, memberProfileId: m1.id }, _sum: { shareCount: true } }),
      prisma.journalEntry.count({ where: { tenantId, id: { in: seededJournalIds } } }),
    ]);
    assert.equal(mCnt, 2);
    assert.equal(nCnt, 2);
    assert.equal(allotAgg._sum.shareCount, 15);
    assert.equal(jeCnt, seededJournalIds.length);
  } finally {
    await browser.close();
  }
});
