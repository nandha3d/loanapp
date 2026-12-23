import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const OUT_DIR = 'documentation-validation/setup-captures';

function readCreds() {
  const txt = fs.readFileSync('nidhi-sandbox-credentials.txt', 'utf8');
  const map = {};
  for (const b of txt.split(/\r?\n\r?\n/)) {
    const u = b.match(/Username:\s*(\S+)/)?.[1];
    const p = b.match(/Password:\s*(\S+)/)?.[1];
    if (u && p) map[u] = p;
  }
  return map;
}
const CREDS = readCreds();

async function login(browser, username) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${BASE_URL}/nidhi/login`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.locator('input[name="username"], input[type="text"], input[name="email"]').first().fill(username);
  await page.locator('input[type="password"]').first().fill(CREDS[username]);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/nidhi/login'), { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  return { ctx, page };
}

async function hideFloatingTourPill(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('button, div, aside')) {
      const txt = (el.textContent || '').trim();
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' && /Resume Tour/i.test(txt)) {
        el.style.visibility = 'hidden';
      }
    }
  }).catch(() => {});
}

async function snap(page, filename) {
  await page.waitForTimeout(500);
  await hideFloatingTourPill(page);
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(OUT_DIR, filename), fullPage: false });
  console.log(`SNAP ${filename} | ${page.url()}`);
}

const browser = await chromium.launch({ headless: true });
try {
  // 1. MAKER polish shots
  const maker = await login(browser, 'nidhi_maker');
  const mp = maker.page;

  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=1&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(mp, '09-company-setup-phase1.png');

  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=2&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(mp, '13-company-setup-phase2.png');

  // Open Branches & Staff modal -> click "Lifecycle, Intimation & Limits"
  await mp.getByRole('button', { name: 'View Details' }).first().click();
  await mp.waitForTimeout(700);
  const limTab = mp.locator('[role="dialog"]').getByRole('button', { name: /Lifecycle, Intimation & Limits/i }).first();
  if (await limTab.count()) await limTab.click();
  await mp.waitForTimeout(600);
  await snap(mp, '15-p2-branch-limits.png');
  await mp.keyboard.press('Escape');

  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=3&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(mp, '21-company-setup-phase3.png');

  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=4&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(mp, '22-company-setup-phase4.png');

  // Phase 4 Scheme Catalogue tab
  const catBtn = mp.getByRole('button', { name: /Scheme Catalogue/i }).first();
  if (await catBtn.count()) {
    await catBtn.click();
    await mp.waitForTimeout(700);
  }
  await snap(mp, '23-p4-lending-scheme.png');

  await mp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=5&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await mp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(mp, '25-company-setup-phase5.png');

  await maker.ctx.close();

  // 2. CHECKER polish shots
  const checker = await login(browser, 'nidhi_checker');
  const cp = checker.page;

  await cp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=1&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await cp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await cp.getByRole('button', { name: 'View Details' }).first().click();
  await cp.waitForTimeout(700);
  const revTab = cp.locator('[role="dialog"]').getByRole('button', { name: /Checker Identity Review/i }).first();
  if (await revTab.count()) await revTab.click();
  await cp.waitForTimeout(600);
  await snap(cp, '12-p1-checker-review.png');
  await cp.keyboard.press('Escape');

  // Phase 4 Checker Release Manifest tab
  await cp.goto(`${BASE_URL}/nidhi/app/company/setup?phase=4&lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await cp.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const manBtn = cp.getByRole('button', { name: /Release Manifest/i }).first();
  if (await manBtn.count()) {
    await manBtn.click();
    await cp.waitForTimeout(700);
  }
  await snap(cp, '24-p4-checker-approved.png');

  await checker.ctx.close();

  // 3. SUPERADMIN polish shots (clean Company & Branches + Financial Authority Grants)
  const admin = await login(browser, 'nidhi_superadmin');
  const ap = admin.page;

  await ap.goto(`${BASE_URL}/nidhi/app/company?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await ap.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(ap, '07-company-profile.png');

  await ap.goto(`${BASE_URL}/nidhi/app/staff?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await ap.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  await snap(ap, '08-staff-directory.png');
  const grantsBtn = ap.getByRole('button', { name: /Financial Authority Grants/i }).first();
  if (await grantsBtn.count()) await grantsBtn.click();
  await ap.waitForTimeout(500);
  await snap(ap, '17-p2-authority-handover.png');

  await admin.ctx.close();
} finally {
  await browser.close();
}
console.log('POLISH DONE');
