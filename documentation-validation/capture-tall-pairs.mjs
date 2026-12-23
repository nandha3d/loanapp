import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3000';
const OUT = 'documentation-validation/tall-captures';
fs.mkdirSync(OUT, { recursive: true });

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

const hideNoise = async (page) => page.evaluate(() => {
  const style = document.createElement('style');
  style.id = 'doc-clean-style';
  style.textContent = '[class*="tour-launcher"], [class*="tour-pill"], [class*="tour-fab"], [class*="tour-minimized"], .nidhi-tour-dock, nextjs-portal { display: none !important; }';
  if (!document.getElementById('doc-clean-style')) document.head.appendChild(style);
  for (const el of document.querySelectorAll('div, button, aside, section')) {
    if (el.children.length <= 4 && /Resume Tour|Rendering/i.test(el.textContent || '') && getComputedStyle(el).position === 'fixed') {
      el.style.display = 'none';
    }
  }
});

async function snapPair(page, prefix, label, scrollY2 = 620) {
  await page.waitForTimeout(700);
  await hideNoise(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(OUT, `${prefix}-p1.png`), fullPage: false });

  // Scroll the main scrollable area (window or inner container)
  const scrolled = await page.evaluate((y) => {
    const prev = window.scrollY;
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const target = Math.min(y, max);
    window.scrollTo(0, target);
    return { max, target, moved: window.scrollY !== prev || max > 50 };
  }, scrollY2);
  await page.waitForTimeout(350);
  await hideNoise(page);
  await page.screenshot({ path: path.join(OUT, `${prefix}-p2.png`), fullPage: false });
  console.log(`PAIR ${prefix} (${label}) maxScroll=${scrolled.max} target=${scrolled.target}`);
}

const browser = await chromium.launch({ headless: true });
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  await page.goto(`${BASE_URL}/nidhi/login`, { waitUntil: 'domcontentloaded' });
  await page.locator('input[name="username"], input[type="text"]').first().fill('nidhi_maker');
  await page.locator('input[type="password"]').first().fill(CREDS.nidhi_maker);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForURL((u) => !u.pathname.includes('/nidhi/login'), { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});

  // 1. Collateral & Custody (Maker) -> 42-collateral-valuation
  await page.goto(`${BASE_URL}/nidhi/app/lending?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const colTab = page.getByRole('button', { name: /Collateral & Custody/i }).first();
  if (await colTab.count()) {
    await colTab.click();
    await page.waitForTimeout(800);
  }
  await snapPair(page, '42-collateral-valuation', 'Collateral & Custody', 680);

  // 2. Deposits -> Accounts -> open first FD and first RD
  await page.goto(`${BASE_URL}/nidhi/app/deposits?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const accTab = page.getByRole('button', { name: /^Accounts/i }).first();
  if (await accTab.count()) {
    await accTab.click();
    await page.waitForTimeout(900);
  }
  // Log rows to verify FD/RD exist
  const fdRow = page.locator('tr').filter({ hasText: /FD-/i }).first();
  if (await fdRow.count()) {
    const viewBtn = fdRow.getByRole('button', { name: /Open|View|360/i }).first();
    if (await viewBtn.count()) await viewBtn.click();
    else await fdRow.click();
    await page.waitForTimeout(900);
    await snapPair(page, '38-fd-active-certificate', 'Active FD 360 & Certificate', 700);
    const backBtn = page.getByRole('button', { name: /^Back$/i }).first();
    if (await backBtn.count()) { await backBtn.click(); await page.waitForTimeout(700); }
  } else {
    console.log('NO_FD_ROW_FOUND');
  }

  const rdRow = page.locator('tr').filter({ hasText: /RD-/i }).first();
  if (await rdRow.count()) {
    const viewBtn = rdRow.getByRole('button', { name: /Open|View|360/i }).first();
    if (await viewBtn.count()) await viewBtn.click();
    else await rdRow.click();
    await page.waitForTimeout(900);
    await snapPair(page, '39-rd-account-360', 'Active RD 360 & Schedule', 680);
  } else {
    console.log('NO_RD_ROW_FOUND');
  }

  // 3. Savings workspace inside Deposits
  await page.goto(`${BASE_URL}/nidhi/app/deposits?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const savBtn = page.getByRole('button', { name: /Open Savings Account|Savings/i }).first();
  if (await savBtn.count()) {
    await savBtn.click();
    await page.waitForTimeout(800);
  }
  await snapPair(page, '33-savings-workspace', 'Savings Workspace', 600);

  // 4. Members -> Member 360° (34-deposit-member-eligible)
  await page.goto(`${BASE_URL}/nidhi/app/members?lang=en&theme=default`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {});
  const memRow = page.locator('tr').filter({ hasText: /MEM-|DEMO/i }).first();
  if (await memRow.count()) {
    const openBtn = memRow.getByRole('button', { name: /Open|View|360|Details/i }).first();
    if (await openBtn.count()) await openBtn.click();
    else await memRow.click();
    await page.waitForTimeout(900);
    await snapPair(page, '34-deposit-member-eligible', 'Member 360 & Eligibility', 680);
  } else {
    console.log('NO_MEM_ROW_FOUND');
  }

  await ctx.close();
} finally {
  await browser.close();
}
console.log('TALL_CAPTURE_DONE');
